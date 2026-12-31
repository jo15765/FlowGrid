import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

export const IDP_KEYS = [
  "AZURE_AD_CLIENT_ID",
  "AZURE_AD_CLIENT_SECRET",
  "AZURE_AD_TENANT_ID",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_GMAIL_SEND",
]

export const MAIL_KEYS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_FROM",
  "SMTP_STARTTLS",
]

export const SETTINGS_KEYS = [...IDP_KEYS, ...MAIL_KEYS]

export function maskSecret(value) {
  const s = String(value || "")
  if (!s) return ""
  if (s.length <= 4) return "••••"
  return `${"•".repeat(Math.min(12, s.length - 4))}${s.slice(-4)}`
}

function quoteEnv(val) {
  const s = String(val)
  if (/^[A-Za-z0-9_./:@+-]*$/.test(s)) return s
  return JSON.stringify(s)
}

function upsertEnvFile(file, updates) {
  const abs = path.join(root, file)
  let text = ""
  if (fs.existsSync(abs)) text = fs.readFileSync(abs, "utf8")
  const lines = text.length ? text.split(/\r?\n/) : []
  const seen = new Set()
  const next = lines.map((line) => {
    const t = line.trim()
    if (!t || t.startsWith("#")) return line
    const i = t.indexOf("=")
    if (i < 1) return line
    const key = t.slice(0, i).trim()
    if (!(key in updates)) return line
    seen.add(key)
    return `${key}=${quoteEnv(updates[key])}`
  })
  for (const [key, val] of Object.entries(updates)) {
    if (!seen.has(key)) next.push(`${key}=${quoteEnv(val)}`)
  }
  const out = next.join("\n").replace(/\n*$/, "\n")
  fs.writeFileSync(abs, out, { encoding: "utf8", mode: 0o600 })
}

export function applyIdpEnv(updates) {
  for (const [key, val] of Object.entries(updates)) {
    process.env[key] = val
  }
  const files = [".env.local"]
  if (fs.existsSync(path.join(root, ".env"))) files.push(".env")
  const errors = []
  for (const file of files) {
    try {
      upsertEnvFile(file, updates)
    } catch (err) {
      errors.push(`${file}: ${err.message}`)
    }
  }
  return { files, errors }
}

export async function loadIdpFromDb(pool) {
  const { rows } = await pool.query("select key, value from app_settings where key = any($1)", [SETTINGS_KEYS])
  for (const row of rows) process.env[row.key] = row.value
}

export async function saveIdpToDb(pool, updates) {
  for (const [key, value] of Object.entries(updates)) {
    await pool.query(
      `insert into app_settings (key, value, updated_at) values ($1,$2,now())
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [key, value],
    )
  }
}

export function idpPublicView() {
  const azureId = process.env.AZURE_AD_CLIENT_ID || ""
  const azureSecret = process.env.AZURE_AD_CLIENT_SECRET || ""
  const googleId = process.env.GOOGLE_CLIENT_ID || ""
  const googleSecret = process.env.GOOGLE_CLIENT_SECRET || ""
  const tenant = process.env.AZURE_AD_TENANT_ID || "common"
  const gmail = String(process.env.GOOGLE_GMAIL_SEND || "").toLowerCase()
  return {
    azure: {
      configured: Boolean(azureId && azureSecret),
      clientIdHint: maskSecret(azureId),
      secretHint: maskSecret(azureSecret),
      tenantIdHint: maskSecret(tenant),
      tenantSet: Boolean(tenant),
    },
    google: {
      configured: Boolean(googleId && googleSecret),
      clientIdHint: maskSecret(googleId),
      secretHint: maskSecret(googleSecret),
      gmailSend: gmail === "1" || gmail === "true" || gmail === "yes",
    },
    redirects: {
      azure: "/api/auth/azure/callback",
      google: "/api/auth/google/callback",
    },
  }
}

export function mailPublicView() {
  const host = process.env.SMTP_HOST || ""
  const user = process.env.SMTP_USER || ""
  const password = process.env.SMTP_PASSWORD || ""
  const from = process.env.SMTP_FROM || ""
  const port = process.env.SMTP_PORT || "587"
  const starttls = String(process.env.SMTP_STARTTLS || "true").toLowerCase()
  return {
    configured: Boolean(host),
    host,
    port,
    from,
    userHint: maskSecret(user),
    passwordHint: maskSecret(password),
    starttls: starttls !== "0" && starttls !== "false" && starttls !== "no",
    gmailSend: String(process.env.GOOGLE_GMAIL_SEND || "").toLowerCase() === "true"
      || String(process.env.GOOGLE_GMAIL_SEND || "") === "1",
  }
}
