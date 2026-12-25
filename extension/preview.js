(() => {
  if (document.getElementById("gpt-cleaner")) return
  const host = document.createElement("div")
  host.id = "gpt-cleaner"
  const panel = host.attachShadow({ mode: "open" })
  panel.innerHTML = `
    <style>
      :host { all: initial; position: fixed; z-index: 2147483647; top: 16px; right: 16px;
        width: min(394px, 100vw - 32px); color-scheme: light dark; }
      section { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); overflow: auto;
        font: 14px/1.45 system-ui; background: Canvas; color: CanvasText; border: 1px solid #8885;
        border-radius: 16px; box-shadow: 0 8px 40px #0003; }
      header, footer, label, article, nav { display: flex; align-items: center; gap: 10px; }
      header, footer { padding: 14px 16px; }
      header { font-size: 17px; font-weight: 650; }
      small { display: block; font-size: 12px; opacity: .75; }
      header small { color: light-dark(#076654, #70dfc6); }
      button, input { font: inherit; color: inherit; border-radius: 8px; padding: 6px 9px;
        border: 1px solid #8886; background: transparent; }
      button { cursor: pointer; }
      button:hover { background: #8882; }
      header button { margin-left: auto; border: 0; font-size: 20px; padding: 0 6px; }
      label { justify-content: space-between; margin: 0 16px 8px; }
      input { width: 74%; min-width: 0; font-size: 13px; }
      nav { padding: 0 16px 12px; justify-content: space-between; }
      nav button { border: 0; color: light-dark(#076654, #70dfc6); }
      #list { overflow: auto; overscroll-behavior: contain; border-block: 1px solid #8884; }
      #list button { margin: 10px 16px; }
      article { padding: 10px 16px; overflow-wrap: anywhere; }
      article + article { border-top: 1px solid #8883; }
      img { object-fit: contain; border-radius: 6px; background: #8881; flex: none; }
      output { flex: 1; }
      footer button { background: #087866; color: white; border: 0; padding: 8px 14px; }
      footer button:hover { background: #065e50; }
    </style>
    <section aria-label="GPT Cleaner">
      <header>Library images <small>Read only</small><button aria-label="Close">×</button></header>
      <label>From <input type="datetime-local" step="1"></label>
      <label>Through <input type="datetime-local" step="1"></label>
      <nav><small></small><button>Clear dates</button></nav>
      <div id="list"></div>
      <footer><output aria-live="polite"></output><button>Stop</button></footer>
    </section>`
  document.body.append(host)

  const [from, through] = panel.querySelectorAll("input")
  const list = panel.querySelector("#list")
  const status = panel.querySelector("output")
  const action = panel.querySelector("footer button")
  panel.querySelector("nav small").textContent = Intl.DateTimeFormat().resolvedOptions().timeZone + " · inclusive"
  const images = []
  let scan, progress

  function close() {
    scan?.abort()
    host.remove()
    navigation.removeEventListener("navigate", close)
  }
  panel.querySelector("header button").onclick = close
  navigation.addEventListener("navigate", close)

  function row(image) {
    const item = document.createElement("article")
    const name = document.createElement("div")
    name.textContent = image.name
    const detail = document.createElement("small")
    detail.textContent = image.time == null ? "Timestamp unavailable"
      : image.source + " · " + new Date(image.time).toLocaleString()
    name.append(detail)
    item.append(name)
    if (image.thumbnail && URL.canParse(image.thumbnail, location.origin)) {
      const url = new URL(image.thumbnail, location.origin)
      if (url.origin === location.origin && (url.pathname === "/backend-api/estuary/content" ||
          /^\/library\/files\/[\w-]+\/thumbnail$/.test(url.pathname))) {
        const img = new Image(60, 60)
        img.alt = ""
        img.loading = "lazy"
        img.referrerPolicy = "no-referrer"
        img.onerror = () => img.remove()
        img.src = url.href
        item.prepend(img)
      }
    }
    return item
  }

  const more = document.createElement("button")
  more.textContent = "Show more"
  let limit = 40
  more.onclick = () => {
    limit += 40
    render(false)
  }

  function render(reset = true) {
    if (reset) {
      list.replaceChildren()
      list.scrollTop = 0
      limit = 40
    }
    const start = from.value ? Date.parse(from.value) : -Infinity
    const end = through.value ? Date.parse(through.value) : Infinity
    if (!from.validity.valid || !through.validity.valid || !(start <= end)) {
      status.textContent = "Enter a valid date range, earliest first."
      return
    }
    const visible = images.filter(({ time }) => inRange(time, start, end))
    const missing = images.filter(image => image.time == null).length
    status.textContent = `${visible.length} of ${images.length} images`
    const note = document.createElement("small")
    note.textContent = progress + (missing ? ` · ${missing} undated` : "")
    status.append(note)
    // While paging, retain the user's position and already loaded thumbnails.
    more.remove()
    for (const image of visible.slice(list.childElementCount, limit)) list.append(row(image))
    if (limit < visible.length) list.append(more)
  }

  async function load() {
    scan = new AbortController()
    const { signal } = scan
    action.textContent = "Stop"
    images.length = 0
    progress = "Loading Library…"
    render()
    try {
      for await (const page of libraryPages(signal)) {
        signal.throwIfAborted()
        images.push(...page)
        render(false)
      }
      progress = "Library loaded"
    } catch (error) {
      progress = "Partial preview · " + (signal.aborted ? "Stopped" : error.message)
    } finally {
      scan = null
      action.textContent = "Refresh"
      if (host.isConnected) {
        images.sort((a, b) => b.time - a.time)
        render()
      }
    }
  }

  action.onclick = () => scan ? scan.abort() : load()
  from.oninput = through.oninput = () => render()
  panel.querySelector("nav button").onclick = () => {
    from.value = through.value = ""
    render()
  }
  load()
})()
