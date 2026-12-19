# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Data Isolation & Threat Model

`tmsg` is a client-side desktop and mobile application built on Tauri 2 with optional cloud synchronization backed by Supabase (PostgreSQL + Auth + Realtime).

### 1. Row Level Security (RLS)
All user tables defined in [`supabase/schema.sql`](supabase/schema.sql) — `projects`, `tasks`, `habits`, `habit_logs`, `focus_sessions`, and `user_settings` — enforce strict PostgreSQL Row Level Security policies (`(select auth.uid()) = user_id` on `SELECT`, `INSERT`, `UPDATE`, and `DELETE`) with tenant-scoped composite keys `(user_id, id)` and `anon` table privileges revoked. Authenticated clients can only read or mutate rows owned by their own user ID.

### 2. Client Keys & Secret Hygiene
- Client builds only consume two public environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable anonymous key designed for RLS-protected browser/native clients).
- Never embed a Supabase `service_role` key or database password in `.env.local`, frontend code, or GitHub Actions client build variables.
- Local `.env*` files (except `.env.example`) and Android signing keystores (`*.keystore`, `*.jks`) are gitignored and excluded from version control.

### 3. Local Cache & Offline Storage
- To work offline without latency, `tmsg` caches tasks, projects, habits, focus sessions, and the pending mutation queue locally inside the OS WebView's IndexedDB (`tmsg-db`) with a `localStorage` fallback.
- On shared machines, treat your OS user profile as the trust boundary:
  - Signing out from **Settings -> Data, Sync & Account** clears the active Supabase session token, resets the active workspace and cloud preferences, and retains pending edits on this device for the same account. The app asks for confirmation when edits are pending. Clearing the update cache leaves those edits intact.
  - **Reset settings to factory defaults** restores interface and system preferences to defaults.
  - **Wipe all local workspace data** permanently clears local IndexedDB (`tmsg-db`), `localStorage`, and `sessionStorage` caches on the device.
- Running in **Local-only mode** disables all remote network synchronization and keeps data strictly inside local device storage.

### 4. Tauri Capabilities & Content Security Policy
Native OS APIs follow Tauri v2's least-privilege capability model (`src-tauri/capabilities/`) paired with an explicit WebView Content Security Policy (`src-tauri/tauri.conf.json`). Desktop-only plugins (`tray-icon`, `global-shortcut`, `autostart`, `window-state`) are compiled exclusively on desktop targets via `#[cfg(not(any(target_os = "android", target_os = "ios")))]`.

## Reporting a Vulnerability

If you discover a security vulnerability (such as an RLS policy bypass, XSS vector in Markdown rendering, or Tauri capability escalation):

1. **Do not open a public GitHub issue** with exploit details.
2. When the repository is public, use **GitHub Private Vulnerability Reporting** under **Security -> Report a vulnerability**, or email `said.guliev07@gmail.com` with `[SECURITY] tmsg` in the subject line.
3. Include minimal reproduction steps, affected platform/version, and impact assessment. Reports are reviewed promptly and patched before disclosure.
