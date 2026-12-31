const KEY = "flowgrid-theme"

export const THEME_OPTIONS = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "system", label: "Match browser" },
]

export function loadThemePref() {
  try {
    const v = localStorage.getItem(KEY)
    if (v === "dark" || v === "light" || v === "system") return v
  } catch {}
  return "system"
}

export function resolvedTheme(pref) {
  if (pref === "light" || pref === "dark") return pref
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"
}

export function applyTheme(pref) {
  const resolved = resolvedTheme(pref)
  document.documentElement.dataset.theme = resolved
  document.documentElement.style.colorScheme = resolved
}

export function persistTheme(pref) {
  localStorage.setItem(KEY, pref)
  applyTheme(pref)
  return pref
}

export function initTheme() {
  applyTheme(loadThemePref())
  const mq = window.matchMedia("(prefers-color-scheme: dark)")
  const onChange = () => {
    if (loadThemePref() === "system") applyTheme("system")
  }
  if (mq.addEventListener) mq.addEventListener("change", onChange)
  else mq.addListener(onChange)
  return () => {
    if (mq.removeEventListener) mq.removeEventListener("change", onChange)
    else mq.removeListener(onChange)
  }
}
