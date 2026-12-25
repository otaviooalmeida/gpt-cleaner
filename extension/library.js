// These are client pacing bounds, not published ChatGPT quotas.
function libraryClient(report = () => {}) {
  const batchSize = 25
  const reads = { gap: 150, floor: 100, next: 0, streak: 0, starts: [] }
  const writes = { gap: 1200, floor: 250, next: 0, streak: 0, starts: [] }
  let cooldown = 0
  let owner

  async function request(path, signal, token, method = "GET", files) {
    const deleting = method !== "GET"
    const pace = deleting ? writes : reads
    const headers = token ? { Authorization: "Bearer " + token } : {}
    if (files) headers["Content-Type"] = "application/json"
    for (let attempt = 0; ; attempt++) {
      const delay = Math.max(cooldown, token ? pace.next : 0) - Date.now()
      if (delay > 0) {
        if (delay > 60000) throw Error("Rate limited until " + new Date(cooldown).toLocaleString())
        await pause(delay, signal)
      }
      signal.throwIfAborted()
      const now = Date.now()
      if (token) {
        pace.next = now + pace.gap
        pace.starts = pace.starts.filter(time => time > now - 60000)
        pace.starts.push(now)
      }

      // Stop cancels reads and pending work. Let an in-flight write settle.
      const timeout = AbortSignal.timeout(30000)
      const response = await fetch(new URL(path, "https://chatgpt.com"), {
        method, headers, body: files ? JSON.stringify({ files }) : undefined,
        mode: "same-origin", credentials: "same-origin", redirect: "error", cache: "no-store",
        signal: deleting ? timeout : AbortSignal.any([signal, timeout])
      })
      if (response.status === 429) {
        const retry = retryAfter(response.headers.get("Retry-After"))
        const wait = Math.max(5000 * 2 ** attempt, retry)
        cooldown = Date.now() + wait
        pace.streak = 0
        // A long server cooldown can indicate a wider window than the current gap.
        const accepted = pace.starts.length - 1
        const estimate = accepted >= 4 && retry >= 5000 ? (now - pace.starts[0] + retry) / accepted : 0
        pace.floor = Math.min(30000, Math.ceil(Math.max(estimate, pace.gap * 1.25)))
        pace.gap = Math.min(30000, Math.max(pace.floor, pace.gap * 2))
        report(wait, token ? pace.starts.length : 0)
        pace.starts = []
        if (attempt >= 2 || wait > 60000) throw Error("Rate limited until " + new Date(cooldown).toLocaleString())
        continue
      }
      if (response.status === 401 || response.status === 403) throw Error("Check your ChatGPT sign-in and access.")
      if (!response.ok) throw Error(`ChatGPT returned HTTP ${response.status}.`)
      const result = await response.json().catch(() => { throw Error("Unexpected response from ChatGPT.") })
      if (token && (!deleting || result?.success === true) && ++pace.streak === 4) {
        pace.gap = Math.max(pace.floor, Math.ceil(pace.gap * 0.8))
        pace.streak = 0
      }
      return result
    }
  }

  async function session(signal) {
    const { accessToken, user, account } = await request("/api/auth/session", signal)
    if (!accessToken) throw Error("Sign in to ChatGPT and try again.")
    const key = user?.id || account?.id ? JSON.stringify([user?.id, account?.id]) : null
    return { accessToken, key }
  }

  async function* pages(signal) {
    const { accessToken, key } = await session(signal)
    owner = key
    const seen = new Set()
    const cursors = new Set()
    let cursor = null
    do {
      const path = "/backend-api/files/library/nodes"
      const page = await request(cursor ? path + "?cursor=" + encodeURIComponent(cursor) : path, signal, accessToken)
      if (!Array.isArray(page?.items)) throw Error("Unrecognized Library response.")
      cursor = page.cursor
      if (cursor !== null && (typeof cursor !== "string" || !cursor.trim() || cursors.has(cursor))) {
        throw Error("Missing, invalid or repeated Library cursor.")
      }
      cursors.add(cursor)

      const images = []
      for (const item of page.items) {
        if (item?.kind === "directory") continue
        if (item?.kind !== "file" || typeof item.id !== "string" || !item.id || typeof item.name !== "string") {
          throw Error("Unrecognized Library item.")
        }
        if (seen.has(item.id) || item.trashed_at) continue
        seen.add(item.id)
        const image = item.mime_type ? /^image\//i.test(item.mime_type)
          : /\.(png|jpe?g|gif|webp|avif|bmp|tiff?|heic|heif|svg)$/i.test(item.name)
        if (!image) continue

        const created = fileTime(item.record_creation_time)
        images.push({
          id: item.id, fileId: item.file_id, parentId: item.parent_directory_id,
          name: item.name,
          time: created ?? fileTime(item.file_upload_time),
          source: created == null ? "Uploaded" : "Recorded",
          thumbnail: item.thumbnail_url,
          canDelete: Boolean(owner && item.name && safeId(item.id) && safeId(item.file_id) &&
            (item.parent_directory_id == null || safeId(item.parent_directory_id)) &&
            (item.access_kind == null || item.access_kind === "owned"))
        })
      }
      yield images
    } while (cursor)
  }

  async function authorize(images, signal) {
    if (!images.length || images.some(image => !image.canDelete)) throw Error("Invalid file selection.")
    const { accessToken, key } = await session(signal)
    if (!key || key !== owner) throw Error("Account changed. Refresh the Library first.")
    return accessToken
  }

  async function* deletePermanently(images, signal) {
    const token = await authorize(images, signal)
    for (const image of images) {
      const query = new URLSearchParams({ file_id: image.fileId, file_name: image.name, soft_delete: "false" })
      if (image.parentId) query.set("parent_directory_id", image.parentId)
      const result = await request(`/backend-api/files/library/files/${image.id}?${query}`, signal, token, "DELETE")
      if (result?.success !== true) throw Error("ChatGPT did not confirm permanent deletion.")
      yield image
    }
  }

  async function* trash(images, signal) {
    const accessToken = await authorize(images, signal)
    for (let i = 0; i < images.length; i += batchSize) {
      const batch = images.slice(i, i + batchSize)
      const files = batch.map(image => ({
        library_file_id: image.id, file_id: image.fileId,
        parent_directory_id: image.parentId ?? null, file_name: image.name
      }))
      const result = await request("/backend-api/files/library/files/delete-batch", signal, accessToken, "POST", files)
      // HTTP 200 can include per-file failures. Keep confirmed progress before stopping.
      const rows = Array.isArray(result?.files) ? result.files : []
      let confirmed = 0
      for (const image of batch) {
        const matches = rows.filter(row => row?.library_file_id === image.id)
        if (matches.length !== 1 || matches[0].success !== true) continue
        const code = matches[0].status_code
        if (code != null && !(code >= 200 && code < 300)) continue
        confirmed++
        yield image
      }
      if (result?.success !== true || confirmed !== batch.length || rows.length !== batch.length) {
        throw Error("ChatGPT did not confirm the full batch.")
      }
    }
  }

  return { pages, trash, deletePermanently }
}

function safeId(id) {
  return typeof id === "string" && /^[\w-]+$/.test(id)
}

function retryAfter(header) {
  const ms = /^\d+(\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now()
  return Number.isFinite(ms) ? Math.max(0, ms) : 0
}

function pause(delay, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel)
      resolve()
    }, delay)
    signal.addEventListener("abort", cancel, { once: true })
  })
}

function fileTime(value) {
  // Numeric API values can be Unix seconds or milliseconds. Never assume a timezone.
  if (typeof value === "string" && /^\d+(\.\d+)?$/.test(value)) value = Number(value)
  if (typeof value === "number") {
    const ms = new Date(value < 1e12 ? value * 1000 : value).getTime()
    return ms > 0 ? ms : null
  }
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:?\d\d)$/i.test(value)) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function ageCutoff(age, now = Date.now()) {
  const date = new Date(now)
  const count = parseInt(age, 10)
  if (age.endsWith("w")) date.setDate(date.getDate() - count * 7)
  else {
    // Clamp to the last day of shorter months.
    const day = date.getDate()
    date.setMonth(date.getMonth() - count + 1, 0)
    date.setDate(Math.min(day, date.getDate()))
  }
  // datetime-local expects local wall time without a timezone suffix.
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}

function inRange(time, start, end) {
  if (time == null) return start === -Infinity && end === Infinity
  // The Through field has second precision. Include the whole selected second.
  return time >= start && time < end + 1000
}
