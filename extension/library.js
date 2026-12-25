// Runs in the isolated content script. Keep the session local to this scan.
async function* libraryPages(signal) {
  async function get(path, headers) {
    const response = await fetch(new URL(path, "https://chatgpt.com"), {
      mode: "same-origin", credentials: "same-origin", redirect: "error", cache: "no-store",
      headers, signal: AbortSignal.any([signal, AbortSignal.timeout(30000)])
    })
    if (response.status === 401 || response.status === 403) throw Error("Check your ChatGPT sign-in and access.")
    if (response.status === 429) throw Error("Rate limited. Try again later.")
    if (!response.ok) throw Error(`ChatGPT returned HTTP ${response.status}.`)
    return response.json().catch(() => { throw Error("Unexpected response from ChatGPT.") })
  }

  const { accessToken } = await get("/api/auth/session")
  if (!accessToken) throw Error("Sign in to ChatGPT and try again.")

  const seen = new Set()
  const cursors = new Set()
  let cursor = null
  do {
    signal.throwIfAborted()
    const path = "/backend-api/files/library/nodes"
    const page = await get(cursor ? path + "?cursor=" + encodeURIComponent(cursor) : path,
      { Authorization: "Bearer " + accessToken })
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
      if (seen.has(item.id)) continue
      seen.add(item.id)
      const image = item.mime_type ? /^image\//i.test(item.mime_type)
        : /\.(png|jpe?g|gif|webp|avif|bmp|tiff?|heic|heif|svg)$/i.test(item.name)
      if (!image) continue

      const created = fileTime(item.record_creation_time)
      images.push({
        name: item.name,
        time: created ?? fileTime(item.file_upload_time),
        source: created == null ? "Uploaded" : "Recorded",
        thumbnail: item.thumbnail_url
      })
    }
    yield images
    if (cursor) await new Promise(resolve => setTimeout(resolve, 150))
  } while (cursor)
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
