// These are client pacing bounds, not published ChatGPT quotas.
function libraryClient(report = () => {}) {
  const reads = { gap: 150, floor: 100, next: 0, streak: 0, starts: [] }
  const writes = { gap: 1200, floor: 250, next: 0, streak: 0, starts: [] }
  let cooldown = 0
  let owner

  async function request(path, signal, token, method = "GET") {
    const deleting = method === "DELETE"
    const pace = deleting ? writes : reads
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

      // Stop cancels reads and pending work. Let an already sent DELETE settle.
      const timeout = AbortSignal.timeout(30000)
      const response = await fetch(new URL(path, "https://chatgpt.com"), {
        method, mode: "same-origin", credentials: "same-origin", redirect: "error", cache: "no-store",
        headers: token ? { Authorization: "Bearer " + token } : {},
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
      if (deleting && result?.success !== true) throw Error("ChatGPT did not confirm removal.")
      if (token && ++pace.streak === 4) {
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
          canTrash: Boolean(owner && item.name && safeId(item.id) && safeId(item.file_id) &&
            (item.parent_directory_id == null || safeId(item.parent_directory_id)) &&
            (item.access_kind == null || item.access_kind === "owned"))
        })
      }
      yield images
    } while (cursor)
  }

  async function* trash(images, signal) {
    if (!images.length || images.some(image => !image.canTrash)) throw Error("Invalid file selection.")
    const { accessToken, key } = await session(signal)
    if (!key || key !== owner) throw Error("Account changed. Refresh the Library first.")
    for (const image of images) {
      const query = new URLSearchParams({ file_id: image.fileId, file_name: image.name, soft_delete: "true" })
      if (image.parentId) query.set("parent_directory_id", image.parentId)
      await request(`/backend-api/files/library/files/${image.id}?${query}`, signal, accessToken, "DELETE")
      yield image
    }
  }

  return { pages, trash }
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

function inRange(time, start, end) {
  if (time == null) return start === -Infinity && end === Infinity
  // The Through field has second precision. Include the whole selected second.
  return time >= start && time < end + 1000
}
