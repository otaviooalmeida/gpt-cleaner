// Shared by the toolbar popup and the isolated Library panel. Only static SVG paths go into markup.
function cleanerIcon(name) {
  const paths = {
    sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    moon: "M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z",
    close: "M5 5l14 14M5 19L19 5",
    refresh: "M20 10a8 8 0 1 0-.8 6M20 4v6h-6",
    calendar: "M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM7 3v4m10-4v4M3 10h18",
    trash: "M3 6h18M9 6V3h6v3M5 6l1 13q.1 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7",
    down: "M6 9l6 6 6-6",
    image: "M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 3 3 5-6 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z"
  }
  return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
}

function mountCleanerHeader(root, close) {
  root.insertAdjacentHTML("afterbegin", `
    <style>
      .cleaner {
        color-scheme: dark;
        --bg: #101112; --bar: #151617; --field: #1e2022; --hover: #292c2f;
        --line: #2b2d30; --edge: #6b7178; --fg: #f2f3f4; --sub: #adb2b8;
        --accent: #a7dbff; --on-accent: #0b2740; --active: #c4e7ff;
        --danger: #ffaaa1; --alert: #382423; --confirm: #ffaaa1; --on-confirm: #451511;
        font: 14px/1.4 system-ui, sans-serif; font-variant-numeric: tabular-nums;
        color: var(--fg); background: var(--bg); scrollbar-color: var(--edge) transparent;
        accent-color: var(--accent); caret-color: var(--accent);
      }
      .cleaner[data-theme="light"] {
        color-scheme: light;
        --bg: #fff; --bar: #eff6fc; --field: #f3f8fe; --hover: #dcebf8;
        --line: #ccdeee; --edge: #718ba5; --fg: #112b42; --sub: #45617b;
        --accent: #085e99; --on-accent: #fff; --active: #064a7b;
        --danger: #aa281e; --alert: #ffebe8; --confirm: #ae2b21; --on-confirm: #fff;
      }
      *, *::before, *::after { box-sizing: border-box; }
      [hidden] { display: none !important; }
      ::selection { background: var(--accent); color: var(--on-accent); }
      :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      header, button, .primary { display: flex; align-items: center; gap: 9px; }
      header { padding: 12px 16px 12px 22px; background: var(--bar); border-bottom: 1px solid var(--line); gap: 5px; }
      header h1 { margin: 0 0 0 5px; font-size: 17px; font-weight: 650; letter-spacing: -.4px; }
      #theme { margin-left: auto; }
      header button { width: 34px; height: 34px; padding: 0; color: var(--sub); }
      a { color: var(--accent); text-underline-offset: 3px; }
      a:hover { color: var(--active); }
      button, input, select, .primary { font: inherit; color: inherit; border-radius: 9px; }
      button, .primary { cursor: pointer; border: none; background: transparent; justify-content: center;
        min-height: 34px; font-weight: 550; padding: 6px 10px; text-decoration: none; }
      button:hover:not(:disabled) { background: var(--hover); }
      .cleaner .primary { background: var(--accent); color: var(--on-accent); min-height: 42px; width: 100%; }
      .cleaner .primary:hover { background: var(--active); }
      :disabled { cursor: default; opacity: .7; }
      .cleaner .primary:disabled { opacity: 1; color: var(--sub); background: var(--field); }
      svg { flex: none; }
      small { color: var(--sub); font-size: 12px; font-weight: 400; }
    </style>
    <header>
      <svg class="brand" width="27" height="27" viewBox="0 0 96 96" aria-hidden="true">
        <defs>
          <linearGradient id="sweep" x2=".68" y2="1">
            <stop stop-color="#0ba991"/>
            <stop offset="1" stop-color="#005655"/>
          </linearGradient>
        </defs>
        <rect width="96" height="96" rx="23" fill="url(#sweep)"/>
        <path fill="#fff" d="M35 36Q41 29 50 34L68 14C75 7 85 17 78 24L58 42Q65 50 60 58Z"/>
        <path fill="#fff" d="M31 40 56 62C48 75 41 78 29 80Q39 72 40 64Q33 75 13 75Q26 69 30 57Q22 66 9 66C22 58 23 47 31 40Z"/>
        <path fill="#ffe575" d="M26 8Q28 21 41 23Q28 25 26 38Q24 25 11 23Q24 21 26 8ZM72 53Q74 63 84 65Q74 67 72 77Q70 67 60 65Q70 63 72 53Z"/>
      </svg>
      <h1>GPT Cleaner</h1>
      <button id="theme"></button>
      ${close ? `<button id="close" aria-label="Close preview" title="Close preview">${cleanerIcon("close")}</button>` : ""}
    </header>`)
  if (close) root.querySelector("#close").onclick = close
  return bindCleanerTheme(root, root.querySelector("#theme"))
}

function bindCleanerTheme(root, button) {
  function apply(theme) {
    const light = theme === "light"
    root.dataset.theme = light ? "light" : "dark"
    button.title = button.ariaLabel = `Switch to ${light ? "dark" : "light"} theme`
    button.innerHTML = cleanerIcon(light ? "moon" : "sun")
  }
  apply("dark")
  let changed = false
  const storage = chrome.storage.local
  function sync(changes) {
    if (changes.theme) {
      changed = true
      apply(changes.theme.newValue)
    }
  }
  storage.onChanged.addListener(sync)
  storage.get("theme").then(({ theme }) => {
    if (!changed) apply(theme)
  }).catch(() => {}) // Keep the local toggle usable if storage is unavailable.
  button.onclick = () => {
    changed = true
    apply(root.dataset.theme === "dark" ? "light" : "dark")
    storage.set({ theme: root.dataset.theme }).catch(() => {})
  }
  return () => storage.onChanged.removeListener(sync)
}
