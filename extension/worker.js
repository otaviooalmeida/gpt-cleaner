chrome.action.onClicked.addListener(({ id, url }) => {
  if (!url) return
  const { origin, pathname } = new URL(url)
  if (origin !== "https://chatgpt.com" || !["/space", "/space/files", "/library"].includes(pathname)) return
  chrome.scripting.executeScript({ target: { tabId: id }, files: ["library.js", "preview.js"] })
})
