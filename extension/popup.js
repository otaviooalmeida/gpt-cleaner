const message = document.querySelector("p")
const preview = document.querySelector("button")
const space = document.querySelector("#space")
document.querySelector("h1 span").textContent = chrome.runtime.getManifest().name

async function setup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const url = tab?.url && new URL(tab.url)
  if (!url || url.origin !== "https://chatgpt.com" || !["/space", "/space/files", "/library"].includes(url.pathname)) {
    message.textContent = "Open Space, sign in to ChatGPT, then click this extension again to preview your Library images by date."
    space.hidden = false
    return
  }

  message.textContent = "To preview images by date, the extension uses your ChatGPT session token and account IDs to load Library file details and thumbnails. Requests go only to ChatGPT. Results stay in memory."
  preview.hidden = false
  preview.onclick = async () => {
    preview.disabled = true
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["library.js", "preview.js"] })
      window.close()
    } catch {
      message.textContent = "Couldn’t open the preview. Refresh ChatGPT and open the extension again."
      preview.hidden = true
    }
  }
}

setup().catch(() => {
  message.textContent = "Couldn’t check the active tab. Open ChatGPT Space and try again."
  space.hidden = false
})
