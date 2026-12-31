import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

export function loadDotEnv() {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name)
    if (!fs.existsSync(file)) continue
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const t = line.trim()
      if (!t || t.startsWith("#")) continue
      const i = t.indexOf("=")
      if (i < 1) continue
      const key = t.slice(0, i).trim()
      let val = t.slice(i + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1)
      if (process.env[key] == null) process.env[key] = val
    }
  }
}

export function env(key, fallback = "") {
  const v = process.env[key]
  return v == null || v === "" ? fallback : v
}

export function flag(key, fallback = false) {
  const v = env(key, fallback ? "true" : "false").toLowerCase()
  return v === "1" || v === "true" || v === "yes"
}
