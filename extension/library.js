// These are client pacing bounds, not published ChatGPT quotas.
function libraryClient(report = () => {}) {
  const batchSize = 25
  const retryWrite = Symbol()
  const paceState = () => ({ round: 0, next: 0, streak: 0, starts: [] })
  const reads = { ...paceState(), gap: 150, floor: 100 }
  const writes = {
    POST: { ...paceState(), size: batchSize, send: trashBatch, limit: 3, max: 3, gap: 500, floor: 250 },
    DELETE: { ...paceState(), size: 1, send: deleteOne, limit: 16, max: 16, gap: 400, floor: 125 }
  }
  let cooldown = 0
  let owner

  function nextDelay(pace) {
    const delay = Math.max(cooldown, pace?.next ?? 0) - Date.now()
    if (delay > 60000) throw Error("Rate limited until " + new Date(cooldown).toLocaleString())
    return delay
  }

  async function request(path, signal, token, { method = "GET", files, attempt = 0 } = {}) {
    const deleting = method !== "GET"
    const pace = deleting ? writes[method] : reads
    const headers = token ? { Authorization: "Bearer " + token } : {}
    if (files) headers["Content-Type"] = "application/json"
    for (;; attempt++) {
      // The deletion queue schedules all writes, including retries.
      if (!deleting) {
        const delay = nextDelay(token && pace)
        if (delay > 0) await pause(delay, signal)
      }
      signal.throwIfAborted()
      const now = Date.now()
      const round = pace.round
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
        const received = Date.now()
        const retry = retryAfter(response.headers.get("Retry-After"), received)
        const wait = Math.max(5000 * 2 ** attempt, retry)
        cooldown = Math.max(cooldown, received + wait)
        // Overlapping 429s extend the wait but only cut throughput once per round.
        if (round === pace.round) {
          pace.round++
          pace.streak = 0
          if (deleting) pace.limit = 1
          const accepted = pace.starts.filter(time => time < now).length
          // Measure through the server reset time, including the 429 round trip.
          const estimate = accepted >= 4 && retry >= 5000 ? (received + retry - pace.starts[0]) / accepted : 0
          pace.floor = Math.min(30000, Math.ceil(Math.max(pace.floor, estimate)))
          pace.gap = Math.min(30000, Math.max(pace.floor, pace.gap * 2))
          pace.recent = pace.starts.length
          pace.starts = []
        }
        report(cooldown - received, token ? pace.recent : 0)
        if (attempt >= 2 || wait > 60000) throw Error("Rate limited until " + new Date(cooldown).toLocaleString())
        if (deleting) throw retryWrite
        continue
      }
      if (response.status === 401 || response.status === 403) throw Error("Check your ChatGPT sign-in and access.")
      if (!response.ok) throw Error(`ChatGPT returned HTTP ${response.status}.`)
      const result = await response.json().catch(() => { throw Error("Unexpected response from ChatGPT.") })
      if (token && round === pace.round && (!deleting || result?.success === true)) {
        if (method === "DELETE") tunePermanent(pace)
        if (++pace.streak === 4) {
          if (method === "POST") pace.limit = Math.min(pace.max, pace.limit + 1)
          pace.gap = Math.max(pace.floor, Math.ceil(pace.gap * 0.8))
          pace.streak = 0
        }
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

  async function* trash(images, signal) {
    const token = await authorize(images, signal)
    yield* queue(images, signal, token, writes.POST)
  }

  async function* deletePermanently(images, signal, onBatch = () => {}) {
    const token = await authorize(images, signal)
    if (!writes.DELETE.round) writes.DELETE.limit = writes.DELETE.max
    writes.DELETE.sample = null
    const total = Math.ceil(images.length / batchSize)
    // Count progress in groups of 25 without draining the queue between groups.
    let confirmed = 0
    onBatch(1, total)
    for await (const image of queue(images, signal, token, writes.DELETE)) {
      yield image
      confirmed++
      if (!signal.aborted && confirmed < images.length && confirmed % batchSize === 0) {
        onBatch(confirmed / batchSize + 1, total)
      }
    }
  }

  async function* queue(images, signal, accessToken, pace) {
    const { size, send } = pace
    const pending = new Set()
    const retries = []
    let index = 0, failure

    function launch() {
      const retry = retries.shift()
      const batch = retry?.batch ?? images.slice(index, index + size)
      if (!retry) index += size
      const attempt = retry?.attempt ?? 0
      const confirmed = []
      const job = send(batch, signal, accessToken, confirmed, attempt)
        .catch(error => {
          if (error === retryWrite) retries.push({ batch, attempt: attempt + 1 })
          else failure ??= error
        })
        .then(() => ({ job, confirmed }))
      pending.add(job)
    }

    for (;;) {
      let timer, wake
      if (!failure && !signal.aborted && (retries.length || index < images.length) && pending.size < pace.limit) {
        const delay = nextDelay(pace)
        if (delay <= 0) {
          launch()
          continue
        }
        if (!pending.size) {
          await pause(delay, signal)
          continue
        }
        // Recheck the queue on the next completion or when another start is due.
        wake = new Promise(resolve => { timer = setTimeout(resolve, delay) })
      }
      if (!pending.size) break
      const done = await Promise.race(wake ? [...pending, wake] : pending)
      clearTimeout(timer)
      if (!done) continue
      pending.delete(done.job)
      yield* done.confirmed
    }
    if (failure) throw failure
    signal.throwIfAborted()
  }

  async function deleteOne([image], signal, token, confirmed, attempt) {
    const query = new URLSearchParams({ file_id: image.fileId, file_name: image.name, soft_delete: "false" })
    if (image.parentId) query.set("parent_directory_id", image.parentId)
    const result = await request(`/backend-api/files/library/files/${image.id}?${query}`, signal, token, { method: "DELETE", attempt })
    if (result?.success !== true) throw Error("ChatGPT did not confirm permanent deletion.")
    confirmed.push(image)
  }

  async function trashBatch(batch, signal, token, confirmed, attempt) {
    const files = batch.map(image => ({
      library_file_id: image.id, file_id: image.fileId,
      parent_directory_id: image.parentId ?? null, file_name: image.name
    }))
    const result = await request("/backend-api/files/library/files/delete-batch", signal, token, { method: "POST", files, attempt })
    // HTTP 200 can include per-file failures. Keep confirmed progress before stopping.
    const rows = Array.isArray(result?.files) ? result.files : []
    for (const image of batch) {
      const matches = rows.filter(row => row?.library_file_id === image.id)
      if (matches.length !== 1 || matches[0].success !== true) continue
      const code = matches[0].status_code
      if (code != null && !(code >= 200 && code < 300)) continue
      confirmed.push(image)
    }
    if (result?.success !== true || confirmed.length !== batch.length || rows.length !== batch.length) {
      throw Error("ChatGPT did not confirm the full batch.")
    }
  }

  return { pages, trash, deletePermanently }
}

function tunePermanent(pace) {
  const now = Date.now()
  const { limit, round } = pace
  const sample = pace.sample
  if (sample?.round !== round) {
    pace.sample = { round, since: now, count: 0, limit, rate: 0 }
    return
  }

  // Allow two queues of confirmations so uneven response times don't trigger repeated cuts.
  const elapsed = now - sample.since
  if (++sample.count < Math.max(4, limit * 2) || elapsed < 1000) return
  const rate = sample.count * 1000 / elapsed
  const stalled = limit > sample.limit && rate < sample.rate * 1.03
  const slowed = limit === sample.limit && rate < sample.rate * 0.9
  const reductionHelped = limit < sample.limit && rate > sample.rate * 1.1
  if (stalled) {
    pace.limit = sample.limit
  } else if (slowed || reductionHelped) {
    pace.limit = Math.max(1, limit - 2)
  } else if (limit >= sample.limit || rate < sample.rate * 0.95) {
    // Try more slots if the smaller queue hurt throughput. Recover slowly after a 429.
    pace.limit = Math.min(pace.max, limit + (round ? 1 : 2))
  }
  pace.sample = { round, since: now, count: 0, limit, rate }
}

function safeId(id) {
  return typeof id === "string" && /^[\w-]+$/.test(id)
}

function retryAfter(header, received) {
  const ms = /^\d+(\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - received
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
