const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const manifest = require("../extension/manifest.json")
const popup = readFileSync("extension/popup.js", "utf8")
const preview = readFileSync("extension/preview.js", "utf8")

test("store manifest uses packaged files and correctly sized PNGs", () => {
  assert.equal(manifest.manifest_version, 3)
  assert.ok(manifest.description.length <= 132)
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting"])
  assert.equal(manifest.host_permissions, undefined)
  assert.match(readFileSync("extension/" + manifest.action.default_popup, "utf8"), /src="popup.js"/)
  assert.ok(manifest.icons[128])
  for (const icons of [manifest.icons, manifest.action.default_icon]) {
    for (const [size, path] of Object.entries(icons)) {
      const png = readFileSync("extension/" + path)
      assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a")
      assert.equal(png.readUInt32BE(16), Number(size))
      assert.equal(png.readUInt32BE(20), Number(size))
    }
  }
})

async function openPopup(url, fail = false) {
  const elements = { p: {}, button: { hidden: true }, "#space": { hidden: true }, "h1 span": {} }
  const injections = []
  const window = { close() { window.closed = true } }
  const chrome = {
    runtime: { getManifest: () => manifest },
    tabs: { query: async () => [{ id: 123, url }] },
    scripting: { executeScript: async options => {
      injections.push(structuredClone(options))
      if (fail) throw Error("Tab closed")
    } }
  }
  await runInNewContext(popup, { chrome, URL, window, document: { querySelector: s => elements[s] } })
  assert.equal(injections.length, 0)
  return { ...elements, space: elements["#space"], injections, window }
}

test("other tabs get instructions and cannot start a scan", async () => {
  for (const url of [undefined, "chrome://extensions", "https://chatgpt.com/", "https://chatgpt.com.evil.test/space",
    "http://chatgpt.com/library", "https://chatgpt.com/space/other"]) {
    const { space, button } = await openPopup(url)
    assert.equal(space.hidden, false)
    assert.equal(button.onclick, undefined)
    if (url) runInNewContext(preview, { location: new URL(url) }) // Navigation guard runs before touching the DOM.
  }
})

test("only explicit previews on supported pages inject the two local scripts", async () => {
  for (const path of ["/space?tab=all", "/space/files", "/library"]) {
    const { button, space, injections, window } = await openPopup("https://chatgpt.com" + path)
    assert.equal(space.hidden, true)
    assert.equal(button.hidden, false)
    await button.onclick()
    assert.deepEqual(injections, [{ target: { tabId: 123 }, files: ["library.js", "preview.js"] }])
    assert.equal(window.closed, true)
  }
})

test("the popup explains injection errors", async () => {
  const { button, p, window } = await openPopup("https://chatgpt.com/library", true)
  await button.onclick()
  assert.match(p.textContent, /Refresh ChatGPT/)
  assert.equal(window.closed, undefined)
})
