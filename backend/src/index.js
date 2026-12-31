import express from "express"
import cors from "cors"
import cookieParser from "cookie-parser"
import { loadDotEnv, env, flag } from "./env.js"
import { createPool, waitForDb, migrate } from "./db.js"
import { attachUser } from "./auth.js"
import { createRouter, ensureWorkspace } from "./routes.js"
import { loadIdpFromDb } from "./idp.js"

loadDotEnv()

process.on("uncaughtException", (error) => {
  console.error(`Unhandled process exception: ${error}`)
})
process.on("unhandledRejection", (error) => {
  console.error(`Unobserved task exception: ${error}`)
})

async function removeSeededLogins(pool) {
  await pool.query(
    `delete from users
     where provider = 'demo'
        or lower(email) in (
          'jordan@flowgrid.local',
          'jordan.hale@flowgrid.local',
          'johnathan.simpson@flowgrid.local'
        )
        or name in ('Jordan Hale', 'Johnathan Simpson')`,
  )
}

async function main() {
  const pool = createPool()
  await waitForDb(pool)
  await migrate(pool)
  await loadIdpFromDb(pool)
  await ensureWorkspace(pool)
  await removeSeededLogins(pool)

  const app = express()
  const behindProxy = flag("FLOWGRID_BEHIND_PROXY")
  app.set("trust proxy", behindProxy ? 1 : false)
  app.use(cors({
    origin: [
      env("PUBLIC_URL", "http://127.0.0.1:8452"),
      "http://127.0.0.1:5173",
      "http://localhost:5173",
      "http://127.0.0.1:8452",
      "http://localhost:8452",
    ],
    credentials: true,
  }))
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
    next()
  })
  app.use(express.json({ limit: "4mb" }))
  app.use(cookieParser())
  app.use(await attachUser(pool))
  app.use("/api", createRouter(pool))
  app.use((error, req, res, _next) => {
    console.error(`Unhandled exception ${req.method} ${req.path}: ${error}`)
    if (!res.headersSent) res.status(500).json({ message: "Unexpected error." })
  })

  const host = env("LISTEN_HOST") || (behindProxy ? "0.0.0.0" : "127.0.0.1")
  const port = Number(env("PORT", "5089"))
  app.listen(port, host, () => {
    console.log(`FlowGrid API listening on http://${host}:${port}`)
  })
}

main().catch((error) => {
  console.error(`API startup failed: ${error}`)
  process.exit(1)
})
