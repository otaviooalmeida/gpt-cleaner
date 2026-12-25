const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const source = readFileSync("extension/library.js", "utf8")

function fixture(...responses) {
  const requests = [], waits = [], deletes = []
  const state = { account: "a" }
  let now = 0
  const fetch = async (url, options) => {
    assert.equal(url.origin, "https://chatgpt.com")
    assert.equal(options.redirect, "error")
    requests.push(url.pathname + url.search)
    if (url.pathname === "/api/auth/session") {
      assert.equal(options.method, "GET")
      return Response.json({ accessToken: "test", user: { id: state.account } })
    }
    assert.equal(options.headers.Authorization, "Bearer test")
    if (options.method === "DELETE") {
      assert.equal(url.searchParams.get("soft_delete"), "true")
      deletes.push({ url, now })
    } else assert.equal(options.method, "GET")
    const next = responses.shift()
    if (typeof next === "function") {
      const response = next(now)
      now += 100 // Simulated round-trip latency.
      return response
    }
    if (next instanceof Error) throw next
    return next instanceof Response ? next : Response.json(next)
  }
  const { libraryClient, fileTime, inRange } = runInNewContext(source + "\n;({ libraryClient, fileTime, inRange })", {
    fetch, URL, URLSearchParams, AbortSignal, clearTimeout,
    Date: class extends Date { static now() { return now } },
    setTimeout(fn, delay) { now += delay; queueMicrotask(fn) }
  })
  const api = libraryClient(ms => waits.push(ms))
  const controller = new AbortController()
  return { requests, deletes, waits, state, controller, fileTime, inRange,
    pages: api.pages(controller.signal), trash: images => api.trash(images, controller.signal) }
}

const image = { kind: "file", id: "a", name: "same.png", file_id: "file-a", mime_type: "image/png", file_upload_time: 1700000000 }

test("paginates without the DOM, preserving opaque cursors and distinct IDs", async () => {
  const { requests, pages } = fixture(
    { items: [image, { kind: "directory" }, { ...image, id: "pdf", mime_type: "application/pdf" }], cursor: "a+/=" },
    { items: [image, { ...image, id: "b", file_id: "file-b", record_creation_time: "2025-02-03T17:00:00+02:00" }], cursor: null }
  )
  const rows = (await Array.fromAsync(pages)).flat()
  assert.deepEqual(requests, ["/api/auth/session", "/backend-api/files/library/nodes", "/backend-api/files/library/nodes?cursor=a%2B%2F%3D"])
  assert.deepEqual(rows.map(r => [r.source, r.time]), [
    ["Uploaded", 1700000000000], ["Recorded", Date.parse("2025-02-03T15:00:00Z")]
  ])
})

test("distinguishes seconds, milliseconds, and timestamps without a timezone", () => {
  const { fileTime } = fixture()
  assert.equal(fileTime("1700000000.125"), 1700000000125)
  assert.equal(fileTime(1700000000125), 1700000000125)
  for (const value of [null, "", "3mo ago", "2026-01-01T12:00:00", "invalid"]) assert.equal(fileTime(value), null)
})

test("never treats a broken cursor or rate limit as completion", async () => {
  const repeated = { items: [], cursor: "again" }
  await assert.rejects(Array.fromAsync(fixture(repeated, repeated).pages), /repeated/)
  await assert.rejects(Array.fromAsync(fixture({ items: [] }).pages), /cursor/)
  await assert.rejects(Array.fromAsync(fixture(limited(), limited(), limited()).pages), /Rate limited/)
})

test("includes both bounds to the second and excludes undated images from filtered results", () => {
  const { inRange } = fixture()
  const t = Date.parse("2025-05-01T15:00:00Z")
  assert.equal(inRange(t, t, t), true)
  assert.equal(inRange(t + 999, t, t), true)
  assert.equal(inRange(t - 1, t, Infinity), false)
  assert.equal(inRange(t + 1000, -Infinity, t), false)
  assert.equal(inRange(null, t, Infinity), false)
  assert.equal(inRange(null, -Infinity, Infinity), true)
})

function limited(retry = "") {
  return new Response(null, { status: 429, headers: { "Retry-After": retry } })
}
const files = { items: [image, { ...image, id: "b", file_id: "file-b", name: "a&b #1.png", parent_directory_id: "dir" }], cursor: null }
const success = { success: true }

test("trashes only approved IDs, preserving distinct file and directory metadata", async () => {
  const f = fixture(files, success)
  const [, target] = (await f.pages.next()).value
  assert.deepEqual(await Array.fromAsync(f.trash([target])), [target])
  const { url } = f.deletes[0]
  assert.equal(url.pathname, "/backend-api/files/library/files/b")
  assert.equal(url.searchParams.get("file_id"), "file-b")
  assert.equal(url.searchParams.get("file_name"), "a&b #1.png")
  assert.equal(url.searchParams.get("parent_directory_id"), "dir")
  assert.equal(f.deletes.length, 1)
})

test("refuses changed accounts, missing IDs, non-owned images and malformed paths", async () => {
  const f = fixture(files)
  const targets = (await f.pages.next()).value
  f.state.account = "other"
  await assert.rejects(Array.fromAsync(f.trash(targets)), /Account changed/)
  assert.equal(f.deletes.length, 0)
  for (const invalid of [{ file_id: null }, { id: ".." }, { access_kind: "shared" }]) {
    const g = fixture({ items: [{ ...image, ...invalid }], cursor: null })
    await assert.rejects(Array.fromAsync(g.trash((await g.pages.next()).value)), /Invalid file/)
    assert.equal(g.deletes.length, 0)
  }
})

test("honors Retry-After seconds and HTTP dates, then resumes at a lower rate", async () => {
  for (const retry of ["12", new Date(12000).toUTCString()]) {
    const f = fixture(files, limited(retry), success, success)
    const targets = (await f.pages.next()).value
    assert.equal((await Array.fromAsync(f.trash(targets))).length, 2)
    assert.deepEqual(f.waits, [12000])
    assert.deepEqual(f.deletes.map(d => d.now), [0, 12000, 14400])
  }
})

test("limits retries, handles long cooldowns and stops on ambiguous writes", async () => {
  for (const [responses, expected] of [
    [[limited(), limited(), limited()], 3], [[limited("120")], 1],
    [[{ success: false }], 1], [[{}], 1], [[new Response("invalid")], 1],
    [[new Response(null, { status: 503 })], 1], [[Error("timeout")], 1]
  ]) {
    const f = fixture(files, ...responses)
    await assert.rejects(Array.fromAsync(f.trash((await f.pages.next()).value)))
    assert.equal(f.deletes.length, expected)
  }
})

test("Stop prevents further writes and preserves confirmed progress", async () => {
  const f = fixture(files, success, success)
  const batch = f.trash((await f.pages.next()).value)
  assert.equal((await batch.next()).value.id, "a")
  f.controller.abort()
  await assert.rejects(batch.next(), { name: "AbortError" })
  assert.equal(f.deletes.length, 1)
})

test("ramps up without exceeding the configured start rate", async () => {
  const items = Array.from({ length: 100 }, (_, n) => ({ ...image, id: "id-" + n, file_id: "file-" + n }))
  const f = fixture({ items, cursor: null }, ...items.map(() => success))
  await Array.fromAsync(f.trash((await f.pages.next()).value))
  const gaps = f.deletes.slice(1).map((d, i) => d.now - f.deletes[i].now)
  assert.equal(gaps[0], 1200)
  assert.equal(gaps.at(-1), 250)
  assert.equal(Math.min(...gaps), 250)
  assert.equal(f.deletes.length, 100)
})

test("adapts to a simulated 30-per-minute rolling window after one rejection", async () => {
  const items = Array.from({ length: 100 }, (_, n) => ({ ...image, id: "id-" + n, file_id: "file-" + n }))
  let recent = []
  function serve(now) {
    recent = recent.filter(time => time > now - 60000)
    if (recent.length === 30) return limited(String(Math.ceil((recent[0] + 60000 - now) / 1000)))
    recent.push(now)
    return Response.json(success)
  }
  const f = fixture({ items, cursor: null }, ...Array(110).fill(serve))
  const confirmed = await Array.fromAsync(f.trash((await f.pages.next()).value))
  assert.equal(confirmed.length, 100)
  assert.equal(f.waits.length, 1)
  assert.ok(f.deletes.at(-1).now < 210000)
})
