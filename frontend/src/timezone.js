const KEY = "flowgrid-timezone"
export const DEFAULT_TZ = "America/New_York"

export const TIMEZONE_OPTIONS = [
  { id: "America/New_York", label: "Eastern (EST/EDT)" },
  { id: "America/Chicago", label: "Central (CST/CDT)" },
  { id: "America/Denver", label: "Mountain (MST/MDT)" },
  { id: "America/Los_Angeles", label: "Pacific (PST/PDT)" },
  { id: "America/Phoenix", label: "Arizona (MST)" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
  { id: "UTC", label: "UTC" },
  { id: "Europe/London", label: "London" },
  { id: "Europe/Paris", label: "Central Europe" },
  { id: "Asia/Kolkata", label: "India" },
  { id: "Asia/Tokyo", label: "Tokyo" },
  { id: "Australia/Sydney", label: "Sydney" },
]

export function loadTimezone() {
  try {
    const v = localStorage.getItem(KEY)
    if (v && TIMEZONE_OPTIONS.some((o) => o.id === v)) return v
  } catch {}
  return DEFAULT_TZ
}

export function persistTimezone(id) {
  const next = TIMEZONE_OPTIONS.some((o) => o.id === id) ? id : DEFAULT_TZ
  localStorage.setItem(KEY, next)
  return next
}

function parts(date, timeZone) {
  const map = {}
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date)) {
    if (p.type !== "literal") map[p.type] = p.value
  }
  return map
}

export function dateIsoInZone(date, timeZone = loadTimezone()) {
  const p = parts(date, timeZone)
  return `${p.year}-${p.month}-${p.day}`
}

export function todayIso(timeZone = loadTimezone()) {
  return dateIsoInZone(new Date(), timeZone)
}

export function shiftIso(base, days) {
  const [y, m, d] = base.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`
}

export function formatLongDate(date = new Date(), timeZone = loadTimezone()) {
  return date.toLocaleDateString("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

export function formatDateTime(value, timeZone = loadTimezone()) {
  if (!value) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number)
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
      year: "numeric",
    })
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  })
}

export function greeting(timeZone = loadTimezone()) {
  const hour = Number(parts(new Date(), timeZone).hour)
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

export function calendarMonth(timeZone = loadTimezone()) {
  const today = todayIso(timeZone)
  const [year, month] = today.split("-").map(Number)
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const firstIso = `${year}-${String(month).padStart(2, "0")}-01`
  let startWeekday = 0
  for (let h = 0; h < 24; h++) {
    const inst = new Date(Date.UTC(year, month - 1, 1, h, 0, 0))
    if (dateIsoInZone(inst, timeZone) === firstIso) {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
      const idx = names.indexOf(parts(inst, timeZone).weekday)
      startWeekday = idx >= 0 ? idx : 0
      break
    }
  }
  return { year, month, daysInMonth, startWeekday, todayDay: Number(today.slice(-2)), today }
}
