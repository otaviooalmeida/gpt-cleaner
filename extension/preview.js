(() => {
  // The tab may have navigated since the toolbar popup opened.
  if (location.origin !== "https://chatgpt.com" || !["/space", "/space/files", "/library"].includes(location.pathname)) return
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
      button, input, select { font: inherit; color: inherit; border-radius: 8px; padding: 6px 9px;
        border: 1px solid #8886; background: transparent; }
      button { cursor: pointer; }
      button:hover { background: #8882; }
      header button { margin-left: auto; border: 0; font-size: 20px; padding: 0 6px; }
      label { justify-content: space-between; margin: 0 16px 8px; }
      select { flex: 1; min-width: 0; background: Canvas; }
      summary { margin: 0 16px 12px; cursor: pointer; color: light-dark(#076654, #70dfc6); }
      input { width: 74%; min-width: 0; font-size: 13px; }
      nav { padding: 0 16px 12px; justify-content: space-between; }
      nav button { border: 0; color: light-dark(#076654, #70dfc6); }
      #list { overflow: auto; overscroll-behavior: contain; border-block: 1px solid #8884; }
      #list button { margin: 10px 16px; }
      article { padding: 10px 16px; overflow-wrap: anywhere; }
      article + article { border-top: 1px solid #8883; }
      img { object-fit: contain; border-radius: 6px; background: #8881; flex: none; }
      footer div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
      footer button { background: #087866; color: white; border: 0; padding: 8px 14px; }
      footer button:hover { background: #065e50; }
      #trash, #permanent { margin: 0 16px 10px; padding: 9px; font-weight: 600; }
      #trash, #accept { background: #b42318; color: white; border: 0; }
      #trash:hover, #accept:hover { background: #941d14; }
      #permanent { color: light-dark(#a61b12, #ffa39b); border-color: currentColor; margin-bottom: 14px; }
      #review { border-top: 1px solid #8884; padding: 14px 16px; }
      #review strong { font-size: 16px; }
      #review p { margin: 6px 0; }
      #review nav { padding: 14px 0 0; justify-content: flex-end; }
      #review button { padding: 8px 12px; font-weight: 600; }
      #cancel { color: inherit; border: 1px solid #8886; }
      #review .warning { color: light-dark(#a61b12, #ffa39b); font-weight: 600; }
      button:disabled { opacity: .55; cursor: default; }
    </style>
    <section aria-label="Library image preview">
      <header>Library images <button aria-label="Close">×</button></header>
      <label>Delete from
        <select>
          <option value="">All dates</option>
          <option value="1w">1 week ago and older</option>
          <option value="2w">2 weeks ago and older</option>
          <option value="1m">1 month ago and older</option>
          <option value="2m">2 months ago and older</option>
          <option value="3m">3 months ago and older</option>
          <option value="6m">6 months ago and older</option>
          <option value="12m">1 year ago and older</option>
          <option value="custom" hidden>Exact date range</option>
        </select>
      </label>
      <details>
        <summary>Or select an exact date range</summary>
        <label>From <input type="datetime-local" step="1"></label>
        <label>Through <input type="datetime-local" step="1"></label>
        <nav><small></small><button>Clear dates</button></nav>
      </details>
      <div id="review" role="group" aria-labelledby="question" aria-describedby="scope notice" hidden>
        <strong id="question"></strong>
        <p id="scope"></p>
        <p id="notice"></p>
        <small>Includes matches beyond the displayed rows. Stop lets active requests finish.</small>
        <nav><button id="cancel">Cancel</button><button id="accept"></button></nav>
      </div>
      <div id="list"></div>
      <footer><div><output aria-live="polite"></output><small id="slots"></small></div><button>Stop</button></footer>
      <button id="trash" hidden></button>
      <button id="permanent" hidden></button>
    </section>`
  document.body.append(host)

  const age = panel.querySelector("select")
  const [from, through] = panel.querySelectorAll("input")
  const list = panel.querySelector("#list")
  const status = panel.querySelector("output")
  const slots = panel.querySelector("#slots")
  const action = panel.querySelector("footer button")
  const trash = panel.querySelector("#trash")
  const permanent = panel.querySelector("#permanent")
  const review = panel.querySelector("#review")
  const cancel = panel.querySelector("#cancel")
  const accept = panel.querySelector("#accept")
  const clear = panel.querySelector("nav button")
  panel.querySelector("nav small").textContent = Intl.DateTimeFormat().resolvedOptions().timeZone + " · inclusive"
  let images = []
  let scan, progress, complete, targets = []
  let started, throttles, pausedUntil
  let batchProgress = ""
  const api = libraryClient((wait, requests) => {
    if (scan?.signal.aborted) return
    pausedUntil = Date.now() + wait
    throttles = requests ? `HTTP 429 after ${requests} recent attempt${requests === 1 ? "" : "s"}` : "Session rate limited"
    status.textContent = `${batchProgress}${throttles} · waiting ${Math.ceil(wait / 1000)}s`
  }, (active, max, limit) => {
    slots.textContent = `${active}/${max} slots active · Current limit ${limit}`
  })

  function rate(count, label) {
    const seconds = (performance.now() - started) / 1000
    const speed = seconds >= 1 ? ` · ${(count / seconds).toFixed(1)} ${label}/s` : ""
    const waiting = throttles && !scan?.signal.aborted && Date.now() < pausedUntil
    return speed + (throttles ? ` · ${throttles}` : "") +
      (waiting ? ` · paused until ${new Date(pausedUntil).toLocaleTimeString()}` : "")
  }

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
    if (!image.canDelete) detail.textContent += " · Preview only"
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
    review.hidden = true
    accept.onclick = null
    targets = []
    trash.hidden = permanent.hidden = true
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
    if (complete && !scan) {
      targets = visible.filter(image => image.canDelete)
      trash.hidden = permanent.hidden = !targets.length
      const count = `${targets.length} matching image${targets.length === 1 ? "" : "s"}`
      trash.textContent = `Move ${count} to Trash…`
      permanent.textContent = `Permanently delete ${count}…`
    }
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
    if (age.value && age.value !== "custom") through.value = ageCutoff(age.value)
    complete = false
    started = performance.now()
    throttles = ""
    let pages = 0
    scan = new AbortController()
    const { signal } = scan
    action.textContent = "Stop"
    images.length = 0
    progress = "Loading Library…"
    render()
    try {
      for await (const page of api.pages(signal)) {
        signal.throwIfAborted()
        images.push(...page)
        progress = `Loading · ${++pages} pages` + rate(pages, "pages")
        render(false)
      }
      complete = true
      progress = "Library loaded" + rate(pages, "pages")
    } catch (error) {
      progress = "Partial preview · " + (signal.aborted ? "Stopped" : error.message) + rate(pages, "pages")
    } finally {
      scan = null
      action.textContent = "Refresh"
      if (host.isConnected) {
        images.sort((a, b) => b.time - a.time)
        render()
      }
    }
  }

  trash.onclick = permanent.onclick = event => {
    if (!event.isTrusted || scan || !complete || !targets.length || !review.hidden) return
    const trigger = event.currentTarget
    const forever = trigger === permanent
    const batch = targets.slice()
    const count = `${batch.length} Library image${batch.length === 1 ? "" : "s"}`
    panel.querySelector("#question").textContent = forever ? `Permanently delete ${count}?` : `Move ${count} to Trash?`
    const range = [from.value && "From " + from.value.replace("T", " "), through.value && "Through " + through.value.replace("T", " ")]
    panel.querySelector("#scope").textContent = range.filter(Boolean).join(" · ") || "All dates, including undated images."
    const notice = panel.querySelector("#notice")
    notice.classList.toggle("warning", forever)
    notice.textContent = forever ? "This skips Trash and cannot be undone." : "Items in Trash are permanently deleted after 30 days."
    accept.textContent = forever ? "Permanently delete" : "Move to Trash"
    trash.hidden = permanent.hidden = true
    review.hidden = false
    cancel.focus()
    cancel.onclick = () => {
      review.hidden = true
      accept.onclick = null
      trash.hidden = permanent.hidden = false
      trigger.focus()
    }
    accept.onclick = click => {
      if (!click.isTrusted || review.hidden || scan || !complete) return
      review.hidden = true
      accept.onclick = null
      startDeletion(batch, forever)
    }
  }
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && !review.hidden) cancel.click()
  })

  async function startDeletion(batch, forever) {
    const start = from.value ? Date.parse(from.value) : -Infinity
    const end = through.value ? Date.parse(through.value) : Infinity
    if (!from.validity.valid || !through.validity.valid || batch.some(image => !inRange(image.time, start, end))) return render()

    scan = new AbortController()
    const { signal } = scan
    started = performance.now()
    throttles = ""
    age.disabled = from.disabled = through.disabled = clear.disabled = more.disabled = true
    trash.hidden = permanent.hidden = true
    action.textContent = "Stop"
    const remove = forever ? api.deletePermanently : api.trash
    const verb = forever ? "Permanently deleted" : "Moved"
    const removed = new Set()
    const update = () => {
      status.textContent = `${batchProgress}${verb} ${removed.size} of ${batch.length}` + rate(removed.size, "images")
    }
    update()
    try {
      const run = remove(batch, signal, (current, total) => {
        batchProgress = `Batch ${current} of ${total} · `
        update()
      })
      for await (const image of run) {
        removed.add(image.id)
        if (!signal.aborted) update()
      }
      progress = `${verb} ${removed.size}` + (forever ? "" : " to Trash") + rate(removed.size, "images")
    } catch (error) {
      const stopped = error === signal.reason
      complete = stopped
      progress = `${batchProgress}${removed.size} of ${batch.length} confirmed. ` +
        (stopped ? "Stopped." : `${error.message} Refresh to verify.`) + rate(removed.size, "images")
    } finally {
      batchProgress = ""
      slots.textContent = ""
      scan = null
      age.disabled = from.disabled = through.disabled = clear.disabled = more.disabled = false
      action.textContent = "Refresh"
      action.disabled = false
      if (host.isConnected) {
        images = images.filter(image => !removed.has(image.id))
        render()
      }
    }
  }

  action.onclick = () => {
    if (!scan) return load()
    scan.abort()
    if (from.disabled) {
      action.disabled = true
      status.textContent = "Stopping after active requests finish…"
    }
  }
  age.onchange = () => {
    from.value = ""
    through.value = age.value ? ageCutoff(age.value) : ""
    render()
  }
  from.oninput = through.oninput = () => {
    age.value = from.value || through.value ? "custom" : ""
    render()
  }
  clear.onclick = () => {
    age.value = from.value = through.value = ""
    render()
  }
  load()
})()
