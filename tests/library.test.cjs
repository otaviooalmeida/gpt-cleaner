const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const source = readFileSync("extension/library.js", "utf8")

function fixture(...responses) {
  const requests = []
  const fetch = async (url, options) => {
    assert.equal(url.origin, "https://chatgpt.com")
    assert.equal(options.method ?? "GET", "GET")
    assert.equal(options.redirect, "error")
    requests.push(url.pathname + url.search)
    if (url.pathname === "/api/auth/session") return Response.json({ accessToken: "test" })
    assert.equal(options.headers.Authorization, "Bearer test")
    const next = responses.shift()
    return next instanceof Response ? next : Response.json(next)
  }
  const { libraryPages, fileTime, inRange } = runInNewContext(source + "\n;({ libraryPages, fileTime, inRange })", {
    fetch, URL, AbortSignal, setTimeout
  })
  return { requests, pages: libraryPages(new AbortController().signal), fileTime, inRange }
}

const image = { kind: "file", id: "a", name: "same.png", mime_type: "image/png", file_upload_time: 1700000000 }

test("paginates without the DOM, preserving opaque cursors and distinct IDs", async () => {
  const { requests, pages } = fixture(
    { items: [image, { kind: "directory" }, { ...image, id: "pdf", mime_type: "application/pdf" }], cursor: "a+/=" },
    { items: [image, { ...image, id: "b", record_creation_time: "2025-02-03T17:00:00+02:00" }], cursor: null }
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
  await assert.rejects(Array.fromAsync(fixture(new Response(null, { status: 429 })).pages), /Rate limited/)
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
