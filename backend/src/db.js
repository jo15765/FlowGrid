import pg from "pg"
import { env } from "./env.js"

const { Pool } = pg

export function createPool() {
  const url = env("DATABASE_URL")
  if (!url) throw new Error("DATABASE_URL is required")
  return new Pool({
    connectionString: url,
    max: 10,
    idleTimeoutMillis: 30_000,
  })
}

export async function waitForDb(pool) {
  let last
  for (let i = 0; i < 40; i++) {
    try {
      await pool.query("select 1")
      return
    } catch (err) {
      last = err
      await new Promise((r) => setTimeout(r, 500))
    }
  }
  throw last || new Error("database unavailable")
}

export async function migrate(pool) {
  await pool.query(`
    create table if not exists users (
      id text primary key,
      email text unique not null,
      name text not null,
      initials text not null,
      color text not null,
      provider text not null,
      provider_id text,
      access_token text,
      refresh_token text,
      password_hash text,
      created_at timestamptz not null default now()
    );
    create table if not exists sessions (
      id text primary key,
      user_id text not null references users(id) on delete cascade,
      expires_at timestamptz not null,
      created_at timestamptz not null default now()
    );
    create table if not exists oauth_states (
      state text primary key,
      provider text not null,
      verifier text not null,
      created_at timestamptz not null default now()
    );
    create table if not exists workspaces (
      id text primary key,
      name text not null,
      data jsonb not null,
      updated_at timestamptz not null default now()
    );
    create table if not exists workspace_members (
      workspace_id text not null references workspaces(id) on delete cascade,
      user_id text not null references users(id) on delete cascade,
      role text not null default 'member',
      primary key (workspace_id, user_id)
    );
    create table if not exists invites (
      id text primary key,
      workspace_id text not null references workspaces(id) on delete cascade,
      email text not null,
      invited_by text not null,
      created_at timestamptz not null default now()
    );
    alter table users add column if not exists paused boolean not null default false;
    create table if not exists app_settings (
      key text primary key,
      value text not null,
      updated_at timestamptz not null default now()
    );
    create index if not exists sessions_user_idx on sessions(user_id);
    create index if not exists sessions_exp_idx on sessions(expires_at);
  `)
}
