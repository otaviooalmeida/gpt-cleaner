const message = document.querySelector("p")
const preview = document.querySelector("#preview")
const space = document.querySelector("#space")
mountCleanerHeader(document.body)

async function setup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const url = tab?.url && new URL(tab.url)
  if (!url || url.origin !== "https://chatgpt.com" || !["/space", "/space/files", "/library"].includes(url.pathname)) {
    message.textContent = "Sign in to ChatGPT Space, then reopen GPT Cleaner."
    space.hidden = false
    return
  }

  message.textContent = "Preview Library images by date using your ChatGPT session."
  preview.hidden = false
  preview.onclick = async () => {
    preview.disabled = true
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["library.js", "ui.js", "preview.js"] })
      window.close()
    } catch {
      message.textContent = "Refresh ChatGPT and try again."
      preview.hidden = true
    }
  }
}

setup().catch(() => {
  message.textContent = "Can’t check this tab. Try ChatGPT Space."
  space.hidden = false
})
