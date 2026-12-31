import { useEffect, useState } from "react"
import { api } from "./api.js"

export default function Login() {
  const [providers, setProviders] = useState({ azure: false, google: false, password: true })
  const [needsSetup, setNeedsSetup] = useState(null)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api("/auth/providers").then(setProviders).catch(() => {})
    api("/setup/status").then((s) => setNeedsSetup(!!s.needsSetup)).catch(() => setNeedsSetup(false))
    const q = new URLSearchParams(window.location.search).get("error")
    if (q === "azure") setError("Azure AD sign-in failed.")
    if (q === "google") setError("Google sign-in failed.")
    if (q === "inactive") setError("This account is inactive. Ask an admin to reactivate it.")
  }, [])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      if (needsSetup) {
        await api("/setup", { method: "POST", body: { name, email, password } })
        window.location.replace("/?admin=identity")
      } else {
        await api("/auth/login", { method: "POST", body: { email, password } })
        window.location.replace("/")
      }
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  if (needsSetup === null) {
    return <div className="login-wrap"><p className="login-lead">Loading FlowGrid…</p></div>
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-mark" aria-hidden="true">
          <span /><span /><span /><span />
        </div>
        <h1>FlowGrid</h1>
        <p className="login-lead">
          {needsSetup
            ? "Create the first account. This person becomes the organization admin and can connect Microsoft Entra ID and Google next."
            : "Work management beside FlowPilot. Sign in with your admin account, Microsoft, or Google."}
        </p>
        {error && <p className="error">{error}</p>}
        {!needsSetup && (
          <>
            <a className={"login-sso" + (providers.azure ? "" : " disabled")} href={providers.azure ? "/api/auth/azure" : undefined} aria-disabled={!providers.azure}>
              Continue with Microsoft
            </a>
            <a className={"login-sso google" + (providers.google ? "" : " disabled")} href={providers.google ? "/api/auth/google" : undefined} aria-disabled={!providers.google}>
              Continue with Google
            </a>
            {!providers.azure && !providers.google && (
              <p className="login-hint">Connect Entra ID or Google in Admin → Identity. Redirect URIs: <code>/api/auth/azure/callback</code> and <code>/api/auth/google/callback</code>.</p>
            )}
          </>
        )}
        <form className="login-demo" onSubmit={submit}>
          {!needsSetup && <div className="login-or">or email and password</div>}
          {needsSetup && (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" required />
          )}
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="username" type="email" required />
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={needsSetup ? "Password (8+ characters)" : "Password"} autoComplete={needsSetup ? "new-password" : "current-password"} required minLength={needsSetup ? 8 : undefined} />
          <button className="btn-primary" disabled={busy} type="submit">{needsSetup ? "Create admin account" : "Sign in"}</button>
        </form>
      </div>
    </div>
  )
}
