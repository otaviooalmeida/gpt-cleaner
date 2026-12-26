const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const source = readFileSync("extension/library.js", "utf8")

function fixture(...responses) {
  const requests = [], waits = [], deletes = []
  let now = 0
  const state = { account: "a", slots: [] }
  const fetch = async (url, options) => {
    assert.equal(url.origin, "https://chatgpt.com")
    assert.equal(options.redirect, "error")
    requests.push(url.pathname + url.search)
    if (url.pathname === "/api/auth/session") {
      assert.equal(options.method, "GET")
      return Response.json({ accessToken: "test", user: { id: state.account } })
    }
    assert.equal(options.headers.Authorization, "Bearer test")
    let batch
    if (options.method === "POST") {
      assert.equal(url.pathname + url.search, "/backend-api/files/library/files/delete-batch")
      assert.equal(options.headers["Content-Type"], "application/json")
      batch = JSON.parse(options.body).files
      deletes.push({ batch, now })
    } else if (options.method === "DELETE") {
      assert.equal(options.body, undefined)
      assert.equal(url.searchParams.get("soft_delete"), "false")
      deletes.push({ url, now })
    } else assert.equal(options.method, "GET")
    const next = responses.shift()
    if (typeof next === "function") {
      const response = next(now, batch)
      now += 100 // Simulated round-trip latency.
      return response
    }
    if (next instanceof Error) throw next
    return next instanceof Response ? next : Response.json(next)
  }
  const { libraryClient, fileTime, inRange } = runInNewContext(source + "\n;({ libraryClient, fileTime, inRange })", {
    fetch, URL, URLSearchParams, AbortSignal, clearTimeout,
    Date: class extends Date { static now() { return now } },
    setTimeout(fn, delay) {
      const due = now + delay
      return setTimeout(() => { now = Math.max(now, due); fn() }, 0)
    }
  })
  const api = libraryClient(ms => waits.push(ms), (...slots) => state.slots.push(slots))
  const controller = new AbortController()
  return { requests, deletes, waits, state, controller, fileTime, inRange,
    pages: api.pages(controller.signal), trash: images => api.trash(images, controller.signal),
    permanent: (images, onBatch) => api.deletePermanently(images, controller.signal, onBatch) }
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

test("age presets preserve local time and clamp short months", () => {
  const cutoff = runInNewContext(source + "\n;ageCutoff")
  const march = new Date(2024, 2, 31, 12, 15, 30, 999)
  assert.equal(cutoff("1w", march), "2024-03-24T12:15:30")
  assert.equal(cutoff("1m", march), "2024-02-29T12:15:30")
  assert.equal(cutoff("3m", march), "2023-12-31T12:15:30")
  assert.equal(cutoff("12m", new Date(2024, 1, 29, 9)), "2023-02-28T09:00:00")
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

function listing(length) {
  const items = Array.from({ length }, (_, n) => ({ ...image, id: "id-" + n, file_id: "file-" + n }))
  return { items, cursor: null }
}

function success(now, batch) {
  const files = batch.map(({ library_file_id }) => ({ library_file_id, success: true, status_code: 200 }))
  return Response.json({ success: true, files: files.reverse() })
}

test("trashes only approved IDs, preserving distinct file and directory metadata", async () => {
  const f = fixture(files, success)
  const [, target] = (await f.pages.next()).value
  assert.deepEqual(await Array.fromAsync(f.trash([target])), [target])
  assert.deepEqual(f.deletes[0].batch, [
    { library_file_id: "b", file_id: "file-b", file_name: "a&b #1.png", parent_directory_id: "dir" }
  ])
  assert.equal(f.deletes.length, 1)
})

test("permanently deletes only selected active files with their exact metadata", async () => {
  const trashed = { ...image, id: "old", trashed_at: 1700000000 }
  const f = fixture({ items: [...files.items, trashed], cursor: null }, { success: true })
  const targets = (await f.pages.next()).value
  assert.equal(targets.length, 2)
  assert.deepEqual(await Array.fromAsync(f.permanent([targets[1]])), [targets[1]])
  assert.equal(f.deletes.length, 1)
  const { url } = f.deletes[0]
  assert.equal(url.pathname, "/backend-api/files/library/files/b")
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    file_id: "file-b", file_name: "a&b #1.png", parent_directory_id: "dir", soft_delete: "false"
  })
})

test("permanent progress counts confirmed images once across retries", async () => {
  const ok = { success: true }
  const f = fixture(listing(51), ...Array(24).fill(ok), limited("8"), ...Array(27).fill(ok))
  const targets = (await f.pages.next()).value
  const batches = [], ids = []
  const run = f.permanent(targets, (current, total) => batches.push([current, total, ids.length]))
  for await (const row of run) ids.push(row.id)
  assert.deepEqual(batches, [[1, 3, 0], [2, 3, 25], [3, 3, 50]])
  assert.deepEqual(ids, Array.from(targets, row => row.id))
  assert.equal(f.deletes.length, 52)
  assert.equal(f.deletes[24].url.href, f.deletes[25].url.href)
  assert.equal(f.deletes[25].now - f.deletes[24].now, 8000)
  assert.ok(f.deletes[26].now - f.deletes[25].now > 500) // Retain the learned interval.
  assert.equal(f.requests.filter(path => path === "/api/auth/session").length, 2)
})

test("permanent deletion fills free slots across progress boundaries", { timeout: 2000 }, async () => {
  const slow = Promise.withResolvers()
  const f = fixture(listing(26), ...Array(24).fill({ success: true }), () => slow.promise, { success: true })
  const batches = [], ids = []
  const run = f.permanent((await f.pages.next()).value, n => batches.push([n, ids.length]))
  for await (const row of run) {
    ids.push(row.id)
    if (row.id === "id-25") slow.resolve(Response.json({ success: true }))
  }
  assert.deepEqual(ids.slice(-2), ["id-25", "id-24"])
  assert.deepEqual(batches, [[1, 0], [2, 25]])
  assert.equal(new Set(ids).size, 26)
})

test("Stop or an immediate failure at a progress boundary prevents new starts", async () => {
  for (const stop of [true, false]) {
    const f = fixture(listing(26), ...Array(24).fill({ success: true }), { success: stop })
    const batches = []
    const run = f.permanent((await f.pages.next()).value, n => batches.push(n))
    await assert.rejects(async () => {
      for await (const row of run) {
        if (stop && row.id === "id-24") f.controller.abort()
      }
    }, stop ? { name: "AbortError" } : /did not confirm/)
    assert.deepEqual(batches, [1])
    assert.equal(f.deletes.length, 25)
  }
})

test("permanent deletion honors pacing and stops on uncertain results without falling back to Trash", async () => {
  for (const failure of [{ success: false }, {}, new Response(null, { status: 409 }), Error("timeout")]) {
    const f = fixture(listing(3), limited("12"), { success: true }, failure)
    const run = f.permanent((await f.pages.next()).value)
    assert.equal((await run.next()).value.id, "id-0")
    await assert.rejects(run.next())
    assert.deepEqual(f.deletes.map(d => d.now), [0, 12000, 12800])
    assert.deepEqual(f.deletes.map(d => d.url.pathname.split("/").pop()), ["id-0", "id-0", "id-1"])
    assert.equal(f.deletes[0].url.searchParams.has("parent_directory_id"), false)
  }
})

test("Stop preserves an in-flight permanent deletion and prevents the next one", async () => {
  const f = fixture(files, () => {
    f.controller.abort()
    return Response.json({ success: true })
  })
  const run = f.permanent((await f.pages.next()).value)
  assert.equal((await run.next()).value.id, "a")
  await assert.rejects(run.next(), { name: "AbortError" })
  assert.equal(f.deletes.length, 1)
})

test("sends 25 at a time and matches out-of-order confirmations by Library ID", async () => {
  const f = fixture(listing(51), success, success, success)
  const targets = (await f.pages.next()).value
  const confirmed = await Array.fromAsync(f.trash(targets))
  assert.deepEqual(f.deletes.map(d => d.batch.length), [25, 25, 1])
  assert.equal(f.deletes[0].batch[0].parent_directory_id, null)
  assert.deepEqual(confirmed.map(r => r.id), Array.from(targets, r => r.id))
})

test("keeps confirmed images and stops before the next batch on partial failure", async () => {
  const f = fixture(listing(26), { success: false, files: [
    { library_file_id: "id-0", success: false, status_code: 409 },
    { library_file_id: "id-1", success: true },
    { library_file_id: "id-2", success: true, status_code: 409 },
    { library_file_id: "id-3", success: true },
    { library_file_id: "id-3", success: true },
    { library_file_id: "id-25", success: true }
  ] })
  const run = f.trash((await f.pages.next()).value)
  assert.equal((await run.next()).value.id, "id-1")
  await assert.rejects(run.next(), /full batch/)
  assert.equal(f.deletes.length, 1)
})

test("refuses changed accounts, missing IDs, non-owned images and malformed paths", async () => {
  const f = fixture(files)
  const targets = (await f.pages.next()).value
  f.state.account = "other"
  await assert.rejects(Array.fromAsync(f.trash(targets)), /Account changed/)
  await assert.rejects(Array.fromAsync(f.permanent(targets)), /Account changed/)
  assert.equal(f.deletes.length, 0)
  for (const invalid of [{ file_id: null }, { id: ".." }, { access_kind: "shared" }]) {
    const g = fixture({ items: [{ ...image, ...invalid }], cursor: null })
    const invalidTargets = (await g.pages.next()).value
    await assert.rejects(Array.fromAsync(g.trash(invalidTargets)), /Invalid file/)
    await assert.rejects(Array.fromAsync(g.permanent(invalidTargets)), /Invalid file/)
    assert.equal(g.deletes.length, 0)
  }
})

test("honors Retry-After seconds and HTTP dates, then resumes at a lower rate", async () => {
  for (const retry of ["12", new Date(12000).toUTCString()]) {
    const f = fixture(listing(26), limited(retry), success, success)
    const targets = (await f.pages.next()).value
    assert.equal((await Array.fromAsync(f.trash(targets))).length, 26)
    assert.deepEqual(f.deletes[0].batch, f.deletes[1].batch)
    assert.deepEqual(f.waits, [12000])
    assert.deepEqual(f.deletes.map(d => d.now), [0, 12000, 13000])
  }
})

test("the learned interval includes the 429 round trip for seconds and HTTP dates", async () => {
  for (const [header, reset] of [["8", 9700], [new Date(10000).toUTCString(), 10000]]) {
    const f = fixture(listing(6), ...Array(4).fill({ success: true }), () => limited(header),
      { success: true }, { success: true })
    await Array.fromAsync(f.permanent((await f.pages.next()).value))
    assert.equal(f.deletes[4].now, 1600) // 429 arrives 100 ms later.
    assert.equal(f.deletes[5].now, reset)
    assert.equal(f.deletes[6].now - reset, reset / 4)
  }
})

test("limits retries, handles long cooldowns and stops on ambiguous writes", async () => {
  for (const [responses, expected] of [
    [[limited(), limited(), limited()], 3], [[limited("120")], 1],
    [[{ success: true }], 1], [[{ success: false }], 1], [[{}], 1], [[new Response("invalid")], 1],
    [[new Response(null, { status: 503 })], 1], [[Error("timeout")], 1]
  ]) {
    const f = fixture(files, ...responses)
    await assert.rejects(Array.fromAsync(f.trash((await f.pages.next()).value)))
    assert.equal(f.deletes.length, expected)
  }
})

test("Stop prevents further writes and preserves confirmed progress", async () => {
  const f = fixture(listing(26), (now, batch) => {
    f.controller.abort()
    return success(now, batch)
  })
  const confirmed = []
  await assert.rejects(async () => {
    for await (const row of f.trash((await f.pages.next()).value)) confirmed.push(row)
  }, { name: "AbortError" })
  assert.equal(confirmed.length, 25)
  assert.equal(f.deletes.length, 1)
})

test("ramps up without exceeding the configured start rate", async () => {
  const f = fixture(listing(2500), ...Array(100).fill(success))
  await Array.fromAsync(f.trash((await f.pages.next()).value))
  const gaps = f.deletes.slice(1).map((d, i) => d.now - f.deletes[i].now)
  assert.equal(gaps[0], 500)
  assert.equal(gaps.at(-1), 250)
  assert.equal(Math.min(...gaps), 250)
  assert.equal(f.deletes.length, 100)
})

test("adapts to a simulated 30-per-minute rolling window after one rejection", async () => {
  let recent = []
  function serve(now, batch) {
    recent = recent.filter(time => time > now - 60000)
    if (recent.length === 30) return limited(String(Math.ceil((recent[0] + 60000 - now) / 1000)))
    recent.push(now)
    return success(now, batch)
  }
  const f = fixture(listing(2500), ...Array(110).fill(serve))
  const confirmed = await Array.fromAsync(f.trash((await f.pages.next()).value))
  assert.equal(confirmed.length, 2500)
  assert.equal(f.waits.length, 1)
  assert.ok(f.deletes.at(-1).now < 210000)
})

function holdRequests(count = 3) {
  const started = Promise.withResolvers()
  const replies = Array.from({ length: count }, () => Promise.withResolvers())
  const handlers = replies.map(({ promise }, index) => () => {
    if (index === count - 1) started.resolve()
    return promise
  })
  return { handlers, started: started.promise, replies }
}

test("a ten-second permanent deletion stall cuts the limit to four without cancelling writes", { timeout: 3000 }, async () => {
  const { handlers, started, replies } = holdRequests(25)
  const f = fixture(listing(26), ...handlers, { success: true })
  const result = Array.fromAsync(f.permanent((await f.pages.next()).value))
  await started
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.deepEqual(f.deletes.map(d => d.now), Array.from({ length: 25 }, (_, i) => i * 400))
  assert.deepEqual(f.state.slots[0], [1, 80, 72])
  assert.deepEqual(f.state.slots.at(-1), [25, 80, 4])
  for (const reply of replies) reply.resolve(Response.json({ success: true }))
  assert.equal((await result).length, 26)
  assert.ok(f.state.slots.at(-1)[2] > 4)
  assert.equal(f.state.slots.at(-1)[0], 0)
})

test("permanent latency ignores outliers, cuts once per severity and recovers on fresh responses", () => {
  let now = 10000
  const { trackLatency, backOff } = runInNewContext(source + "\n;({ trackLatency, backOff })", { Date: { now: () => now } })
  const pace = { limit: 72, max: 80, round: 0, latency: { recent: [] } }
  function confirm(count, latency) {
    for (let i = 0; i < count; i++) {
      now += 100
      trackLatency(pace, now - latency)
    }
    return pace.limit
  }
  assert.equal(confirm(5, 1000), 72)
  assert.equal(confirm(1, 4000), 72)
  assert.equal(confirm(5, 1000), 72)
  assert.equal(confirm(3, 2000), 36)
  assert.equal(confirm(5, 2000), 36)
  assert.equal(confirm(3, 3000), 12)
  assert.equal(pace.sample, null)
  backOff(pace, 4)
  assert.equal(confirm(8, 1000), 4) // All started before the cut.
  now += 1000
  assert.equal(confirm(4, 1000), 8)
  now += 1000
  assert.equal(confirm(4, 1000), 12)
  confirm(1, 1000)
  assert.equal(pace.sample.limit, 12)
})

test("drains in-flight writes after Stop and preserves out-of-order results", async () => {
  const { handlers, started, replies } = holdRequests()
  const f = fixture(listing(5), ...handlers)
  const run = f.permanent((await f.pages.next()).value)
  const first = run.next()
  await started
  replies[2].resolve(Response.json({ success: true }))
  assert.equal((await first).value.id, "id-2")
  f.controller.abort()
  replies[0].resolve(Response.json({ success: true }))
  replies[1].resolve(Response.json({ success: true }))
  const remaining = []
  await assert.rejects(async () => {
    for await (const row of run) remaining.push(row.id)
  }, { name: "AbortError" })
  assert.deepEqual(remaining.sort(), ["id-0", "id-1"])
  assert.deepEqual(f.deletes.map(d => d.now), [0, 400, 800])
})

test("a failed batch blocks new work while concurrent successes still count", async () => {
  const { handlers, started, replies } = holdRequests()
  const f = fixture(listing(100), ...handlers)
  const run = f.trash((await f.pages.next()).value)
  const ids = []
  const result = assert.rejects(async () => {
    for await (const row of run) ids.push(row.id)
  }, /full batch/)
  await started
  replies[1].resolve(Response.json({ success: false, files: [{ library_file_id: "id-25", success: true }] }))
  for (const i of [0, 2]) replies[i].resolve(success(0, f.deletes[i].batch))
  await result
  assert.equal(f.deletes.length, 3)
  assert.deepEqual(f.state.slots, [])
  assert.equal(new Set(ids).size, 51)
  assert.ok(ids.includes("id-25"))
})

test("concurrent 429s share the longest cooldown, halve the rate once and retry only rejected IDs", async () => {
  const { handlers, started, replies } = holdRequests()
  const f = fixture(listing(4), ...handlers, ...Array(3).fill({ success: true }))
  const result = Array.fromAsync(f.permanent((await f.pages.next()).value))
  await started
  replies[0].resolve(limited("12"))
  replies[1].resolve(limited("5"))
  replies[2].resolve(Response.json({ success: true }))
  assert.equal(new Set((await result).map(row => row.id)).size, 4)
  assert.deepEqual(f.deletes.map(d => d.now), [0, 400, 800, 12900, 13700, 14500])
  assert.deepEqual(f.deletes.map(d => d.url.searchParams.get("file_id")),
    ["file-0", "file-1", "file-2", "file-0", "file-1", "file-3"])
})

test("permanent concurrency grows from 72 to 80 only when full and backs off on falling throughput", () => {
  let now = 0
  const tune = runInNewContext(source + "\n;tunePermanent", { Date: { now: () => now } })
  const pace = { limit: 72, max: 80, round: 0 }
  tune(pace)
  function confirm(count, interval, active = pace.limit) {
    pace.active = active
    for (let i = 0; i < count; i++) {
      now += interval
      tune(pace)
    }
    return pace.limit
  }
  assert.equal(confirm(144, 167), 72) // Baseline.
  assert.equal(confirm(144, 167, 71), 72) // A spare slot blocks growth.
  assert.equal(confirm(144, 167), 76)
  assert.equal(confirm(152, 165), 72) // Less than 3% improvement.
  assert.equal(confirm(144, 167), 72)
  assert.equal(confirm(144, 167), 76)
  assert.equal(confirm(152, 158), 80)
  assert.equal(confirm(160, 150), 80) // Stay at the cap even when throughput improves.
  pace.limit = 16
  pace.sample = null
  tune(pace)
  assert.equal(confirm(32, 125), 16)
  assert.equal(confirm(16, 150), 16) // A short dip followed by recovery.
  assert.equal(confirm(16, 125, 15), 16)
  assert.equal(confirm(32, 200), 14)
  assert.equal(confirm(28, 160), 12) // Fewer slots helped, so try fewer again.
  assert.equal(confirm(24, 200), 14) // Restore the slots when that hurts.
  assert.equal(confirm(28, 160), 16)
  assert.equal(confirm(32, 160), 14) // The extra slots didn't help.
  assert.equal(confirm(28, 160), 14)
  assert.equal(confirm(28, 200), 12) // Further slowdown below the cap.
  assert.equal(confirm(24, 200), 12)
  assert.equal(confirm(24, 200), 14) // Retry after a stable window.
  pace.round++
  pace.limit = 1
  assert.equal(confirm(4, 800), 1) // Fresh baseline after a 429.
  assert.equal(confirm(1, 800), 2)
})

for (const [mode, cap, size, gap] of [["permanent", 72, 1, 125], ["trash", 3, 25, 250]]) {
  test(`${mode} fills ${cap} slots after fast responses and a 429 resets it to one`, { timeout: 3000 }, async () => {
    const ok = (_, batch) => batch ? success(0, batch) : Response.json({ success: true })
    const burst = holdRequests(cap)
    const retry = holdRequests(1)
    const warmup = Math.max(24, 4 * cap + 1) // Reach the minimum gap and measure two windows.
    const count = (warmup + cap + 2) * size
    const f = fixture(listing(count), ...Array(warmup).fill(ok), ...burst.handlers, ...retry.handlers, ok, ok)
    const result = Array.fromAsync(f[mode]((await f.pages.next()).value))
    await burst.started
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(f.deletes.length, warmup + cap)
    assert.equal(f.deletes.at(-1).now - f.deletes.at(-2).now, gap)
    if (mode === "permanent") assert.deepEqual(f.state.slots.at(-1), [72, 80, 4])
    burst.replies[0].resolve(limited("5"))
    for (let i = 1; i < cap; i++) burst.replies[i].resolve(ok(0, f.deletes[warmup + i].batch))
    await retry.started
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(f.deletes.length, warmup + cap + 1)
    const first = f.deletes[warmup]
    const last = f.deletes.at(-1)
    assert.deepEqual(last.batch ?? last.url.href, first.batch ?? first.url.href)
    retry.replies[0].resolve(ok(0, last.batch))
    assert.equal(new Set((await result).map(row => row.id)).size, count)
  })
}
