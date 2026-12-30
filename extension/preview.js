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
        width: min(440px, 100vw - 32px); }
      section { --pad: 22px; display: flex; flex-direction: column; max-height: calc(100dvh - 32px);
        overflow: auto; overscroll-behavior: contain; border: 1px solid var(--line); border-radius: 16px;
        box-shadow: 0 12px 42px #030d2038; }
      section > :not(#list) { flex: none; }
      .filters { padding: 16px var(--pad) 0; }
      .preset { display: flex; position: relative; align-items: center; }
      .preset svg { position: absolute; pointer-events: none; }
      .preset svg:first-child { left: 13px; color: var(--accent); }
      .preset svg:last-child { right: 13px; }
      select, input { border: 1px solid var(--edge); background: var(--field); min-width: 0; }
      .preset select { appearance: none; cursor: pointer; padding: 0 40px; height: 42px; width: 100%; font-weight: 550; }
      select:hover:not(:disabled) { background: var(--hover); }
      details { border-bottom: 1px solid var(--line); }
      summary, .dates label, nav, .results, article { display: flex; align-items: center; gap: 12px; }
      summary { cursor: pointer; padding: 14px 0; color: var(--sub); font-size: 13px; }
      summary::-webkit-details-marker { display: none; }
      summary:hover, details[open] summary { color: var(--accent); }
      summary span:last-child, .stamp { text-align: right; }
      .span { flex: 1; position: relative; height: 1px; min-width: 16px; background: var(--accent); }
      .span::before, .span::after { content: ''; position: absolute; top: -3px; width: 7px; height: 7px;
        border-radius: 50%; border: 1.5px solid var(--accent); background: var(--bg); }
      .span::after { right: 0; }
      .span.start::before, .span.end::after { background: var(--accent); }
      .dates label { margin-bottom: 8px; justify-content: space-between; }
      .dates input { width: 76%; padding: 7px; font-size: 13px; }
      nav { justify-content: space-between; padding-bottom: 10px; }
      nav small { overflow-wrap: anywhere; }
      .dates button, #action { font-size: 13px; color: var(--accent); margin-right: -9px; flex: none; }
      @media (prefers-reduced-motion: no-preference) {
        details[open] .dates { animation: reveal .18s cubic-bezier(.16,1,.3,1); }
        @keyframes reveal { from { transform: translateY(-5px); opacity: .5; } }
      }
      .results { padding: 7px var(--pad) 5px; justify-content: space-between; }
      output { font-weight: 600; overflow-wrap: anywhere; }
      output small:not(:empty) { display: block; margin-top: 2px; }
      #action svg { width: 16px; color: var(--sub); }
      #action span:empty { display: none; }
      #list { overflow: auto; overscroll-behavior: contain; padding: 0 var(--pad); scrollbar-width: thin;
        min-height: min(68px, 16dvh); max-height: 420px; }
      #list:empty { display: none; }
      #list button { margin: 8px auto; color: var(--accent); }
      article { padding: 8px 0; font-weight: 500; overflow-wrap: anywhere; }
      article small { display: block; margin-top: 2px; }
      .stamp small { display: none; }
      section:has(details[open]) .stamp small { display: block; }
      .thumb { display: grid; place-items: center; flex: none; width: 46px; height: 46px; color: var(--sub);
        border-radius: 7px; overflow: hidden; background: var(--field); }
      .thumb > * { grid-area: 1/1; }
      .thumb img { object-fit: contain; background: var(--field); }
      .stamp { flex: none; max-width: 42%; margin-left: auto; font-size: 13px; color: var(--sub); font-weight: 400; }
      #review, footer { border-top: 1px solid var(--line); background: var(--bar); padding: 16px var(--pad); margin-top: 8px; }
      #review strong { font-size: 16px; }
      #review p { margin: 6px 0; }
      #review nav { padding: 14px 0 0; justify-content: flex-end; }
      #cancel { border: 1px solid var(--edge); min-height: 42px; padding-inline: 15px; }
      #review #accept { width: auto; padding-inline: 15px; }
      #review.forever #accept { color: var(--on-confirm); background: var(--confirm); }
      #review.forever #accept:hover { filter: brightness(1.08); }
      #review.forever #notice, #permanent { color: var(--danger); }
      #permanent { margin-top: 6px; width: 100%; }
      #permanent:hover { background: var(--alert); }
      @media (max-width: 420px) {
        :host { top: 8px; right: 8px; width: calc(100vw - 16px); }
        section { --pad: 14px; max-height: calc(100dvh - 16px); }
        section header { padding: 10px 9px 10px var(--pad); }
        .dates label { display: block; }
        .dates input { display: block; width: 100%; margin-top: 4px; }
        article { gap: 8px; }
        #review nav { flex-wrap: wrap; }
      }
      @media (max-height: 600px) {
        .filters { padding-top: 12px; }
        summary, footer { padding-block: 8px; }
        #list:not(:empty) { min-height: 96px; }
      }
    </style>
    <section class="cleaner" aria-label="Library image preview">
      <div class="filters">
        <label class="preset">${cleanerIcon("calendar")}
          <select aria-label="Delete from">
            <option value="">All dates</option>
            <option value="1w">1 week ago and older</option>
            <option value="2w">2 weeks ago and older</option>
            <option value="1m">1 month ago and older</option>
            <option value="2m">2 months ago and older</option>
            <option value="3m">3 months ago and older</option>
            <option value="6m">6 months ago and older</option>
            <option value="12m">1 year ago and older</option>
            <option value="custom">Exact date range</option>
          </select>${cleanerIcon("down")}
        </label>
        <details>
          <summary title="Edit exact date range">
            <span id="start"></span>
            <i class="span"></i>
            <span id="end"></span>
          </summary>
          <div class="dates">
            <label>From <input type="datetime-local" step="1"></label>
            <label>Through <input type="datetime-local" step="1"></label>
            <nav><small></small><button>Clear dates</button></nav>
          </div>
        </details>
      </div>
      <div class="results">
        <output aria-live="polite"><span></span><small></small></output>
        <button id="action">${cleanerIcon("refresh")}<span></span></button>
      </div>
      <div id="review" role="group" aria-labelledby="question" aria-describedby="scope notice warning" hidden>
        <strong id="question"></strong>
        <p id="scope"></p>
        <p id="notice"></p>
        <small id="warning">Includes matches not shown. Stop won’t cancel requests already sent.</small>
        <nav><button id="cancel">Cancel</button><button class="primary" id="accept"></button></nav>
      </div>
      <div id="list"></div>
      <footer hidden>
        <button id="trash" class="primary">${cleanerIcon("trash")}<span></span></button>
        <button id="permanent">Delete permanently</button>
      </footer>
    </section>`
  const $ = selector => panel.querySelector(selector)
  const disposeTheme = mountCleanerHeader($("section"), close)
  document.body.append(host)
  const age = $("select")
  const [from, through] = panel.querySelectorAll("input")
  const list = $("#list")
  const status = $("output span")
  const note = $("output small")
  const action = $("#action")
  const footer = $("footer")
  const trash = $("#trash")
  const permanent = $("#permanent")
  const review = $("#review")
  const cancel = $("#cancel")
  const accept = $("#accept")
  const clear = $(".dates button")
  $(".dates small").textContent = Intl.DateTimeFormat().resolvedOptions().timeZone + " · inclusive"
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })
  const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "medium" })
  let images = []
  let scan, progress, complete, targets = []
  const api = libraryClient(() => {
    if (!scan?.signal.aborted) note.textContent = "Waiting for ChatGPT to resume…"
  })

  function close() {
    scan?.abort()
    host.remove()
    navigation.removeEventListener("navigate", close)
    disposeTheme()
  }
  navigation.addEventListener("navigate", close)

  function setBusy(busy) {
    $("#action svg").toggleAttribute("hidden", busy)
    $("#action span").textContent = busy ? "Stop" : ""
    action.title = action.ariaLabel = busy ? "Stop" : "Refresh"
    action.disabled = false
  }

  function failure(error) {
    if (error.message?.startsWith("Rate limited")) return "ChatGPT is busy. Try again later."
    if (/sign.in|account changed/i.test(error.message)) return error.message
    return "ChatGPT couldn’t complete the request. Refresh to verify."
  }

  function row(image) {
    const item = document.createElement("article")
    const thumb = document.createElement("div")
    thumb.className = "thumb"
    thumb.innerHTML = cleanerIcon("image")
    const name = document.createElement("div")
    name.textContent = image.name
    if (!image.canDelete) {
      const detail = document.createElement("small")
      detail.textContent = "Preview only"
      name.append(detail)
    }
    const date = document.createElement("div")
    date.className = "stamp"
    date.textContent = image.time == null ? "Undated" : dateFormat.format(image.time)
    if (image.time != null) {
      const time = document.createElement("small")
      time.textContent = timeFormat.format(image.time)
      date.title = `${image.source} · ${date.textContent}, ${time.textContent}`
      date.append(time)
    }
    item.append(thumb, name, date)
    if (image.thumbnail && URL.canParse(image.thumbnail, location.origin)) {
      const url = new URL(image.thumbnail, location.origin)
      if (url.origin === location.origin && (url.pathname === "/backend-api/estuary/content" ||
          /^\/library\/files\/[\w-]+\/thumbnail$/.test(url.pathname))) {
        const img = new Image(46, 46)
        img.alt = ""
        img.loading = "lazy"
        img.referrerPolicy = "no-referrer"
        img.onerror = () => img.remove()
        img.src = url.href
        thumb.append(img)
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
    footer.hidden = true
    if (reset) {
      list.replaceChildren()
      list.scrollTop = 0
      limit = 40
    }
    const start = from.value ? Date.parse(from.value) : -Infinity
    const end = through.value ? Date.parse(through.value) : Infinity
    $("#start").textContent = Number.isFinite(start) ? dateFormat.format(start) : "Earliest"
    $("#end").textContent = Number.isFinite(end) ? dateFormat.format(end) : "Latest"
    $(".span").classList.toggle("start", Boolean(from.value))
    $(".span").classList.toggle("end", Boolean(through.value))
    if (age.value === "custom" && !from.value && !through.value) {
      status.textContent = "Enter a start or end date."
      note.textContent = ""
      return
    }
    if (!from.validity.valid || !through.validity.valid || !(start <= end)) {
      status.textContent = "Enter a valid date range, earliest first."
      note.textContent = ""
      return
    }
    const visible = images.filter(({ time }) => inRange(time, start, end))
    if (complete && !scan) {
      targets = visible.filter(image => image.canDelete)
      footer.hidden = !targets.length
      $("#trash span").textContent = `Move ${targets.length} to Trash`
    }
    const missing = images.filter(image => image.time == null).length
    const total = `${images.length} image${images.length === 1 ? "" : "s"}`
    status.textContent = visible.length === images.length ? total : `${visible.length} of ${total}`
    if (complete && !visible.length) status.textContent = images.length ? "No images in this range" : "No images found"
    note.textContent = [progress, missing && `${missing} undated`].filter(Boolean).join(" · ")
    // While paging, retain the user's position and already loaded thumbnails.
    more.remove()
    for (const image of visible.slice(list.childElementCount, limit)) list.append(row(image))
    if (limit < visible.length) list.append(more)
  }

  async function load() {
    if (age.value && age.value !== "custom") through.value = ageCutoff(age.value)
    complete = false
    scan = new AbortController()
    const { signal } = scan
    setBusy(true)
    images.length = 0
    progress = "Loading Library…"
    render()
    try {
      for await (const page of api.pages(signal)) {
        signal.throwIfAborted()
        images.push(...page)
        render(false)
      }
      complete = true
      progress = ""
    } catch (error) {
      progress = "Partial preview · " + (signal.aborted ? "Stopped" : failure(error))
    } finally {
      scan = null
      setBusy(false)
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
    const count = `${batch.length} image${batch.length === 1 ? "" : "s"}`
    $("#question").textContent = forever ? `Permanently delete ${count}?` : `Move ${count} to Trash?`
    const range = [from.value && "From " + from.value.replace("T", " "), through.value && "Through " + through.value.replace("T", " ")]
    $("#scope").textContent = range.filter(Boolean).join(" · ") || "All dates, including undated images."
    review.classList.toggle("forever", forever)
    $("#notice").textContent = forever ? "Skips Trash. This can’t be undone." : "Items in Trash are deleted after 30 days."
    accept.textContent = forever ? "Permanently delete" : "Move to Trash"
    footer.hidden = true
    review.hidden = false
    cancel.focus()
    cancel.onclick = () => {
      review.hidden = true
      accept.onclick = null
      footer.hidden = false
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
    age.disabled = from.disabled = through.disabled = clear.disabled = more.disabled = true
    footer.hidden = true
    setBusy(true)
    action.focus()
    const remove = forever ? api.deletePermanently : api.trash
    const verb = forever ? "Permanently deleted" : "Moved"
    const removed = new Set()
    const update = () => {
      status.textContent = `${forever ? "Deleting" : "Moving to Trash"} · ${removed.size} of ${batch.length}`
      note.textContent = ""
    }
    update()
    try {
      for await (const image of remove(batch, signal)) {
        removed.add(image.id)
        if (!signal.aborted) update()
      }
      progress = `${verb} ${removed.size}` + (forever ? "" : " to Trash")
    } catch (error) {
      const stopped = error === signal.reason
      complete = stopped
      progress = `${removed.size} of ${batch.length} confirmed. ` + (stopped ? "Stopped." : failure(error))
    } finally {
      scan = null
      age.disabled = from.disabled = through.disabled = clear.disabled = more.disabled = false
      setBusy(false)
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
      note.textContent = "Stopping after active requests finish…"
    }
  }
  age.onchange = () => {
    if (age.value === "custom") {
      $("details").open = true
      from.focus()
    } else {
      from.value = ""
      through.value = age.value ? ageCutoff(age.value) : ""
    }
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
