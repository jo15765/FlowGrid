import { todayIso as zoneToday, shiftIso, loadTimezone } from "./timezone.js"

export function uid(prefix) {
  return prefix + Math.random().toString(36).slice(2, 9)
}

export function userById(state, id) {
  return state.users.find((u) => u.id === id) || null
}

export function projectById(state, id) {
  return state.projects.find((p) => p.id === id) || null
}

export function taskById(state, id) {
  return state.tasks.find((t) => t.id === id) || null
}

export function topTasks(state) {
  return state.tasks.filter((t) => !t.parentId)
}

export function subtasksOf(state, id) {
  return state.tasks.filter((t) => t.parentId === id)
}

export function commentsOf(state, id) {
  return state.comments.filter((c) => c.taskId === id)
}

export function myTasks(state) {
  const me = state.currentUserId
  return topTasks(state).filter((t) => t.assigneeId === me)
}

export function unreadInbox(state) {
  return state.inbox.filter((n) => !n.read).length
}

export function todayIso() {
  return zoneToday(loadTimezone())
}

export function formatDue(iso) {
  if (!iso) return ""
  const today = todayIso()
  if (iso === today) return "Today"
  if (iso === shiftIso(today, -1)) return "Yesterday"
  if (iso === shiftIso(today, 1)) return "Tomorrow"
  const d = new Date(iso + "T12:00:00")
  return d.toLocaleDateString("en-US", { timeZone: loadTimezone(), month: "short", day: "numeric" })
}

export function dueClass(iso) {
  if (!iso) return ""
  const today = todayIso()
  if (iso < today) return "overdue"
  if (iso === today) return "today"
  return ""
}

export function patchTask(state, id, patch) {
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
  }
}

export function addInbox(state, item) {
  return { ...state, inbox: [{ ...item, id: uid("n"), createdAt: new Date().toISOString(), read: false }, ...state.inbox] }
}
