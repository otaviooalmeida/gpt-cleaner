const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const { runInNewContext } = require("node:vm")
const manifest = require("../extension/manifest.json")
const ui = readFileSync("extension/ui.js", "utf8")
const popup = readFileSync("extension/popup.js", "utf8")
const preview = readFileSync("extension/preview.js", "utf8")

test("store manifest uses packaged files and correctly sized PNGs", () => {
  assert.equal(manifest.manifest_version, 3)
  assert.ok(manifest.description.length <= 132)
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting", "storage"])
  assert.equal(manifest.host_permissions, undefined)
  assert.match(readFileSync("extension/" + manifest.action.default_popup, "utf8"), /src="ui.js"[\s\S]+src="popup.js"/)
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
  const elements = { p: {}, "#preview": { hidden: true }, "#space": { hidden: true } }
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
  await runInNewContext(popup, { chrome, URL, window, mountCleanerHeader() {}, document: { querySelector: s => elements[s] } })
  assert.equal(injections.length, 0)
  return { p: elements.p, button: elements["#preview"], space: elements["#space"], injections, window }
}

test("the popup and preview share only the local theme preference and release listeners", async () => {
  const listeners = new Set()
  let saved = {}
  const local = {
    onChanged: { addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn) },
    get: async key => { assert.equal(key, "theme"); return saved },
    set: async value => {
      saved = structuredClone(value)
      for (const fn of listeners) fn({ theme: { newValue: saved.theme } })
    }
  }
  const bind = runInNewContext(ui + "\nbindCleanerTheme", { chrome: { storage: { local } } })
  const panel = { dataset: {} }, button = {}
  const dispose = bind(panel, button)
  assert.equal(panel.dataset.theme, "dark")
  assert.equal(button.ariaLabel, "Switch to light theme")
  button.onclick()
  await new Promise(setImmediate)
  assert.deepEqual(saved, { theme: "light" })
  assert.equal(panel.dataset.theme, "light")
  const popup = { dataset: {} }, toggle = {}
  const close = bind(popup, toggle)
  await new Promise(setImmediate)
  assert.equal(popup.dataset.theme, "light")
  assert.equal(toggle.ariaLabel, "Switch to dark theme")
  toggle.onclick()
  assert.equal(panel.dataset.theme, "dark")
  dispose()
  close()
  assert.equal(listeners.size, 0)
})

test("other tabs get instructions and cannot start a scan", async () => {
  for (const url of [undefined, "chrome://extensions", "https://chatgpt.com/", "https://chatgpt.com.evil.test/space",
    "http://chatgpt.com/library", "https://chatgpt.com/space/other"]) {
    const { space, button } = await openPopup(url)
    assert.equal(space.hidden, false)
    assert.equal(button.onclick, undefined)
    if (url) runInNewContext(preview, { location: new URL(url) }) // Navigation guard runs before touching the DOM.
  }
})

test("only explicit previews on supported pages inject the packaged scripts", async () => {
  for (const path of ["/space?tab=all", "/space/files", "/library"]) {
    const { button, space, injections, window } = await openPopup("https://chatgpt.com" + path)
    assert.equal(space.hidden, true)
    assert.equal(button.hidden, false)
    await button.onclick()
    assert.deepEqual(injections, [{ target: { tabId: 123 }, files: ["library.js", "ui.js", "preview.js"] }])
    assert.equal(window.closed, true)
  }
})

test("the popup explains injection errors", async () => {
  const { button, p, window } = await openPopup("https://chatgpt.com/library", true)
  await button.onclick()
  assert.match(p.textContent, /Refresh ChatGPT/)
  assert.equal(window.closed, undefined)
})
