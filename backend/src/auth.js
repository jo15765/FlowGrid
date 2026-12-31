import crypto from "node:crypto"
import { env, flag } from "./env.js"

const COOKIE = "fg_session"
const COLORS = ["#f6c1b8", "#9ee7e3", "#fdae70", "#b6a6e9", "#f8df72", "#6ca0f8"]

export function publicUrl(req) {
  const configured = env("PUBLIC_URL")
  if (configured) return configured.replace(/\/$/, "")
  const proto = req.get("x-forwarded-proto") || req.protocol
  const host = req.get("x-forwarded-host") || req.get("host")
  return `${proto}://${host}`
}

export function initials(name, email) {
  const parts = String(name || email || "U").trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return parts[0].slice(0, 2).toUpperCase()
}

export function colorFor(id) {
  let n = 0
  for (const c of String(id)) n = (n + c.charCodeAt(0)) % COLORS.length
  return COLORS[n]
}

export function userIdFor(email) {
  return "usr_" + crypto.createHash("sha256").update(String(email).toLowerCase()).digest("hex").slice(0, 12)
}

export function cookieOpts(req) {
  const secure = (req.get("x-forwarded-proto") || req.protocol) === "https"
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 14 * 24 * 60 * 60 * 1000,
  }
}

export function setSessionCookie(res, req, id) {
  res.cookie(COOKIE, id, cookieOpts(req))
}

export function clearSessionCookie(res, req) {
  res.clearCookie(COOKIE, { ...cookieOpts(req), maxAge: 0 })
}

export function sessionIdFrom(req) {
  return req.cookies?.[COOKIE] || ""
}

export async function attachUser(pool) {
  return async (req, res, next) => {
    req.user = null
    const sid = sessionIdFrom(req)
    if (!sid) return next()
    try {
      const { rows } = await pool.query(
        `select u.* from sessions s join users u on u.id = s.user_id
         where s.id = $1 and s.expires_at > now()`,
        [sid],
      )
      req.user = rows[0] || null
      next()
    } catch (err) {
      next(err)
    }
  }
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ message: "Sign in required." })
  next()
}

export function providers() {
  return {
    azure: Boolean(env("AZURE_AD_CLIENT_ID") && env("AZURE_AD_CLIENT_SECRET")),
    google: Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET")),
    password: true,
  }
}

export function pkce() {
  const verifier = crypto.randomBytes(32).toString("base64url")
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url")
  const state = crypto.randomBytes(16).toString("hex")
  return { verifier, challenge, state }
}

export function azureAuthUrl({ redirect, state, challenge }) {
  const tenant = env("AZURE_AD_TENANT_ID", "common")
  const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`)
  url.searchParams.set("client_id", env("AZURE_AD_CLIENT_ID"))
  url.searchParams.set("response_type", "code")
  url.searchParams.set("redirect_uri", redirect)
  url.searchParams.set("response_mode", "query")
  url.searchParams.set("scope", "openid profile email offline_access")
  url.searchParams.set("state", state)
  url.searchParams.set("code_challenge", challenge)
  url.searchParams.set("code_challenge_method", "S256")
  return url.toString()
}

export function googleAuthUrl({ redirect, state, challenge }) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  url.searchParams.set("client_id", env("GOOGLE_CLIENT_ID"))
  url.searchParams.set("response_type", "code")
  url.searchParams.set("redirect_uri", redirect)
  const scopes = ["openid", "email", "profile"]
  if (flag("GOOGLE_GMAIL_SEND")) scopes.push("https://www.googleapis.com/auth/gmail.send")
  url.searchParams.set("scope", scopes.join(" "))
  url.searchParams.set("state", state)
  url.searchParams.set("code_challenge", challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("access_type", "offline")
  url.searchParams.set("prompt", "consent")
  return url.toString()
}

export async function exchangeAzure(code, redirect, verifier) {
  const tenant = env("AZURE_AD_TENANT_ID", "common")
  const body = new URLSearchParams({
    client_id: env("AZURE_AD_CLIENT_ID"),
    client_secret: env("AZURE_AD_CLIENT_SECRET"),
    code,
    redirect_uri: redirect,
    grant_type: "authorization_code",
    code_verifier: verifier,
  })
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  })
  if (!res.ok) throw new Error(`Azure token exchange failed (${res.status})`)
  const tokens = await res.json()
  const profile = await fetch("https://graph.microsoft.com/oidc/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  }).then((r) => r.json())
  return {
    provider: "azure",
    providerId: profile.sub,
    email: String(profile.email || profile.preferred_username || "").toLowerCase(),
    name: profile.name || profile.email || "Microsoft user",
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || null,
  }
}

export async function exchangeGoogle(code, redirect, verifier) {
  const body = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    client_secret: env("GOOGLE_CLIENT_SECRET"),
    code,
    redirect_uri: redirect,
    grant_type: "authorization_code",
    code_verifier: verifier,
  })
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  })
  if (!res.ok) throw new Error(`Google token exchange failed (${res.status})`)
  const tokens = await res.json()
  const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  }).then((r) => r.json())
  return {
    provider: "google",
    providerId: profile.sub,
    email: String(profile.email || "").toLowerCase(),
    name: profile.name || profile.email || "Google user",
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || null,
  }
}

export async function createSession(pool, userId) {
  const id = crypto.randomBytes(24).toString("hex")
  await pool.query(
    `insert into sessions (id, user_id, expires_at) values ($1, $2, now() + interval '14 days')`,
    [id, userId],
  )
  return id
}

export function timingSafeEqual(a, b) {
  const aa = Buffer.from(String(a))
  const bb = Buffer.from(String(b))
  if (aa.length !== bb.length) return false
  return crypto.timingSafeEqual(aa, bb)
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex")
  const digest = crypto.scryptSync(password, salt, 32).toString("hex")
  return `${salt}:${digest}`
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false
  const [salt, digest] = stored.split(":")
  const check = crypto.scryptSync(password, salt, 32).toString("hex")
  return timingSafeEqual(digest, check)
}
