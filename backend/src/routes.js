import crypto from "node:crypto"
import { Router } from "express"
import { createSeed, migrateState, DATA_VERSION } from "../../shared/seed.js"
import { sendMail } from "./mail.js"
import {
  azureAuthUrl, googleAuthUrl, exchangeAzure, exchangeGoogle, pkce,
  providers, publicUrl, requireUser, setSessionCookie, clearSessionCookie,
  createSession, userIdFor, initials, colorFor, verifyPassword, hashPassword,
} from "./auth.js"
import { applyIdpEnv, saveIdpToDb, idpPublicView, mailPublicView } from "./idp.js"

const WORKSPACE_ID = "ws_flowgrid"

const ROLES = ["super_admin", "admin", "member", "guest", "view_only"]

function licenseFor(role) {
  if (role === "guest") return "guest"
  if (role === "view_only") return "view_only"
  return "full"
}

function sanitizeState(data, user, role = "member") {
  const next = { ...data }
  if (!Array.isArray(next.users)) next.users = []
  const existing = next.users.find((u) => u.id === user.id || u.email === user.email)
  if (!existing) {
    next.users = [{
      id: user.id,
      name: user.name,
      email: user.email,
      initials: user.initials,
      color: user.color,
      role,
      license: licenseFor(role),
      paused: false,
    }, ...next.users]
  } else {
    existing.id = user.id
    existing.name = user.name
    existing.email = user.email
    existing.initials = user.initials
    existing.color = user.color
    existing.role = role || existing.role || "member"
    existing.license = existing.license || licenseFor(existing.role)
    if (existing.paused == null) existing.paused = false
  }
  next.currentUserId = user.id
  next.workspace = next.workspace || "FlowGrid"
  next.dataVersion = DATA_VERSION
  return next
}

async function memberRole(pool, userId) {
  const { rows } = await pool.query(
    "select role from workspace_members where workspace_id = $1 and user_id = $2",
    [WORKSPACE_ID, userId],
  )
  return rows[0]?.role || "member"
}

async function userCount(pool) {
  const { rows } = await pool.query("select count(*)::int as n from users")
  return rows[0].n
}

function requireAdmin(pool) {
  return async (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: "Sign in required." })
    const role = await memberRole(pool, req.user.id)
    if (role !== "super_admin" && role !== "admin") {
      return res.status(403).json({ message: "Admin access required." })
    }
    req.memberRole = role
    next()
  }
}

async function loadWorkspace(pool, user) {
  const { rows } = await pool.query("select data from workspaces where id = $1", [WORKSPACE_ID])
  const data = migrateState(rows[0]?.data || createSeed())
  const role = await memberRole(pool, user.id)
  return sanitizeState(data, user, role)
}

async function saveWorkspace(pool, data) {
  await pool.query(
    `update workspaces set data = $1::jsonb, name = $2, updated_at = now() where id = $3`,
    [JSON.stringify(data), data.workspace || "FlowGrid", WORKSPACE_ID],
  )
}

async function upsertUser(pool, profile) {
  const id = userIdFor(profile.email)
  const init = initials(profile.name, profile.email)
  const color = colorFor(id)
  await pool.query(
    `insert into users (id, email, name, initials, color, provider, provider_id, access_token, refresh_token)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     on conflict (email) do update set
       name = excluded.name,
       provider = excluded.provider,
       provider_id = excluded.provider_id,
       access_token = excluded.access_token,
       refresh_token = coalesce(excluded.refresh_token, users.refresh_token)`,
    [id, profile.email, profile.name, init, color, profile.provider, profile.providerId, profile.accessToken, profile.refreshToken],
  )
  const { rows: countRows } = await pool.query("select count(*)::int as n from workspace_members")
  const role = countRows[0].n === 0 ? "super_admin" : "member"
  await pool.query(
    `insert into workspace_members (workspace_id, user_id, role) values ($1,$2,$3)
     on conflict do nothing`,
    [WORKSPACE_ID, id, role],
  )
  const { rows } = await pool.query("select * from users where id = $1", [id])
  return rows[0]
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    initials: user.initials,
    color: user.color,
    provider: user.provider,
  }
}

export function createRouter(pool) {
  const r = Router()

  r.get("/health", (_req, res) => {
    res.json({ ok: true, service: "flowgrid" })
  })

  r.get("/auth/providers", (_req, res) => {
    res.json(providers())
  })

  r.get("/auth/me", (req, res) => {
    if (!req.user) return res.status(401).json({ message: "Sign in required." })
    res.json(publicUser(req.user))
  })

  r.get("/setup/status", async (_req, res) => {
    res.json({ needsSetup: (await userCount(pool)) === 0 })
  })

  r.post("/setup", async (req, res) => {
    if ((await userCount(pool)) > 0) return res.status(409).json({ message: "Admin already exists. Sign in instead." })
    const name = String(req.body?.name || "").trim()
    const email = String(req.body?.email || "").trim().toLowerCase()
    const password = String(req.body?.password || "")
    if (!name || !email || !email.includes("@")) return res.status(400).json({ message: "Name and a valid email are required." })
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters." })
    const id = userIdFor(email)
    const init = initials(name, email)
    const color = colorFor(id)
    await pool.query(
      `insert into users (id, email, name, initials, color, provider, password_hash)
       values ($1,$2,$3,$4,$5,'local',$6)`,
      [id, email, name, init, color, hashPassword(password)],
    )
    await pool.query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1,$2,'super_admin')
       on conflict (workspace_id, user_id) do update set role = 'super_admin'`,
      [WORKSPACE_ID, id],
    )
    const workspace = sanitizeState(migrateState((await pool.query("select data from workspaces where id = $1", [WORKSPACE_ID])).rows[0]?.data || createSeed()), {
      id, email, name, initials: init, color,
    }, "super_admin")
    await saveWorkspace(pool, workspace)
    const sid = await createSession(pool, id)
    setSessionCookie(res, req, sid)
    res.json({ ...publicUser({ id, email, name, initials: init, color, provider: "local" }), setup: true })
  })

  r.post("/auth/login", async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase()
    const password = String(req.body?.password || "")
    if (!email || !password) return res.status(400).json({ message: "Email and password required." })
    const { rows } = await pool.query("select * from users where lower(email) = $1 and password_hash is not null", [email])
    const user = rows[0]
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ message: "Invalid email or password." })
    }
    if (user.paused) return res.status(403).json({ message: "This account is inactive." })
    const sid = await createSession(pool, user.id)
    setSessionCookie(res, req, sid)
    res.json(publicUser(user))
  })

  r.get("/admin/idp", requireAdmin(pool), (_req, res) => {
    res.json(idpPublicView())
  })

  r.put("/admin/idp", requireAdmin(pool), async (req, res) => {
    const body = req.body || {}
    const current = {
      AZURE_AD_CLIENT_ID: process.env.AZURE_AD_CLIENT_ID || "",
      AZURE_AD_CLIENT_SECRET: process.env.AZURE_AD_CLIENT_SECRET || "",
      AZURE_AD_TENANT_ID: process.env.AZURE_AD_TENANT_ID || "common",
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
      GOOGLE_GMAIL_SEND: process.env.GOOGLE_GMAIL_SEND || "false",
    }
    const take = (key, incoming) => {
      const v = incoming == null ? "" : String(incoming).trim()
      if (!v || /^[•*]+/.test(v)) return current[key]
      return v
    }
    if (body.clearAzure) {
      current.AZURE_AD_CLIENT_ID = ""
      current.AZURE_AD_CLIENT_SECRET = ""
    } else {
      current.AZURE_AD_CLIENT_ID = take("AZURE_AD_CLIENT_ID", body.azureClientId)
      current.AZURE_AD_CLIENT_SECRET = take("AZURE_AD_CLIENT_SECRET", body.azureClientSecret)
      current.AZURE_AD_TENANT_ID = take("AZURE_AD_TENANT_ID", body.azureTenantId) || "common"
    }
    if (body.clearGoogle) {
      current.GOOGLE_CLIENT_ID = ""
      current.GOOGLE_CLIENT_SECRET = ""
    } else {
      current.GOOGLE_CLIENT_ID = take("GOOGLE_CLIENT_ID", body.googleClientId)
      current.GOOGLE_CLIENT_SECRET = take("GOOGLE_CLIENT_SECRET", body.googleClientSecret)
    }
    if (body.googleGmailSend != null) current.GOOGLE_GMAIL_SEND = body.googleGmailSend ? "true" : "false"
    await saveIdpToDb(pool, current)
    const written = applyIdpEnv(current)
    res.json({ ...idpPublicView(), savedTo: written.files, writeErrors: written.errors })
  })

  r.get("/admin/mail", requireAdmin(pool), (_req, res) => {
    res.json(mailPublicView())
  })

  r.put("/admin/mail", requireAdmin(pool), async (req, res) => {
    const body = req.body || {}
    const current = {
      SMTP_HOST: process.env.SMTP_HOST || "",
      SMTP_PORT: process.env.SMTP_PORT || "587",
      SMTP_USER: process.env.SMTP_USER || "",
      SMTP_PASSWORD: process.env.SMTP_PASSWORD || "",
      SMTP_FROM: process.env.SMTP_FROM || "",
      SMTP_STARTTLS: process.env.SMTP_STARTTLS || "true",
    }
    const take = (key, incoming) => {
      const v = incoming == null ? "" : String(incoming).trim()
      if (!v || /^[•*]+/.test(v)) return current[key]
      return v
    }
    if (body.clear) {
      current.SMTP_HOST = ""
      current.SMTP_USER = ""
      current.SMTP_PASSWORD = ""
    } else {
      current.SMTP_HOST = take("SMTP_HOST", body.host)
      current.SMTP_PORT = take("SMTP_PORT", body.port) || "587"
      current.SMTP_USER = take("SMTP_USER", body.user)
      current.SMTP_PASSWORD = take("SMTP_PASSWORD", body.password)
      current.SMTP_FROM = take("SMTP_FROM", body.from)
    }
    if (body.starttls != null) current.SMTP_STARTTLS = body.starttls ? "true" : "false"
    await saveIdpToDb(pool, current)
    const written = applyIdpEnv(current)
    res.json({ ...mailPublicView(), savedTo: written.files, writeErrors: written.errors })
  })

  r.post("/admin/mail/test", requireAdmin(pool), async (req, res) => {
    const to = String(req.body?.to || req.user.email || "").trim().toLowerCase()
    if (!to || !to.includes("@")) return res.status(400).json({ message: "A destination email is required." })
    try {
      const result = await sendMail({
        user: req.user,
        to,
        subject: "FlowGrid test email",
        text: "This is a test from FlowGrid. If you received it, SMTP (or Gmail send) is working.",
      })
      if (result.channel === "log") {
        return res.status(400).json({ message: "No mail transport is configured. Save SMTP settings first, or enable Gmail send on Identity." })
      }
      res.json({ ok: true, channel: result.channel, to })
    } catch (err) {
      res.status(502).json({ message: err.message || "Send failed." })
    }
  })

  r.get("/auth/azure", async (req, res) => {
    if (!providers().azure) return res.status(503).json({ message: "Azure AD is not configured." })
    const { verifier, challenge, state } = pkce()
    await pool.query("insert into oauth_states (state, provider, verifier) values ($1,'azure',$2)", [state, verifier])
    const redirect = `${publicUrl(req)}/api/auth/azure/callback`
    res.redirect(azureAuthUrl({ redirect, state, challenge }))
  })

  r.get("/auth/google", async (req, res) => {
    if (!providers().google) return res.status(503).json({ message: "Google is not configured." })
    const { verifier, challenge, state } = pkce()
    await pool.query("insert into oauth_states (state, provider, verifier) values ($1,'google',$2)", [state, verifier])
    const redirect = `${publicUrl(req)}/api/auth/google/callback`
    res.redirect(googleAuthUrl({ redirect, state, challenge }))
  })

  r.get("/auth/azure/callback", async (req, res) => {
    try {
      const { code, state } = req.query
      const { rows } = await pool.query("select * from oauth_states where state = $1 and provider = 'azure'", [state])
      if (!rows[0] || !code) return res.redirect("/?error=azure")
      await pool.query("delete from oauth_states where state = $1", [state])
      const redirect = `${publicUrl(req)}/api/auth/azure/callback`
      const profile = await exchangeAzure(String(code), redirect, rows[0].verifier)
      if (!profile.email) return res.redirect("/?error=azure")
      const user = await upsertUser(pool, profile)
      if (user.paused) return res.redirect("/?error=inactive")
      const sid = await createSession(pool, user.id)
      setSessionCookie(res, req, sid)
      res.redirect("/")
    } catch (err) {
      console.error(err)
      res.redirect("/?error=azure")
    }
  })

  r.get("/auth/google/callback", async (req, res) => {
    try {
      const { code, state } = req.query
      const { rows } = await pool.query("select * from oauth_states where state = $1 and provider = 'google'", [state])
      if (!rows[0] || !code) return res.redirect("/?error=google")
      await pool.query("delete from oauth_states where state = $1", [state])
      const redirect = `${publicUrl(req)}/api/auth/google/callback`
      const profile = await exchangeGoogle(String(code), redirect, rows[0].verifier)
      if (!profile.email) return res.redirect("/?error=google")
      const user = await upsertUser(pool, profile)
      if (user.paused) return res.redirect("/?error=inactive")
      const sid = await createSession(pool, user.id)
      setSessionCookie(res, req, sid)
      res.redirect("/")
    } catch (err) {
      console.error(err)
      res.redirect("/?error=google")
    }
  })

  r.post("/auth/logout", async (req, res) => {
    const sid = req.cookies?.fg_session
    if (sid) await pool.query("delete from sessions where id = $1", [sid])
    clearSessionCookie(res, req)
    res.status(204).end()
  })

  r.get("/workspace", requireUser, async (req, res) => {
    res.json(await loadWorkspace(pool, req.user))
  })

  r.put("/workspace", requireUser, async (req, res) => {
    const role = await memberRole(pool, req.user.id)
    const data = sanitizeState(req.body || {}, req.user, role)
    await saveWorkspace(pool, data)
    res.json(data)
  })

  r.post("/workspace/reset", requireUser, async (req, res) => {
    const role = await memberRole(pool, req.user.id)
    const data = sanitizeState(createSeed(), req.user, role)
    await saveWorkspace(pool, data)
    res.json(data)
  })

  r.get("/audit-log", requireUser, async (req, res) => {
    const workspace = await loadWorkspace(pool, req.user)
    res.json({ events: workspace.auditLog || [], retentionDays: 90 })
  })

  r.get("/org/export", requireUser, async (req, res) => {
    const workspace = await loadWorkspace(pool, req.user)
    res.setHeader("Content-Disposition", "attachment; filename=flowgrid-org-export.json")
    res.json(workspace)
  })

  r.get("/scim/v2/Users", requireUser, async (req, res) => {
    const workspace = await loadWorkspace(pool, req.user)
    const resources = (workspace.users || [])
      .filter((u) => u.license !== "placeholder")
      .map((u) => ({
        id: u.id,
        userName: u.username || u.email,
        name: { formatted: u.name },
        emails: u.email ? [{ value: u.email, primary: true }] : [],
        active: !u.paused,
        roles: [{ value: u.role || "member" }],
      }))
    res.json({ schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"], totalResults: resources.length, Resources: resources })
  })

  r.get("/scim/v2/Groups", requireUser, async (req, res) => {
    const workspace = await loadWorkspace(pool, req.user)
    const resources = (workspace.teams || []).map((tm) => ({
      id: tm.id,
      displayName: tm.name,
      members: (tm.memberIds || []).map((id) => ({ value: id })),
    }))
    res.json({ schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"], totalResults: resources.length, Resources: resources })
  })

  r.post("/admin/users", requireAdmin(pool), async (req, res) => {
    const name = String(req.body?.name || "").trim()
    const email = String(req.body?.email || "").trim().toLowerCase()
    const role = ROLES.includes(req.body?.role) ? req.body.role : "member"
    if (!name || !email || !email.includes("@")) return res.status(400).json({ message: "Name and a valid email are required." })
    const id = userIdFor(email)
    const init = initials(name, email)
    const color = colorFor(id)
    const license = licenseFor(role)
    await pool.query(
      `insert into users (id, email, name, initials, color, provider, paused)
       values ($1,$2,$3,$4,$5,'invited',false)
       on conflict (email) do update set name = excluded.name, paused = false`,
      [id, email, name, init, color],
    )
    await pool.query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1,$2,$3)
       on conflict (workspace_id, user_id) do update set role = excluded.role`,
      [WORKSPACE_ID, id, role],
    )
    const workspace = await loadWorkspace(pool, req.user)
    if (!workspace.users.some((u) => u.id === id || u.email === email)) {
      workspace.users.push({ id, name, email, initials: init, color, role, license, paused: false })
    } else {
      workspace.users = workspace.users.map((u) => (u.id === id || u.email === email
        ? { ...u, id, name, email, role, license, paused: false }
        : u))
    }
    await saveWorkspace(pool, workspace)
    const link = `${publicUrl(req)}/`
    const result = await sendMail({
      user: req.user,
      to: email,
      subject: `${req.user.name} added you to FlowGrid`,
      text: `${req.user.name} added you to FlowGrid as ${role.replace("_", " ")}.\n\nOpen ${link} and sign in.`,
    })
    res.json({ ok: true, channel: result.channel, workspace })
  })

  r.patch("/admin/users/:id", requireAdmin(pool), async (req, res) => {
    const id = String(req.params.id)
    const workspace = await loadWorkspace(pool, req.user)
    const user = workspace.users.find((u) => u.id === id)
    if (!user) return res.status(404).json({ message: "User not found." })
    const nextRole = req.body?.role != null ? String(req.body.role) : user.role
    if (req.body?.role != null && !ROLES.includes(nextRole)) {
      return res.status(400).json({ message: "Unknown permission level." })
    }
    const paused = req.body?.paused != null ? !!req.body.paused : !!user.paused
    if (id === req.user.id && paused) return res.status(400).json({ message: "You cannot deactivate your own account." })
    if (id === req.user.id && nextRole !== "super_admin" && user.role === "super_admin") {
      const others = workspace.users.filter((u) => u.role === "super_admin" && u.id !== id && !u.paused)
      if (!others.length) return res.status(400).json({ message: "Keep at least one active super admin." })
    }
    if (user.role === "super_admin" && nextRole !== "super_admin") {
      const others = workspace.users.filter((u) => u.role === "super_admin" && u.id !== id && !u.paused)
      if (!others.length) return res.status(400).json({ message: "Keep at least one active super admin." })
    }
    user.role = nextRole
    user.license = licenseFor(nextRole)
    user.paused = paused
    if (req.body?.name) user.name = String(req.body.name).trim()
    await saveWorkspace(pool, workspace)
    await pool.query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1,$2,$3)
       on conflict (workspace_id, user_id) do update set role = excluded.role`,
      [WORKSPACE_ID, id, nextRole],
    )
    await pool.query(`update users set paused = $1 where id = $2`, [paused, id])
    if (paused) await pool.query(`delete from sessions where user_id = $1`, [id])
    res.json(workspace)
  })

  r.post("/invite", requireUser, async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase()
    if (!email || !email.includes("@")) return res.status(400).json({ message: "A valid email is required." })
    const id = crypto.randomBytes(8).toString("hex")
    await pool.query(
      `insert into invites (id, workspace_id, email, invited_by) values ($1,$2,$3,$4)`,
      [id, WORKSPACE_ID, email, req.user.id],
    )
    const link = `${publicUrl(req)}/`
    const result = await sendMail({
      user: req.user,
      to: email,
      subject: `${req.user.name} invited you to FlowGrid`,
      text: `${req.user.name} (${req.user.email}) invited you to the FlowGrid workspace.\n\nOpen ${link} and sign in with Azure AD or Google (${email}).`,
    })
    const workspace = await loadWorkspace(pool, req.user)
    const existing = workspace.users.find((u) => u.email === email)
    if (!existing) {
      const uid = userIdFor(email)
      workspace.users.push({
        id: uid,
        name: email.split("@")[0],
        email,
        initials: initials(email.split("@")[0], email),
        color: colorFor(uid),
      })
      await saveWorkspace(pool, workspace)
    }
    res.json({ ok: true, channel: result.channel, workspace })
  })

  r.post("/notify/comment", requireUser, async (req, res) => {
    const { taskName, text, to } = req.body || {}
    if (!to || !text) return res.status(400).json({ message: "Recipient and text required." })
    const result = await sendMail({
      user: req.user,
      to,
      subject: `Comment on ${taskName || "a task"} in FlowGrid`,
      text: `${req.user.name}: ${text}\n\n${publicUrl(req)}/`,
    })
    res.json({ ok: true, channel: result.channel })
  })

  return r
}

export async function ensureWorkspace(pool) {
  const { rows } = await pool.query("select id, data from workspaces where id = $1", [WORKSPACE_ID])
  if (!rows.length) {
    const seed = createSeed()
    await pool.query(
      `insert into workspaces (id, name, data) values ($1,$2,$3::jsonb)`,
      [WORKSPACE_ID, seed.workspace, JSON.stringify(seed)],
    )
    return
  }
  const migrated = migrateState(rows[0].data)
  await pool.query(
    `update workspaces set data = $1::jsonb, name = $2, updated_at = now() where id = $3`,
    [JSON.stringify(migrated), migrated.workspace || "FlowGrid", WORKSPACE_ID],
  )
}