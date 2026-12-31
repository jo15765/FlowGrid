import { useEffect, useState } from "react"
import { api } from "./api.js"
import { formatDateTime } from "./timezone.js"
import { formatDue } from "./store.js"

function Panel({ title, children, actions }) {
  return (
    <div className="page admin-page">
      <div className="admin-head">
        <h1 className="h1">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  )
}

function Table({ columns, rows }) {
  return (
    <table className="admin-table">
      <thead>
        <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.key || i}>{row.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

function Toggle({ on, onClick, label }) {
  return (
    <button className={"toggle" + (on ? " on" : "")} onClick={onClick} aria-pressed={on}>
      <span /> {label}
    </button>
  )
}

function SecretField({ label, hint, value, onChange, placeholder }) {
  return (
    <label className="secret-field">
      {label}
      {hint ? <span className="secret-hint">Saved {hint}</span> : <span className="secret-hint">Not set</span>}
      <input
        type="password"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || (hint ? "New value to replace" : "Paste value")}
      />
    </label>
  )
}

function IdentitySettings() {
  const [idp, setIdp] = useState(null)
  const [azureClientId, setAzureClientId] = useState("")
  const [azureClientSecret, setAzureClientSecret] = useState("")
  const [azureTenantId, setAzureTenantId] = useState("")
  const [googleClientId, setGoogleClientId] = useState("")
  const [googleClientSecret, setGoogleClientSecret] = useState("")
  const [gmailSend, setGmailSend] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState("")
  const [busy, setBusy] = useState(false)

  async function load() {
    const data = await api("/admin/idp")
    setIdp(data)
    setGmailSend(!!data.google?.gmailSend)
  }

  useEffect(() => { load().catch((err) => setError(err.message)) }, [])

  async function save(extra) {
    setBusy(true)
    setError("")
    setSaved("")
    try {
      const data = await api("/admin/idp", {
        method: "PUT",
        body: {
          azureClientId,
          azureClientSecret,
          azureTenantId,
          googleClientId,
          googleClientSecret,
          googleGmailSend: gmailSend,
          ...extra,
        },
      })
      setIdp(data)
      setAzureClientId("")
      setAzureClientSecret("")
      setAzureTenantId("")
      setGoogleClientId("")
      setGoogleClientSecret("")
      setGmailSend(!!data.google?.gmailSend)
      setSaved("Saved to .env.local. Microsoft and Google sign-in update immediately.")
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (!idp) return <Panel title="Identity"><p className="login-lead">Loading identity settings…</p></Panel>

  return (
    <Panel title="Identity">
      <p className="login-lead">Connect Microsoft Entra ID and Google. Secrets are stored in <code>.env.local</code>. The UI only shows the last four characters. Leave a field blank to keep the saved value.</p>
      {error && <p className="error">{error}</p>}
      {saved && <p className="ok">{saved}</p>}
      <div className="admin-grid">
        <form className="widget" onSubmit={(e) => { e.preventDefault(); save() }}>
          <h3>Microsoft Entra ID {idp.azure.configured ? "· connected" : "· not connected"}</h3>
          <p className="login-lead">Redirect URI <code>{idp.redirects.azure}</code></p>
          <SecretField label="Application (client) ID" hint={idp.azure.clientIdHint} value={azureClientId} onChange={setAzureClientId} />
          <SecretField label="Client secret" hint={idp.azure.secretHint} value={azureClientSecret} onChange={setAzureClientSecret} />
          <SecretField label="Directory (tenant) ID" hint={idp.azure.tenantIdHint} value={azureTenantId} onChange={setAzureTenantId} placeholder="common, organizations, or tenant GUID" />
          <div className="actions">
            <button className="btn-primary" type="submit" disabled={busy}>Save Microsoft</button>
            {idp.azure.configured && (
              <button type="button" className="ghost" disabled={busy} onClick={() => save({ clearAzure: true })}>Disconnect</button>
            )}
          </div>
        </form>
        <form className="widget" onSubmit={(e) => { e.preventDefault(); save() }}>
          <h3>Google {idp.google.configured ? "· connected" : "· not connected"}</h3>
          <p className="login-lead">Redirect URI <code>{idp.redirects.google}</code></p>
          <SecretField label="Client ID" hint={idp.google.clientIdHint} value={googleClientId} onChange={setGoogleClientId} />
          <SecretField label="Client secret" hint={idp.google.secretHint} value={googleClientSecret} onChange={setGoogleClientSecret} />
          <Toggle on={gmailSend} onClick={() => setGmailSend((v) => !v)} label={gmailSend ? "Gmail send on" : "Gmail send off"} />
          <div className="actions">
            <button className="btn-primary" type="submit" disabled={busy}>Save Google</button>
            {idp.google.configured && (
              <button type="button" className="ghost" disabled={busy} onClick={() => save({ clearGoogle: true })}>Disconnect</button>
            )}
          </div>
        </form>
      </div>
    </Panel>
  )
}

const ROLE_OPTIONS = [
  ["super_admin", "Super admin"],
  ["admin", "Admin"],
  ["member", "Member"],
  ["guest", "Guest"],
  ["view_only", "View only"],
]

function MembersManager({ state, update, guestOnly }) {
  const meId = state.currentUserId
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [role, setRole] = useState(guestOnly ? "guest" : "member")
  const [error, setError] = useState("")
  const [saved, setSaved] = useState("")
  const [busy, setBusy] = useState(false)
  const people = (state.users || []).filter((u) => (guestOnly ? u.role === "guest" || u.license === "guest" : true))

  async function add(e) {
    e.preventDefault()
    setBusy(true)
    setError("")
    setSaved("")
    try {
      const result = await api("/admin/users", { method: "POST", body: { name, email, role } })
      update(result.workspace)
      setName("")
      setEmail("")
      setSaved(result.channel === "log" ? "User added. They can sign in with Microsoft, Google, or an invite email once mail is configured." : "User added and invited.")
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function patch(id, body) {
    setError("")
    try {
      const workspace = await api("/admin/users/" + encodeURIComponent(id), { method: "PATCH", body })
      update(workspace)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <Panel title={guestOnly ? "Guests" : "Members"}>
      <p className="login-lead">
        {guestOnly
          ? "Guests can be invited to specific projects. They do not have a full organization license."
          : "Add people, set permission level, and deactivate accounts without deleting their work."}
      </p>
      {error && <p className="error">{error}</p>}
      {saved && <p className="ok">{saved}</p>}
      <form className="member-add" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required />
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" required />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLE_OPTIONS.filter(([id]) => (guestOnly ? id === "guest" : true)).map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
        <button className="btn-primary" type="submit" disabled={busy}>Add person</button>
      </form>
      {people.length === 0 ? (
        <p className="empty">No people yet.</p>
      ) : (
        <Table
          columns={["Name", "Email", "Permission", "Status"]}
          rows={people.map((u) => ({
            key: u.id,
            cells: [
              u.name,
              u.email || "—",
              <select
                key={u.id + "-role"}
                value={u.role || "member"}
                disabled={u.id === meId && u.role === "super_admin"}
                onChange={(e) => patch(u.id, { role: e.target.value })}
              >
                {ROLE_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>,
              <Toggle
                key={u.id + "-paused"}
                on={!u.paused}
                onClick={() => { if (u.id !== meId) patch(u.id, { paused: !u.paused }) }}
                label={u.id === meId ? "Active (you)" : (u.paused ? "Inactive" : "Active")}
              />,
            ],
          }))}
        />
      )}
    </Panel>
  )
}

function EmailSettings() {
  const [mail, setMail] = useState(null)
  const [host, setHost] = useState("")
  const [port, setPort] = useState("587")
  const [user, setUser] = useState("")
  const [password, setPassword] = useState("")
  const [from, setFrom] = useState("")
  const [starttls, setStarttls] = useState(true)
  const [testTo, setTestTo] = useState("")
  const [error, setError] = useState("")
  const [saved, setSaved] = useState("")
  const [busy, setBusy] = useState(false)

  async function load() {
    const data = await api("/admin/mail")
    setMail(data)
    setHost(data.host || "")
    setPort(data.port || "587")
    setFrom(data.from || "")
    setStarttls(data.starttls !== false)
  }

  useEffect(() => { load().catch((err) => setError(err.message)) }, [])

  async function save(extra) {
    setBusy(true)
    setError("")
    setSaved("")
    try {
      const data = await api("/admin/mail", {
        method: "PUT",
        body: { host, port, user, password, from, starttls, ...extra },
      })
      setMail(data)
      setUser("")
      setPassword("")
      setHost(data.host || "")
      setPort(data.port || "587")
      setFrom(data.from || "")
      setStarttls(data.starttls !== false)
      setSaved("Saved to .env.local. Invites and notifications use these settings immediately.")
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  async function sendTest(e) {
    e.preventDefault()
    setBusy(true)
    setError("")
    setSaved("")
    try {
      const result = await api("/admin/mail/test", { method: "POST", body: { to: testTo } })
      setSaved(`Test sent via ${result.channel} to ${result.to}.`)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (!mail) return <Panel title="Email"><p className="login-lead">Loading email settings…</p></Panel>

  return (
    <Panel title="Email">
      <p className="login-lead">SMTP is how FlowGrid sends invites and comment notifications. Values are written to <code>.env.local</code>. The password (and username) only show the last four characters. Leave a secret blank to keep the saved value. You can also send through Gmail from Identity if Google sign-in has Gmail send on.</p>
      {error && <p className="error">{error}</p>}
      {saved && <p className="ok">{saved}</p>}
      <div className="admin-grid">
        <form className="widget" onSubmit={(e) => { e.preventDefault(); save() }}>
          <h3>SMTP {mail.configured ? "· connected" : "· not connected"}</h3>
          <label className="secret-field">Host<input value={host} onChange={(e) => setHost(e.target.value)} placeholder="smtp.office365.com" autoComplete="off" /></label>
          <label className="secret-field">Port<input value={port} onChange={(e) => setPort(e.target.value)} placeholder="587" autoComplete="off" /></label>
          <label className="secret-field">From address<input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="noreply@your-domain.com" autoComplete="off" /></label>
          <SecretField label="Username" hint={mail.userHint} value={user} onChange={setUser} />
          <SecretField label="Password" hint={mail.passwordHint} value={password} onChange={setPassword} />
          <Toggle on={starttls} onClick={() => setStarttls((v) => !v)} label={starttls ? "STARTTLS on" : "STARTTLS off"} />
          <div className="actions">
            <button className="btn-primary" type="submit" disabled={busy}>Save SMTP</button>
            {mail.configured && (
              <button type="button" className="ghost" disabled={busy} onClick={() => save({ clear: true })}>Disconnect</button>
            )}
          </div>
        </form>
        <form className="widget" onSubmit={sendTest}>
          <h3>Send a test</h3>
          <p className="login-lead">Sends a short message so you can confirm delivery before inviting people.</p>
          <label className="secret-field">Send to<input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@company.com" required /></label>
          <div className="actions">
            <button className="btn-primary" type="submit" disabled={busy}>Send test email</button>
          </div>
        </form>
      </div>
    </Panel>
  )
}

export const ADMIN_NAV = [
  ["identity", "Identity"],
  ["email", "Email"],
  ["members", "Members"],
  ["guests", "Guests"],
  ["teams", "Teams"],
  ["apps", "Apps"],
  ["security", "Security"],
  ["permissions", "Permissions"],
  ["branding", "Branding"],
  ["ai", "AI usage"],
  ["audit", "Audit log"],
  ["service", "Service accounts"],
  ["sandboxes", "Sandboxes"],
  ["compliance", "Compliance"],
]

export function AdminConsole({ state, update, tab, setTab }) {
  const org = state.org || {}
  const setOrg = (patch) => update({ ...state, org: { ...org, ...patch } })
  const t = tab || "members"

  return (
    <div className="admin">
      <aside className="admin-nav">
        <div className="nav-label">Admin console</div>
        {ADMIN_NAV.map(([id, label]) => (
          <button key={id} className={"nav-item" + (t === id ? " active" : "")} onClick={() => setTab(id)}>{label}</button>
        ))}
      </aside>
      <div className="admin-body">
        {t === "identity" && <IdentitySettings />}
        {t === "email" && <EmailSettings />}
        {t === "members" && <MembersManager state={state} update={update} />}
        {t === "guests" && <MembersManager state={state} update={update} guestOnly />}
        {t === "teams" && (
          <Panel title="Teams">
            <Table
              columns={["Team", "Privacy", "Admins", "Members"]}
              rows={(state.teams || []).map((tm) => ({
                key: tm.id,
                cells: [tm.name, tm.privacy, tm.adminIds.length, tm.memberIds.length],
              }))}
            />
          </Panel>
        )}
        {t === "apps" && (
          <Panel title="App management">
            <Table
              columns={["App", "Publisher", "Status"]}
              rows={(state.apps || []).map((a) => ({
                key: a.id,
                cells: [
                  a.name,
                  a.publisher,
                  <select key={a.id} value={a.status} onChange={(e) => update({ ...state, apps: state.apps.map((x) => x.id === a.id ? { ...x, status: e.target.value } : x) })}>
                    <option value="allowed">Allowed</option>
                    <option value="review">Needs review</option>
                    <option value="blocked">Blocked</option>
                  </select>,
                ],
              }))}
            />
          </Panel>
        )}
        {t === "security" && (
          <Panel title="Security">
            <div className="admin-grid">
              <div className="widget">
                <h3>SAML SSO</h3>
                <Toggle on={org.saml?.enabled} onClick={() => setOrg({ saml: { ...org.saml, enabled: !org.saml?.enabled } })} label={org.saml?.enabled ? "Enabled" : "Disabled"} />
                <p className="login-lead">Entity ID {org.saml?.entityId}</p>
              </div>
              <div className="widget">
                <h3>SCIM provisioning</h3>
                <Toggle on={org.scim?.enabled} onClick={() => setOrg({ scim: { ...org.scim, enabled: !org.scim?.enabled } })} label={org.scim?.enabled ? "Enabled" : "Disabled"} />
                <p className="login-lead">Endpoint {org.scim?.endpoint}</p>
              </div>
              <div className="widget">
                <h3>Multi-factor authentication</h3>
                <Toggle on={org.mfa?.required} onClick={() => setOrg({ mfa: { required: !org.mfa?.required } })} label={org.mfa?.required ? "Required" : "Optional"} />
              </div>
              <div className="widget">
                <h3>IP allowlisting</h3>
                <p className="login-lead">{(org.ipAllowlist || []).join(", ") || "None"}</p>
              </div>
              <div className="widget">
                <h3>Read-only link management</h3>
                <Toggle on={org.readOnlyLinks} onClick={() => setOrg({ readOnlyLinks: !org.readOnlyLinks })} label={org.readOnlyLinks ? "Managed" : "Open"} />
              </div>
              <div className="widget">
                <h3>Identity provider (IdP)</h3>
                <p className="login-lead">The IdP is Microsoft Entra ID, Google Workspace, or a SAML directory. It proves who someone is; FlowGrid only issues a session after that proof.</p>
                <p className="login-lead">Microsoft redirect: <code>/api/auth/azure/callback</code></p>
                <p className="login-lead">Google redirect: <code>/api/auth/google/callback</code></p>
                <p className="login-lead">SAML ACS: <code>/api/auth/saml/acs</code> · Entity ID {org.saml?.entityId}</p>
                <p className="login-lead">SCIM: {org.scim?.endpoint}</p>
              </div>
            </div>
          </Panel>
        )}
        {t === "permissions" && (
          <Panel title="Permissions">
            <div className="admin-grid">
              {[
                ["Guest invite permissions", org.guestInvite],
                ["Automatic guest removal", `${org.autoRemoveGuestsDays} days`],
                ["Trusted domains", (org.trustedDomains || []).join(", ")],
                ["Mobile app controls", org.mobileApp ? "Allowed" : "Blocked"],
                ["Video recording", org.videoRecording ? "Allowed" : "Blocked"],
                ["Form access", org.formAccess],
                ["File attachments", org.attachmentsDisabled ? "Disabled" : "Enabled"],
                ["Custom RBAC", org.customRoles ? "On" : "Off"],
              ].map(([k, v]) => (
                <div className="widget" key={k}><h3>{k}</h3><p className="login-lead">{v}</p></div>
              ))}
            </div>
          </Panel>
        )}
        {t === "branding" && (
          <Panel title="Custom branding">
            <div className="widget">
              <label>Organization name</label>
              <input value={org.branding?.name || ""} onChange={(e) => setOrg({ branding: { ...org.branding, name: e.target.value } })} />
              <label>Accent color</label>
              <input value={org.branding?.color || ""} onChange={(e) => setOrg({ branding: { ...org.branding, color: e.target.value } })} />
              <p className="login-lead">Custom onboarding is {org.onboarding?.custom ? "enabled" : "off"}.</p>
              {(org.announcements || []).map((a) => (
                <div key={a.id}><h3>{a.title}</h3><p className="login-lead">{a.body}</p></div>
              ))}
            </div>
          </Panel>
        )}
        {t === "ai" && (
          <Panel title="AI usage">
            <div className="admin-grid">
              <div className="stat"><div className="n">{org.ai?.requestsUsed}/{org.ai?.requestsCap}</div><div className="l">AI Teammate & Dash requests this month</div></div>
              <div className="stat"><div className="n">{Math.round((org.ai?.studioUsed || 0) / 1000)}k</div><div className="l">AI Studio credits used of {(org.ai?.studioCredits || 0) / 1000}k</div></div>
            </div>
            <p className="login-lead">Alerts fire at 65%, 85%, and 100% of allotment. Super admins can cap on-demand spend.</p>
          </Panel>
        )}
        {t === "audit" && (
          <Panel title="Audit log">
            <p className="login-lead">Immutable 90-day log for SIEM, eDiscovery, and investigations. Service accounts can pull this via the Audit Log API.</p>
            <Table
              columns={["Time", "Actor", "Event", "Detail"]}
              rows={(state.auditLog || []).map((a) => ({
                key: a.id,
                cells: [formatDateTime(a.at), a.actor, a.event, a.detail],
              }))}
            />
          </Panel>
        )}
        {t === "service" && (
          <Panel title="Service accounts">
            <Table
              columns={["Name", "Token", "Scopes"]}
              rows={(state.serviceAccounts || []).map((s) => ({
                key: s.id,
                cells: [s.name, s.tokenHint, (s.scopes || []).join(", ")],
              }))}
            />
          </Panel>
        )}
        {t === "sandboxes" && (
          <Panel title="Sandboxes">
            <p className="login-lead">Isolated environments for UAT without touching production work.</p>
            <Table
              columns={["Name", "Region", "Created"]}
              rows={(state.sandboxes || []).map((s) => ({ key: s.id, cells: [s.name, s.region, s.createdOn] }))}
            />
          </Panel>
        )}
        {t === "compliance" && (
          <Panel title="Compliance">
            <div className="admin-grid">
              <div className="widget"><h3>HIPAA</h3><Toggle on={org.hipaa} onClick={() => setOrg({ hipaa: !org.hipaa })} label={org.hipaa ? "Opted in" : "Off"} /></div>
              <div className="widget"><h3>Enterprise Key Management</h3><Toggle on={org.ekm?.enabled} onClick={() => setOrg({ ekm: { ...org.ekm, enabled: !org.ekm?.enabled } })} label={org.ekm?.enabled ? "Enabled" : "Eligible"} /></div>
              <div className="widget"><h3>Data residency</h3><p className="login-lead">{org.dataResidency}</p></div>
              <div className="widget"><h3>SIEM / DLP / eDiscovery / Archiving</h3><p className="login-lead">Splunk, Netskope, Exterro, Theta Lake connectors ready. Organization export available to super admins.</p></div>
              <div className="widget"><h3>Managed workspaces (CASB)</h3><p className="login-lead">Access limited to approved FlowGrid environments on {org.domain}.</p></div>
              <div className="widget">
                <h3>Organization export</h3>
                <p className="login-lead">Download workspace JSON for eDiscovery and backups. FlowGrid is free — no seats, invoices, or plan upgrades.</p>
                <a className="btn-primary" href="/api/org/export">Download export</a>
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  )
}

export function FormsView({ state }) {
  return (
    <Panel title="Forms">
      <p className="login-lead">Branching logic, domain-restricted access, and conversion into tasks.</p>
      <Table
        columns={["Form", "Project", "Branching", "Submissions", "Access"]}
        rows={(state.forms || []).map((f) => ({
          key: f.id,
          cells: [f.name, state.projects.find((p) => p.id === f.projectId)?.name, f.branching ? "Yes" : "No", f.submissions, f.domainAccess],
        }))}
      />
    </Panel>
  )
}

export function RulesView({ state, update }) {
  return (
    <Panel title="Rules & workflow builder">
      <p className="login-lead">Unlimited rules, workflow bundles, and script actions (Enterprise).</p>
      <Table
        columns={["Rule", "Project", "Trigger", "Action", "On"]}
        rows={(state.rules || []).map((r) => ({
          key: r.id,
          cells: [
            r.name,
            state.projects.find((p) => p.id === r.projectId)?.name,
            r.trigger,
            r.action,
            <Toggle key={r.id} on={r.enabled} onClick={() => update({ ...state, rules: state.rules.map((x) => x.id === r.id ? { ...x, enabled: !x.enabled } : x) })} label={r.enabled ? "On" : "Off"} />,
          ],
        }))}
      />
      <h3>Workflow bundles</h3>
      <Table columns={["Bundle", "Includes"]} rows={(state.bundles || []).map((b) => ({ key: b.id, cells: [b.name, b.includes.join(", ")] }))} />
    </Panel>
  )
}

export function WorkloadView({ state }) {
  const people = state.users.filter((u) => u.license === "full")
  return (
    <Panel title="Workload & capacity">
      <p className="login-lead">Universal resource management, capacity planning, and placeholder profiles.</p>
      <div className="workload">
        {people.map((u) => {
          const hours = (state.timesheets || []).filter((t) => t.userId === u.id).reduce((n, t) => n + t.hours, 0)
          const tasks = state.tasks.filter((t) => t.assigneeId === u.id && !t.completed && !t.parentId).length
          const cap = 40
          return (
            <div className="wl-row" key={u.id}>
              <span className="avatar" style={{ background: u.color }}>{u.initials}</span>
              <span className="wl-name">{u.name}</span>
              <div className="wl-bar"><i style={{ width: Math.min(100, (hours / cap) * 100) + "%", background: hours > cap ? "var(--off-track)" : "var(--blue)" }} /></div>
              <span>{hours}h · {tasks} open</span>
            </div>
          )
        })}
        {state.users.filter((u) => u.role === "placeholder").map((u) => (
          <div className="wl-row" key={u.id}>
            <span className="avatar empty">{u.initials}</span>
            <span className="wl-name">{u.name} · placeholder</span>
            <div className="wl-bar"><i style={{ width: "20%", background: "var(--faint)" }} /></div>
            <span>Unfilled</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}

export function ReportingView({ state }) {
  const open = state.tasks.filter((t) => !t.completed && !t.parentId).length
  const done = state.tasks.filter((t) => t.completed && !t.parentId).length
  return (
    <Panel title="Universal reporting">
      <div className="dash-grid">
        <div className="stat"><div className="n">{open}</div><div className="l">Open tasks</div></div>
        <div className="stat"><div className="n">{done}</div><div className="l">Completed</div></div>
        <div className="stat"><div className="n">{state.portfolios.length}</div><div className="l">Portfolios</div></div>
        <div className="stat"><div className="n">{state.goals.length}</div><div className="l">Goals</div></div>
      </div>
      <p className="login-lead">CSV, PDF, PowerPoint (portfolios/dashboards), Salesforce, Tableau, and Power BI connectors.</p>
    </Panel>
  )
}

export function TemplatesView({ state }) {
  return (
    <Panel title="Templates">
      <Table columns={["Template", "Type"]} rows={(state.templates || []).map((t) => ({ key: t.id, cells: [t.name, t.type] }))} />
    </Panel>
  )
}

export function TimesheetsView({ state }) {
  return (
    <Panel title="Timesheets & budgets">
      <Table
        columns={["Person", "Project", "Hours", "Day", "Billable"]}
        rows={(state.timesheets || []).map((t) => ({
          key: t.id,
          cells: [
            state.users.find((u) => u.id === t.userId)?.name,
            state.projects.find((p) => p.id === t.projectId)?.name,
            t.hours,
            formatDue(t.day) || t.day,
            t.billable ? "Yes" : "No",
          ],
        }))}
      />
    </Panel>
  )
}

export function AgentsView({ state }) {
  const org = state.org || {}
  return (
    <Panel title="Agents">
      <p className="login-lead">AI Teammates, Dash, and AI Studio with organization governance. {org.ai?.requestsUsed} of {org.ai?.requestsCap} requests used this month.</p>
      <div className="admin-grid">
        {["Prioritize my day", "Status update writer", "Risk scanner", "Meeting notes", "Rule builder"].map((n) => (
          <div className="widget" key={n}><h3>{n}</h3><p className="login-lead">Ready-to-go AI Teammate. Uses the shared Dash request pool.</p></div>
        ))}
      </div>
    </Panel>
  )
}

export function KnowledgeView({ state }) {
  return (
    <Panel title="Knowledge">
      <Table
        columns={["Page", "Project"]}
        rows={(state.pages || []).map((p) => ({
          key: p.id,
          cells: [p.title, state.projects.find((x) => x.id === p.projectId)?.name],
        }))}
      />
    </Panel>
  )
}

export function StrategyView({ state }) {
  return (
    <Panel title="Goals & strategy map">
      <p className="login-lead">Company, team, and individual goals with automatic progress, weighting, templates, and OKR types.</p>
      {(state.goals || []).map((g) => (
        <div className="widget" key={g.id} style={{ marginBottom: 12 }}>
          <div className="widget-head"><h3>{g.name}</h3><span className={"status-dot " + g.status} /></div>
          <div className={"progress " + g.status}><i style={{ width: g.progress + "%" }} /></div>
          <div style={{ color: "var(--muted)", marginTop: 8 }}>{g.progress}% · {g.status.replace("_", " ")}</div>
        </div>
      ))}
    </Panel>
  )
}

export function PeopleEnterprise({ state }) {
  return (
    <Panel title="People">
      <Table
        columns={["Name", "Email", "License", "Role"]}
        rows={state.users.map((u) => ({
          key: u.id,
          cells: [u.name, u.email || "—", u.license || "full", u.role || "member"],
        }))}
      />
    </Panel>
  )
}

export function TableView({ state, project, openTask }) {
  const tasks = state.tasks.filter((t) => !t.parentId && (!project || t.projectId === project.id))
  return (
    <div className="list">
      <table className="admin-table">
        <thead>
          <tr><th>Task</th><th>Assignee</th><th>Due</th><th>Priority</th><th>Progress</th></tr>
        </thead>
        <tbody>
          {tasks.map((t) => (
            <tr key={t.id} onClick={() => openTask(t.id)} style={{ cursor: "pointer" }}>
              <td>{t.name}</td>
              <td>{state.users.find((u) => u.id === t.assigneeId)?.name || "—"}</td>
              <td>{t.dueOn || "—"}</td>
              <td>{t.fields?.["f-priority"] || "—"}</td>
              <td>{t.fields?.["f-progress"] || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function GanttView({ state, project, openTask }) {
  const tasks = state.tasks.filter((t) => t.dueOn && !t.parentId && (!project || t.projectId === project.id))
  return (
    <div className="timeline">
      <p className="login-lead" style={{ padding: "0 20px" }}>Gantt with start dates, dependencies, and critical path.</p>
      {tasks.map((t) => {
        const left = Math.min(85, Number(t.dueOn.slice(-2)) * 2.5)
        return (
          <div className="tl-row" key={t.id} onClick={() => openTask(t.id)}>
            <div>{t.name}{t.blockedBy?.length ? " · blocked" : ""}</div>
            <div className="tl-track"><div className="tl-bar" style={{ width: 70, marginLeft: left + "%", background: project?.color || "#4075cf" }} /></div>
          </div>
        )
      })}
    </div>
  )
}

export function ProofingView() {
  return (
    <Panel title="Proofing & approvals">
      <p className="login-lead">Review assets, leave pin comments, and request approvals that block launch until signed off.</p>
      <div className="widget">
        <h3>Homepage hero v3</h3>
        <p className="login-lead">Waiting on Maya Chen</p>
        <button className="btn-primary" type="button">Approve</button>
      </div>
    </Panel>
  )
}

export function ClientsView({ state, go }) {
  return (
    <Panel title="Clients">
      <p className="login-lead">Client management: work for external accounts with guest access and trusted domains.</p>
      <Table
        columns={["Client", "Contact", "Projects"]}
        rows={(state.clients || []).map((c) => ({
          key: c.id,
          cells: [
            c.name,
            state.users.find((u) => u.id === c.contactId)?.name || "—",
            (c.projectIds || []).map((id) => (
              <button key={id} className="ghost" onClick={() => go("project", { id, tab: "list" })}>
                {state.projects.find((p) => p.id === id)?.name}
              </button>
            )),
          ],
        }))}
      />
    </Panel>
  )
}
