import nodemailer from "nodemailer"
import { env, flag } from "./env.js"

function smtpTransport() {
  const host = env("SMTP_HOST")
  if (!host) return null
  return nodemailer.createTransport({
    host,
    port: Number(env("SMTP_PORT", "587")),
    secure: false,
    auth: env("SMTP_USER") ? { user: env("SMTP_USER"), pass: env("SMTP_PASSWORD") } : undefined,
    requireTLS: flag("SMTP_STARTTLS", true),
  })
}

async function sendGmail(accessToken, from, to, subject, text) {
  const raw = Buffer.from(
    `From: ${from}\r\nTo: ${to}\r\nSubject: ${subject}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${text}`,
  ).toString("base64url")
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Gmail send failed: ${res.status} ${body}`)
  }
}

export async function sendMail({ user, to, subject, text }) {
  if (user?.provider === "google" && user.access_token && flag("GOOGLE_GMAIL_SEND")) {
    try {
      await sendGmail(user.access_token, user.email, to, subject, text)
      return { channel: "gmail" }
    } catch (err) {
      console.error(err.message)
    }
  }
  const smtp = smtpTransport()
  if (smtp) {
    await smtp.sendMail({
      from: env("SMTP_FROM", "noreply@flowgrid.local"),
      to,
      subject,
      text,
    })
    return { channel: "smtp" }
  }
  return { channel: "log", preview: { to, subject, text } }
}
