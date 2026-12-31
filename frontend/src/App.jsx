import React, { useEffect, useMemo, useRef, useState } from "react"
import * as Icon from "./icons.jsx"
import { initTheme, persistTheme, loadThemePref, THEME_OPTIONS } from "./theme.js"
import {
  loadTimezone, persistTimezone, TIMEZONE_OPTIONS,
  greeting, formatLongDate, formatDateTime, dateIsoInZone, calendarMonth, shiftIso,
} from "./timezone.js"
import { api } from "./api.js"
import Login from "./Login.jsx"
import {
  uid, userById, projectById, taskById,
  topTasks, subtasksOf, commentsOf, myTasks, unreadInbox, formatDue, dueClass,
  patchTask, todayIso,
} from "./store.js"
import {
  AdminConsole, FormsView, RulesView, WorkloadView, ReportingView, TemplatesView,
  TimesheetsView, AgentsView, KnowledgeView, StrategyView, PeopleEnterprise,
  TableView, GanttView, ProofingView, ClientsView,
} from "./enterprise.jsx"

const CREATE_ITEMS = [
  ["Task", "check"], ["Project", "folder"], ["Page", "page"], ["Message", "chat"],
  ["Team", "people"], ["Portfolio", "briefcase"], ["Goal", "goal"], ["Table", "table"], ["Invite", "invite"],
]

export default function App() {
  const [session, setSession] = useState("loading")
  const [state, setState] = useState(null)
  const [route, setRoute] = useState(() => (
    new URLSearchParams(window.location.search).get("admin") === "identity"
      ? { name: "admin", tab: "identity" }
      : { name: "home" }
  ))
  const [taskId, setTaskId] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [modal, setModal] = useState(null)
  const [rail, setRail] = useState("work")
  const [sidebar, setSidebar] = useState(true)
  const [homeTab, setHomeTab] = useState("upcoming")
  const [composer, setComposer] = useState(null)
  const [themePref, setThemePref] = useState(loadThemePref)
  const [tz, setTz] = useState(loadTimezone)
  const [themeOpen, setThemeOpen] = useState(false)
  const skipSave = useRef(true)
  const me = state ? userById(state, state.currentUserId) : null

  useEffect(() => initTheme(), [])
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        await api("/auth/me")
        const workspace = await api("/workspace")
        if (cancelled) return
        skipSave.current = true
        setState(workspace)
        setSession("in")
      } catch {
        if (!cancelled) setSession("out")
      }
    })()
    return () => { cancelled = true }
  }, [])
  useEffect(() => {
    if (!state || session !== "in") return
    if (skipSave.current) {
      skipSave.current = false
      return
    }
    const t = setTimeout(() => {
      api("/workspace", { method: "PUT", body: state }).catch(() => {})
    }, 400)
    return () => clearTimeout(t)
  }, [state, session])
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen(true)
      }
      if (e.key === "Escape") {
        setCreateOpen(false)
        setSearchOpen(false)
        setModal(null)
        setTaskId(null)
        setThemeOpen(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  if (session === "loading") {
    return <div className="login-wrap"><p className="login-lead">Loading FlowGrid…</p></div>
  }
  if (session === "out" || !state || !me) return <Login />

  const unread = unreadInbox(state)
  const selected = taskId ? taskById(state, taskId) : null
  const project = route.name === "project" ? projectById(state, route.id) : null

  function go(name, extra) {
    setRoute({ name, ...extra })
    setCreateOpen(false)
    if (name !== "project" && name !== "my") setTaskId(null)
  }

  function update(next) { setState(next) }

  function openTask(id) {
    const t = taskById(state, id)
    if (t?.unread) update(patchTask(state, id, { unread: false }))
    setTaskId(id)
  }

  function toggleComplete(id) {
    const t = taskById(state, id)
    update(patchTask(state, id, { completed: !t.completed }))
  }

  function addTask({ name, projectId, sectionId, assigneeId, dueOn, mySection }) {
    const task = {
      id: uid("t"), name, projectId, sectionId, assigneeId: assigneeId ?? null,
      dueOn: dueOn || null, startOn: null, mySection: mySection || "recent",
      fields: {}, unread: false, description: "", completed: false, parentId: null,
      followers: [], likedBy: [], blockedBy: [], createdAt: new Date().toISOString(),
    }
    update({ ...state, tasks: [task, ...state.tasks] })
    return task
  }

  function createFromMenu(kind) {
    setCreateOpen(false)
    if (kind === "Task") setModal({ type: "task" })
    else if (kind === "Project") setModal({ type: "project" })
    else if (kind === "Portfolio") setModal({ type: "portfolio" })
    else if (kind === "Goal") setModal({ type: "goal" })
    else if (kind === "Page") setModal({ type: "page" })
    else if (kind === "Message") setModal({ type: "message" })
    else if (kind === "Team") setModal({ type: "team" })
    else if (kind === "Invite") setModal({ type: "invite" })
    else if (kind === "Table") setModal({ type: "table" })
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => {})
    setSession("out")
    setState(null)
  }

  return (
    <div className="app">
      <Rail
        rail={rail} setRail={setRail} go={go} me={me}
        themePref={themePref} tz={tz} themeOpen={themeOpen} setThemeOpen={setThemeOpen}
        onTheme={(pref) => { persistTheme(pref); setThemePref(pref) }}
        onTz={(id) => { persistTimezone(id); setTz(id) }}
        onSignOut={signOut}
      />
      {sidebar && rail === "work" && route.name !== "admin" && (
        <Sidebar
          state={state} route={route} go={go} unread={unread}
          createOpen={createOpen} setCreateOpen={setCreateOpen}
          createFromMenu={createFromMenu} me={me}
        />
      )}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setSidebar((s) => !s)} aria-label="Collapse sidebar"><Icon.Menu /></button>
          <button className="search" onClick={() => setSearchOpen(true)}>
            <Icon.Search /> Search {state.workspace}
          </button>
          <button className="dash-btn" onClick={() => setModal({ type: "dash" })}>
            <span className="spark">✦</span> Work with Dash
          </button>
        </header>
        <div className="content">
          <div className="canvas">
            {rail === "work" && route.name === "home" && (
              <Home state={state} me={me} homeTab={homeTab} setHomeTab={setHomeTab} go={go} openTask={openTask} toggleComplete={toggleComplete} />
            )}
            {rail === "work" && route.name === "inbox" && (
              <Inbox state={state} update={update} openTask={openTask} />
            )}
            {rail === "work" && route.name === "my" && (
              <MyTasks state={state} route={route} setRoute={setRoute} openTask={openTask} toggleComplete={toggleComplete} addTask={addTask} composer={composer} setComposer={setComposer} taskId={taskId} />
            )}
            {rail === "work" && route.name === "projects" && (
              <ProjectsIndex state={state} go={go} setModal={setModal} />
            )}
            {rail === "work" && route.name === "project" && project && (
              <ProjectView state={state} project={project} route={route} setRoute={setRoute} openTask={openTask} toggleComplete={toggleComplete} addTask={addTask} update={update} composer={composer} setComposer={setComposer} taskId={taskId} />
            )}
            {rail === "work" && route.name === "portfolios" && (
              <Portfolios state={state} go={go} />
            )}
            {rail === "work" && route.name === "admin" && (
              <AdminConsole state={state} update={update} tab={route.tab} setTab={(id) => go("admin", { tab: id })} />
            )}
            {rail === "work" && route.name === "forms" && <FormsView state={state} />}
            {rail === "work" && route.name === "rules" && <RulesView state={state} update={update} />}
            {rail === "work" && route.name === "workload" && <WorkloadView state={state} />}
            {rail === "work" && route.name === "reporting" && <ReportingView state={state} />}
            {rail === "work" && route.name === "templates" && <TemplatesView state={state} />}
            {rail === "work" && route.name === "timesheets" && <TimesheetsView state={state} />}
            {rail === "work" && route.name === "proofing" && <ProofingView />}
            {rail === "strategy" && <StrategyView state={state} />}
            {rail === "people" && <PeopleEnterprise state={state} />}
            {rail === "agents" && <AgentsView state={state} />}
            {rail === "knowledge" && <KnowledgeView state={state} />}
            {rail === "clients" && <ClientsView state={state} go={go} />}
          </div>
          {selected && (
            <TaskPane
              state={state} task={selected} me={me} update={update}
              close={() => setTaskId(null)} toggleComplete={toggleComplete} go={go}
            />
          )}
        </div>
      </div>
      {searchOpen && <SearchModal state={state} close={() => setSearchOpen(false)} openTask={openTask} go={go} />}
      {modal && <Modal modal={modal} close={() => setModal(null)} state={state} update={update} addTask={addTask} go={go} me={me} />}
    </div>
  )
}

function Rail({ rail, setRail, go, me, themePref, tz, themeOpen, setThemeOpen, onTheme, onTz, onSignOut }) {
  const items = [
    ["work", "Work", <Icon.Work key="w" />],
    ["agents", "Agents", <Icon.Agents key="a" />],
    ["strategy", "Strategy", <Icon.Strategy key="s" />],
    ["knowledge", "Knowledge", <Icon.Book key="k" />],
    ["people", "People", <Icon.People key="p" />],
    ["clients", "Clients", <Icon.Briefcase key="c" />],
  ]
  useEffect(() => {
    if (!themeOpen) return
    const close = (e) => {
      if (!e.target.closest(".rail-foot")) setThemeOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [themeOpen, setThemeOpen])
  return (
    <nav className="rail">
      {items.map(([id, label, icon]) => (
        <button key={id} className={"rail-btn" + (rail === id ? " active" : "")} onClick={() => { setRail(id); if (id === "work") go("home") }}>
          {icon}<span>{label}</span>
        </button>
      ))}
      <div className="rail-spacer" />
      <button className="icon-btn" title="Invite"><Icon.Invite /></button>
      <button className="icon-btn" title="Help"><Icon.Help /></button>
      <div className="rail-foot">
        {themeOpen && (
          <div className="menu theme-menu" role="menu">
            <div className="label">Appearance</div>
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                role="menuitemradio"
                aria-checked={themePref === opt.id}
                onClick={() => onTheme(opt.id)}
              >
                {opt.label}
                {themePref === opt.id && <span className="theme-check">✓</span>}
              </button>
            ))}
            <div className="label">Time zone</div>
            <select
              className="tz-select"
              value={tz}
              aria-label="Time zone"
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => onTz(e.target.value)}
            >
              {TIMEZONE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
            <p className="tz-hint">Dates and times default to Eastern (EST/EDT). Change it here for this browser.</p>
            <div className="nav-split" />
            <button onClick={() => { setThemeOpen(false); go("admin", { tab: "identity" }); setRail("work") }}>Admin console</button>
            <button onClick={onSignOut}>Sign out</button>
          </div>
        )}
        <button
          className="rail-avatar"
          style={{ background: me.color }}
          aria-label="Account and appearance"
          aria-expanded={themeOpen}
          onClick={() => setThemeOpen((v) => !v)}
        >
          {me.initials}
        </button>
      </div>
    </nav>
  )
}

function Sidebar({ state, route, go, unread, createOpen, setCreateOpen, createFromMenu, me }) {
  return (
    <aside className="sidebar">
      <div className="side-head">
        <div className="dropdown-wrap">
          <button className="create-btn" onClick={() => setCreateOpen((v) => !v)}>
            <span className="plus">+</span> Create
          </button>
          {createOpen && (
            <div className="menu" style={{ top: 40, left: 12 }}>
              {CREATE_ITEMS.map(([label]) => (
                <button key={label} onClick={() => createFromMenu(label)}>{label}</button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="side-scroll">
        <div className="nav">
          <div className="nav-label">Work</div>
          <NavItem icon={<Icon.Home />} label="Home" active={route.name === "home"} onClick={() => go("home")} />
          <NavItem icon={<Icon.Bell />} label="Inbox" active={route.name === "inbox"} badge={unread} onClick={() => go("inbox")} />
          <NavItem icon={<Icon.CheckCircle />} label="My tasks" active={route.name === "my"} onClick={() => go("my", { tab: "list" })} />
          <NavItem icon={<Icon.Folder />} label="Projects" active={route.name === "projects"} onClick={() => go("projects")} />
          <NavItem icon={<Icon.Briefcase />} label="Portfolios" active={route.name === "portfolios"} onClick={() => go("portfolios")} />
          <NavItem icon={<Icon.Dash />} label="Reporting" active={route.name === "reporting"} onClick={() => go("reporting")} />
          <NavItem icon={<Icon.Timeline />} label="Workload" active={route.name === "workload"} onClick={() => go("workload")} />
          <NavItem icon={<Icon.Page />} label="Forms" active={route.name === "forms"} onClick={() => go("forms")} />
          <NavItem icon={<Icon.CheckCircle />} label="Rules" active={route.name === "rules"} onClick={() => go("rules")} />
          <NavItem icon={<Icon.Table />} label="Templates" active={route.name === "templates"} onClick={() => go("templates")} />
          <NavItem icon={<Icon.Cal />} label="Timesheets" active={route.name === "timesheets"} onClick={() => go("timesheets")} />
          <NavItem icon={<Icon.Thumb />} label="Proofing" active={route.name === "proofing"} onClick={() => go("proofing")} />
          {me.role === "super_admin" || me.role === "admin" ? (
            <NavItem icon={<Icon.Gear />} label="Admin console" active={route.name === "admin"} onClick={() => go("admin", { tab: "identity" })} />
          ) : null}
        </div>
        <div className="nav-split" />
        <div className="work-head"><span>Work</span><button className="icon-btn" onClick={() => createFromMenu("Project")}><Icon.Plus /></button></div>
        <div className="nav">
          {state.projects.filter((p) => p.starred).concat(state.projects.filter((p) => !p.starred)).map((p) => (
            <button key={p.id} className={"proj-row" + (route.id === p.id ? " active" : "")} onClick={() => go("project", { id: p.id, tab: "list" })}>
              <Icon.ProjectGlyph icon={p.icon} color={p.color} />
              <span className="name">{p.name}</span>
            </button>
          ))}
          {state.portfolios.map((pf) => (
            <button key={pf.id} className="proj-row" onClick={() => go("portfolios")}>
              <Icon.ProjectGlyph icon="folder" color={pf.color} />
              <span className="name">{pf.name}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  )
}

function NavItem({ icon, label, active, badge, onClick }) {
  return (
    <button className={"nav-item" + (active ? " active" : "")} onClick={onClick}>
      {icon}<span>{label}</span>
      {badge > 0 && <span className="badge">{badge}</span>}
    </button>
  )
}

function Avatar({ user, size }) {
  if (!user) return <span className={"avatar empty" + (size === "lg" ? " lg" : "")} />
  return <span className={"avatar" + (size === "lg" ? " lg" : "")} style={{ background: user.color }} title={user.name}>{user.initials}</span>
}

function Home({ state, me, homeTab, setHomeTab, go, openTask, toggleComplete }) {
  const mine = myTasks(state)
  const today = todayIso()
  const upcoming = mine.filter((t) => !t.completed && t.dueOn && t.dueOn >= today)
  const overdue = mine.filter((t) => !t.completed && t.dueOn && t.dueOn < today)
  const completed = mine.filter((t) => t.completed)
  const list = homeTab === "overdue" ? overdue : homeTab === "completed" ? completed : upcoming.concat(mine.filter((t) => !t.completed && !t.dueOn)).slice(0, 8)
  const kicker = formatLongDate()
  return (
    <div className="page">
      <div className="kicker">{kicker}</div>
      <h1 className="h1">{greeting()}, {me.name.split(" ")[0]}</h1>
      <div className="home-meta" style={{ marginBottom: 18 }}>
        <span>My week</span>
        <span>✓ {completed.length} tasks completed</span>
        <span>{state.users.filter((u) => !u.paused).length} {state.users.filter((u) => !u.paused).length === 1 ? "person" : "people"}</span>
      </div>
      <div className="widgets">
        <div className="widget">
          <div className="widget-head"><Avatar user={me} /><h3>My tasks</h3></div>
          <div className="tabs-mini">
            {[["upcoming", "Upcoming"], ["overdue", `Overdue (${overdue.length})`], ["completed", "Completed"]].map(([id, l]) => (
              <button key={id} className={"chip" + (homeTab === id ? " active" : "")} onClick={() => setHomeTab(id)}>{l}</button>
            ))}
          </div>
          {list.map((t) => (
            <div className="task-mini" key={t.id} onClick={() => openTask(t.id)}>
              <button className={"check" + (t.completed ? " done" : "")} onClick={(e) => { e.stopPropagation(); toggleComplete(t.id) }} />
              <span className={"title" + (t.completed ? " strike" : "")}>{t.name}</span>
              {t.projectId && <ProjectChip state={state} id={t.projectId} />}
            </div>
          ))}
          <button className="add-inline" onClick={() => go("my", { tab: "list" })}>+ Create task</button>
        </div>
        <div className="widget">
          <div className="widget-head"><h3>Projects</h3><button className="ghost" onClick={() => go("projects")}>Browse projects</button></div>
          <div className="proj-grid">
            <button className="proj-tile" onClick={() => go("projects")}>
              <span className="picon add">+</span> Create project
            </button>
            {state.projects.map((p) => (
              <button key={p.id} className="proj-tile" onClick={() => go("project", { id: p.id, tab: "list" })}>
                <Icon.ProjectGlyph icon={p.icon} color={p.color} size={28} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="widget">
          <div className="widget-head"><h3>People</h3></div>
          <div className="tabs-mini"><span className="chip active">This week</span></div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {state.users.map((u) => (
              <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Avatar user={u} size="lg" /> {u.name}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function ProjectChip({ state, id }) {
  const p = projectById(state, id)
  if (!p) return null
  return <span className="proj-chip"><Icon.ProjectGlyph icon={p.icon} color={p.color} />{p.name}</span>
}

function Inbox({ state, update, openTask }) {
  const today = todayIso()
  const yesterday = shiftIso(today, -1)
  const groups = [
    ["Today", (n) => dateIsoInZone(new Date(n.createdAt)) === today],
    ["Yesterday", (n) => dateIsoInZone(new Date(n.createdAt)) === yesterday],
    ["Older", (n) => {
      const day = dateIsoInZone(new Date(n.createdAt))
      return day !== today && day !== yesterday
    }],
  ]
  return (
    <div className="inbox">
      <h1>Inbox</h1>
      <div className="view-tabs">
        <span className="view-tab active">Activity</span>
        <span className="view-tab">Archive</span>
        <span className="view-tab">@Mentioned</span>
      </div>
      {groups.map(([label, pred]) => {
        const items = state.inbox.filter(pred)
        if (!items.length) return null
        return (
          <div key={label}>
            <div className="group-label">{label}</div>
            {items.map((n) => {
              const actor = userById(state, n.actorId)
              const task = taskById(state, n.taskId)
              const proj = task ? projectById(state, task.projectId) : null
              return (
                <button key={n.id} className={"in-item" + (!n.read ? " unread" : "")} onClick={() => {
                  update({ ...state, inbox: state.inbox.map((x) => x.id === n.id ? { ...x, read: true } : x) })
                  if (task) openTask(task.id)
                }}>
                  <Avatar user={actor} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {proj && <div style={{ color: "var(--muted)", fontSize: 12 }}>{proj.name}</div>}
                    <div style={{ fontWeight: 600 }}>{task?.name}</div>
                    <div style={{ color: "var(--muted)" }}>{actor?.name} {n.text}</div>
                    <div style={{ color: "var(--faint)", fontSize: 12 }}>{formatDateTime(n.createdAt)}</div>
                  </div>
                  {!n.read && <span className="in-dot" />}
                </button>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function MyTasks({ state, route, setRoute, openTask, toggleComplete, addTask, composer, setComposer, taskId }) {
  const tab = route.tab || "list"
  const sections = [
    { id: "recent", name: "Recently assigned" },
    { id: "today", name: "Today" },
    { id: "upcoming", name: "Upcoming" },
    { id: "later", name: "Later" },
  ]
  const tasks = myTasks(state)
  return (
    <div>
      <div className="proj-header">
        <div className="title-row"><Avatar user={userById(state, state.currentUserId)} size="lg" /><h1>My tasks</h1></div>
        <div className="view-tabs">
          {["list", "board", "calendar"].map((t) => (
            <button key={t} className={"view-tab" + (tab === t ? " active" : "")} onClick={() => setRoute({ ...route, tab: t })}>{t[0].toUpperCase() + t.slice(1)}</button>
          ))}
        </div>
      </div>
      <div className="toolbar">
        <button className="add-task-btn" onClick={() => setComposer({ sectionId: "today" })}>+ Add task</button>
      </div>
      {tab === "list" && (
        <ListBody
          state={state} sections={sections} tasks={tasks} groupKey="mySection"
          openTask={openTask} toggleComplete={toggleComplete} composer={composer} setComposer={setComposer}
          addTask={(s, name) => addTask({ name, assigneeId: state.currentUserId, mySection: s.id, projectId: null, sectionId: null })}
          taskId={taskId} showProject
        />
      )}
      {tab === "board" && (
        <BoardBody state={state} sections={sections} tasks={tasks} groupKey="mySection" openTask={openTask} toggleComplete={toggleComplete} taskId={taskId} />
      )}
      {tab === "calendar" && <CalendarBody state={state} tasks={tasks} openTask={openTask} />}
    </div>
  )
}

function ProjectsIndex({ state, go, setModal }) {
  return (
    <div className="page">
      <h1 className="h1">Projects</h1>
      <div className="proj-grid">
        <button className="proj-tile" onClick={() => setModal({ type: "project" })}>
          <span className="picon add">+</span> Create project
        </button>
        {state.projects.map((p) => (
          <button key={p.id} className="proj-tile" onClick={() => go("project", { id: p.id, tab: "list" })}>
            <Icon.ProjectGlyph icon={p.icon} color={p.color} size={28} />
            <div>
              <div>{p.name}</div>
              <div style={{ color: "var(--muted)", fontSize: 12 }}>{p.team}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

function ProjectView({ state, project, route, setRoute, openTask, toggleComplete, addTask, update, composer, setComposer, taskId }) {
  const tab = route.tab || "list"
  const tasks = topTasks(state).filter((t) => t.projectId === project.id)
  const tabs = ["list", "board", "calendar", "timeline", "gantt", "table", "dashboard", "notes", "workload", "proofing"]
  function star() {
    update({ ...state, projects: state.projects.map((p) => p.id === project.id ? { ...p, starred: !p.starred } : p) })
  }
  return (
    <div>
      <div className="proj-header">
        <div className="crumb">{project.team} / Project</div>
        <div className="title-row">
          <Icon.ProjectGlyph icon={project.icon} color={project.color} size={22} />
          <h1>{project.name}</h1>
          <button className="icon-btn" onClick={star}><Icon.Star on={project.starred} /></button>
          <span className={"status-dot " + project.status} />
          <span style={{ color: "var(--muted)", fontSize: 13 }}>{project.status.replace("_", " ")}</span>
        </div>
        <div className="view-tabs">
          {tabs.map((t) => (
            <button key={t} className={"view-tab" + (tab === t ? " active" : "")} onClick={() => setRoute({ ...route, tab: t })}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="toolbar">
        <button className="add-task-btn" onClick={() => setComposer({ sectionId: project.sections[0]?.id })}>+ Add task</button>
        <div className="right">
          <span className="ghost"><Icon.Filter /> Filter</span>
          <span className="ghost"><Icon.Sort /> Sort</span>
        </div>
      </div>
      {tab === "list" && (
        <ListBody
          state={state} sections={project.sections} tasks={tasks} groupKey="sectionId"
          openTask={openTask} toggleComplete={toggleComplete} composer={composer} setComposer={setComposer}
          addTask={(s, name) => addTask({ name, projectId: project.id, sectionId: s.id, mySection: "recent" })}
          taskId={taskId} showAssignee showDue
        />
      )}
      {tab === "board" && (
        <BoardBody state={state} sections={project.sections} tasks={tasks} groupKey="sectionId" openTask={openTask} toggleComplete={toggleComplete} taskId={taskId} />
      )}
      {tab === "calendar" && <CalendarBody state={state} tasks={tasks} openTask={openTask} />}
      {tab === "timeline" && <TimelineBody tasks={tasks} project={project} openTask={openTask} />}
      {tab === "gantt" && <GanttView state={state} project={project} openTask={openTask} />}
      {tab === "table" && <TableView state={state} project={project} openTask={openTask} />}
      {tab === "dashboard" && <DashboardBody state={state} tasks={tasks} />}
      {tab === "notes" && <NotesBody state={state} project={project} update={update} />}
      {tab === "workload" && <WorkloadView state={state} />}
      {tab === "proofing" && <ProofingView />}
    </div>
  )
}

function ListBody({ state, sections, tasks, groupKey, openTask, toggleComplete, composer, setComposer, addTask, taskId, showProject, showAssignee, showDue }) {
  return (
    <div className="list">
      <div className="cols">
        <div>Name</div>
        <div>{showDue || true ? "Due date" : ""}</div>
        <div>{showAssignee || showProject ? "Collaborators" : ""}</div>
        <div>{showProject ? "Projects" : "Priority"}</div>
      </div>
      {sections.map((s) => {
        const rows = tasks.filter((t) => t[groupKey] === s.id)
        return (
          <div key={s.id}>
            <div className="section-h">▾ {s.name}</div>
            {rows.map((t) => (
              <div key={t.id} role="button" tabIndex={0} className={"row" + (taskId === t.id ? " selected" : "") + (t.completed ? " completed" : "")} onClick={() => openTask(t.id)}>
                <div className="row-main">
                  {t.unread && <span className="unread" />}
                  <button className={"check" + (t.completed ? " done" : "")} onClick={(e) => { e.stopPropagation(); toggleComplete(t.id) }}>
                    {t.completed ? "✓" : ""}
                  </button>
                  <span className={"name" + (t.completed ? " strike" : "")}>{t.name}</span>
                </div>
                <div className={"due " + dueClass(t.dueOn)}>{formatDue(t.dueOn)}</div>
                <div><Avatar user={userById(state, t.assigneeId)} /></div>
                <div>{showProject && t.projectId ? <ProjectChip state={state} id={t.projectId} /> : (t.fields?.["f-priority"] || "")}</div>
              </div>
            ))}
            {composer?.sectionId === s.id ? (
              <form className="composer" onSubmit={(e) => { e.preventDefault(); const name = e.target.name.value.trim(); if (name) addTask(s, name); setComposer(null) }}>
                <input name="name" autoFocus placeholder="Write a task name" />
              </form>
            ) : (
              <button className="add-inline" onClick={() => setComposer({ sectionId: s.id })}>Add task</button>
            )}
          </div>
        )
      })}
    </div>
  )
}

function BoardBody({ state, sections, tasks, groupKey, openTask, toggleComplete, taskId }) {
  return (
    <div className="board">
      {sections.map((s) => {
        const cards = tasks.filter((t) => t[groupKey] === s.id)
        return (
          <div className="col" key={s.id}>
            <h4>{s.name} <span>{cards.length}</span></h4>
            {cards.map((t) => (
              <div key={t.id} role="button" tabIndex={0} className={"card" + (taskId === t.id ? " selected" : "")} onClick={() => openTask(t.id)}>
                <div className="card-top">
                  <button className={"check" + (t.completed ? " done" : "")} onClick={(e) => { e.stopPropagation(); toggleComplete(t.id) }} />
                  <div className={"card-name" + (t.completed ? " strike" : "")}>{t.name}</div>
                </div>
                <div className="card-foot">
                  <Avatar user={userById(state, t.assigneeId)} />
                  <span className={"due " + dueClass(t.dueOn)}>{formatDue(t.dueOn)}</span>
                </div>
              </div>
            ))}
            <button className="add-inline">+ Add task</button>
          </div>
        )
      })}
    </div>
  )
}

function CalendarBody({ tasks, openTask }) {
  const { year, month, daysInMonth, startWeekday, todayDay } = calendarMonth()
  const days = []
  for (let i = 0; i < startWeekday; i++) days.push(null)
  for (let d = 1; d <= daysInMonth; d++) days.push(d)
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  return (
    <div className="calendar">
      <div className="cal-grid">
        {names.map((n) => <div key={n} className="cal-cell head">{n}</div>)}
        {days.map((d, i) => {
          const iso = d ? `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null
          const items = iso ? tasks.filter((t) => t.dueOn === iso) : []
          return (
            <div key={i} className={"cal-cell" + (d === todayDay ? " today" : "")}>
              {d}
              {items.map((t) => <div key={t.id} className="cal-task" onClick={() => openTask(t.id)}>{t.name}</div>)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TimelineBody({ tasks, project, openTask }) {
  const dated = tasks.filter((t) => t.dueOn)
  return (
    <div className="timeline">
      {dated.map((t) => {
        const day = Number(t.dueOn.slice(-2))
        const left = Math.min(90, day * 3)
        return (
          <div className="tl-row" key={t.id} onClick={() => openTask(t.id)}>
            <div>{t.name}</div>
            <div className="tl-track">
              <div className="tl-bar" style={{ width: 80, marginLeft: left + "%", background: project.color }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function DashboardBody({ state, tasks }) {
  const complete = tasks.filter((t) => t.completed).length
  const overdue = tasks.filter((t) => !t.completed && t.dueOn && t.dueOn < "2026-12-31").length
  const open = tasks.filter((t) => !t.completed).length
  return (
    <div className="dash-grid">
      <div className="stat"><div className="n">{tasks.length}</div><div className="l">Total tasks</div></div>
      <div className="stat"><div className="n">{open}</div><div className="l">Incomplete</div><div className="bar"><i style={{ width: (open / Math.max(tasks.length, 1)) * 100 + "%" }} /></div></div>
      <div className="stat"><div className="n">{complete}</div><div className="l">Completed</div></div>
      <div className="stat"><div className="n">{overdue}</div><div className="l">Overdue</div></div>
      <div className="stat">
        <div className="l">By assignee</div>
        {state.users.map((u) => {
          const n = tasks.filter((t) => t.assigneeId === u.id).length
          return n ? <div key={u.id} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}><Avatar user={u} /> {u.name} · {n}</div> : null
        })}
      </div>
    </div>
  )
}

function NotesBody({ state, project, update }) {
  const page = state.pages.find((p) => p.projectId === project.id) || { title: "Notes", body: "" }
  return (
    <div className="notes">
      <h2>{page.title}</h2>
      <textarea defaultValue={page.body} onBlur={(e) => {
        const exists = state.pages.find((p) => p.projectId === project.id)
        update({
          ...state,
          pages: exists
            ? state.pages.map((p) => p.projectId === project.id ? { ...p, body: e.target.value } : p)
            : [...state.pages, { id: uid("pg"), projectId: project.id, title: "Notes", body: e.target.value }],
        })
      }} />
    </div>
  )
}

function Portfolios({ state, go }) {
  return (
    <div className="page">
      <h1 className="h1">Portfolios</h1>
      {state.portfolios.map((pf) => (
        <div key={pf.id} className="widget" style={{ marginBottom: 16 }}>
          <div className="widget-head"><Icon.ProjectGlyph icon="folder" color={pf.color} /><h3>{pf.name}</h3></div>
          {pf.projectIds.map((id) => {
            const p = projectById(state, id)
            const tasks = topTasks(state).filter((t) => t.projectId === id)
            const done = tasks.filter((t) => t.completed).length
            const pct = Math.round((done / Math.max(tasks.length, 1)) * 100)
            return (
              <div key={id} className="task-mini" onClick={() => go("project", { id, tab: "list" })}>
                <Icon.ProjectGlyph icon={p.icon} color={p.color} />
                <span className="title">{p.name}</span>
                <span className={"status-dot " + p.status} />
                <span style={{ color: "var(--muted)" }}>{pct}%</span>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function Goals({ state }) {
  return (
    <div className="page">
      <h1 className="h1">Goals</h1>
      {state.goals.map((g) => (
        <div key={g.id} className="widget" style={{ marginBottom: 12 }}>
          <div className="widget-head">
            <h3>{g.name}</h3>
            <span className={"status-dot " + g.status} />
            <Avatar user={userById(state, g.ownerId)} />
          </div>
          <div className={"progress " + g.status}><i style={{ width: g.progress + "%" }} /></div>
          <div style={{ color: "var(--muted)", marginTop: 8 }}>{g.progress}% · due {formatDue(g.dueOn)}</div>
        </div>
      ))}
    </div>
  )
}

function PeopleView({ state }) {
  return (
    <div className="page">
      <h1 className="h1">People</h1>
      {state.users.map((u) => (
        <div key={u.id} className="task-mini">
          <Avatar user={u} size="lg" />
          <div><div>{u.name}</div><div style={{ color: "var(--muted)" }}>{u.email}</div></div>
        </div>
      ))}
    </div>
  )
}

function Stub({ title, body }) {
  return <div className="page"><h1 className="h1">{title}</h1><p style={{ color: "var(--muted)", maxWidth: 520 }}>{body}</p></div>
}

function TaskPane({ state, task, me, update, close, toggleComplete, go }) {
  const project = projectById(state, task.projectId)
  const assignee = userById(state, task.assigneeId)
  const subs = subtasksOf(state, task.id)
  const comments = commentsOf(state, task.id)
  function setField(key, value) { update(patchTask(state, task.id, { [key]: value })) }
  function setCustom(fid, value) { update(patchTask(state, task.id, { fields: { ...task.fields, [fid]: value } })) }
  function addSub(name) {
    if (!name.trim()) return
    const st = { id: uid("st"), name, parentId: task.id, projectId: task.projectId, sectionId: task.sectionId, assigneeId: null, dueOn: null, completed: false, fields: {}, unread: false, description: "", followers: [], likedBy: [], blockedBy: [], mySection: "recent", createdAt: new Date().toISOString() }
    update({ ...state, tasks: [...state.tasks, st] })
  }
  function addComment(text) {
    if (!text.trim()) return
    update({ ...state, comments: [...state.comments, { id: uid("c"), taskId: task.id, userId: me.id, text, createdAt: new Date().toISOString() }] })
  }
  function like() {
    const liked = task.likedBy.includes(me.id)
    update(patchTask(state, task.id, { likedBy: liked ? task.likedBy.filter((x) => x !== me.id) : [...task.likedBy, me.id] }))
  }
  return (
    <aside className="pane">
      <div className="pane-top">
        <button className={"complete-btn" + (task.completed ? " done" : "")} onClick={() => toggleComplete(task.id)}>
          <span className={"check" + (task.completed ? " done" : "")} /> {task.completed ? "Completed" : "Mark complete"}
        </button>
        <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          <button className="icon-btn" onClick={like}><Icon.Thumb /></button>
          <button className="icon-btn" onClick={() => navigator.clipboard.writeText(window.location.href)}><Icon.Link /></button>
          <button className="icon-btn" onClick={close}><Icon.Close /></button>
        </div>
      </div>
      <div className="pane-scroll">
        <input className="task-title" value={task.name} onChange={(e) => setField("name", e.target.value)} />
        <div className="field">
          <label>Assignee</label>
          <select className="field-btn" value={task.assigneeId || ""} onChange={(e) => setField("assigneeId", e.target.value || null)}>
            <option value="">No assignee</option>
            {state.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label>Due date</label>
          <input type="date" className="field-btn" value={task.dueOn || ""} onChange={(e) => setField("dueOn", e.target.value || null)} />
        </div>
        <div className="field">
          <label>Projects</label>
          {project ? (
            <button className="field-btn" onClick={() => go("project", { id: project.id, tab: "list" })}>
              <Icon.ProjectGlyph icon={project.icon} color={project.color} /> {project.name}
            </button>
          ) : <span className="field-btn">No project</span>}
        </div>
        {project && (
          <table className="fields-table">
            <tbody>
              {project.fields.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>
                    <select value={task.fields?.[f.id] || ""} onChange={(e) => setCustom(f.id, e.target.value)}>
                      <option value="">—</option>
                      {f.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="desc">Description</div>
        <textarea className="desc-box" placeholder="What is this task about?" value={task.description} onChange={(e) => setField("description", e.target.value)} />
        <div className="desc">Subtasks</div>
        {subs.map((s) => (
          <div className="sub-row" key={s.id}>
            <button className={"check" + (s.completed ? " done" : "")} onClick={() => toggleComplete(s.id)} />
            <input value={s.name} onChange={(e) => update(patchTask(state, s.id, { name: e.target.value }))} />
          </div>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); addSub(e.target.sub.value); e.target.reset() }}>
          <button type="button" className="add-inline" onClick={(e) => e.currentTarget.nextSibling?.focus?.()}>Add subtask</button>
          <input name="sub" placeholder="Add subtask" style={{ width: "100%", background: "transparent", border: 0, outline: "none", padding: "6px 0" }} />
        </form>
        <div className="desc">Comments</div>
        {comments.map((c) => {
          const u = userById(state, c.userId)
          return (
            <div className="comment" key={c.id}>
              <Avatar user={u} />
              <div className="body">
                <div className="meta">{u?.name} · {formatDateTime(c.createdAt)}</div>
                {c.text}
              </div>
            </div>
          )
        })}
        <form className="comment-box" onSubmit={(e) => { e.preventDefault(); addComment(e.target.body.value); e.target.reset() }}>
          <textarea name="body" placeholder="Add a comment or @mention a teammate" />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button className="btn-primary" type="submit">Comment</button>
          </div>
        </form>
      </div>
    </aside>
  )
}

function SearchModal({ state, close, openTask, go }) {
  const [q, setQ] = useState("")
  const ql = q.toLowerCase()
  const tasks = topTasks(state).filter((t) => t.name.toLowerCase().includes(ql)).slice(0, 8)
  const projects = state.projects.filter((p) => p.name.toLowerCase().includes(ql))
  return (
    <div className="overlay" onClick={close}>
      <div className="modal search-modal" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="Search tasks, projects, people" value={q} onChange={(e) => setQ(e.target.value)} />
        {projects.map((p) => (
          <button key={p.id} className="search-hit" onClick={() => { go("project", { id: p.id, tab: "list" }); close() }}>
            <Icon.ProjectGlyph icon={p.icon} color={p.color} /> {p.name}
          </button>
        ))}
        {tasks.map((t) => (
          <button key={t.id} className="search-hit" onClick={() => { openTask(t.id); close() }}>{t.name}</button>
        ))}
      </div>
    </div>
  )
}

function Modal({ modal, close, state, update, addTask, go, me }) {
  const [name, setName] = useState("")
  const [inviteMsg, setInviteMsg] = useState("")
  async function submit(e) {
    e.preventDefault()
    if (modal.type === "invite") {
      try {
        const result = await api("/invite", { method: "POST", body: { email: name } })
        if (result.workspace) update(result.workspace)
        setInviteMsg(result.channel === "log" ? "Invite saved. Configure Gmail or SMTP to send email." : "Invite sent.")
      } catch (err) {
        setInviteMsg(err.message)
      }
      return
    }
    if (modal.type === "task") {
      addTask({ name, assigneeId: me.id, mySection: "recent", projectId: state.projects[0]?.id, sectionId: state.projects[0]?.sections[0]?.id })
      go("my", { tab: "list" })
    }
    if (modal.type === "project") {
      const id = uid("p")
      const project = { id, name, color: "#fdae70", icon: "gear", status: "no_status", team: "Work", starred: true, description: "", members: [me.id], sections: [{ id: uid("s"), name: "Untitled section" }], fields: [{ id: "f-priority", name: "Priority", type: "enum", options: ["Low", "Medium", "High"] }] }
      update({ ...state, projects: [project, ...state.projects] })
      go("project", { id, tab: "list" })
    }
    if (modal.type === "portfolio") {
      update({ ...state, portfolios: [...state.portfolios, { id: uid("pf"), name, color: "#4573d2", icon: "folder", projectIds: [] }] })
      go("portfolios")
    }
    if (modal.type === "goal") {
      update({ ...state, goals: [...state.goals, { id: uid("g"), name, status: "on_track", progress: 0, ownerId: me.id, dueOn: "2027-03-31", projectIds: [] }] })
    }
    close()
  }
  if (modal.type === "dash") {
    return (
      <div className="overlay" onClick={close}>
        <div className="modal" onClick={(e) => e.stopPropagation()}>
          <h2>Work with Dash</h2>
          <p style={{ color: "var(--muted)" }}>Dash is Asana’s AI assistant. This clone keeps the control in the chrome; it does not call a model.</p>
          <div className="actions"><button className="btn-primary" onClick={close}>Close</button></div>
        </div>
      </div>
    )
  }
  const titles = { task: "Create task", project: "Create project", portfolio: "Create portfolio", goal: "Create goal", page: "Create page", message: "New message", team: "Create team", invite: "Invite teammates", table: "Create table" }
  const isInvite = modal.type === "invite"
  return (
    <div className="overlay" onClick={close}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{titles[modal.type] || "Create"}</h2>
        <input autoFocus placeholder={isInvite ? "Email address" : "Name"} type={isInvite ? "email" : "text"} value={name} onChange={(e) => setName(e.target.value)} required />
        {isInvite && <p style={{ color: "var(--muted)", fontSize: 13 }}>Sends through Gmail if the Google account granted send access, otherwise SMTP.</p>}
        {inviteMsg && <p className="error" style={{ color: "var(--on-track)" }}>{inviteMsg}</p>}
        <div className="actions">
          <button type="button" className="ghost" onClick={close}>Cancel</button>
          <button className="btn-primary">{isInvite ? "Send invite" : "Create"}</button>
        </div>
      </form>
    </div>
  )
}
