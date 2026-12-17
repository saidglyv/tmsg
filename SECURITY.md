# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | Yes       |

## Data Isolation & Threat Model

`tmsg` is a client-side desktop and mobile application built on Tauri 2 with optional cloud synchronization backed by Supabase (PostgreSQL + Auth + Realtime).

### 1. Row Level Security (RLS)
All user tables defined in [`supabase/schema.sql`](supabase/schema.sql) — `projects`, `tasks`, `habits`, `habit_logs`, `focus_sessions`, and `user_settings` — enforce strict PostgreSQL Row Level Security policies (`auth.uid() = user_id` on `SELECT`, `INSERT`, `UPDATE`, and `DELETE`). Authenticated clients can only read or mutate rows owned by their own user ID.

### 2. Client Keys & Secret Hygiene
- Client builds only consume two public environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable anonymous key designed for RLS-protected browser/native clients).
- Never embed a Supabase `service_role` key or database password in `.env.local`, frontend code, or GitHub Actions client build variables.
- Local `.env*` files (except `.env.example`) and Android signing keystores (`*.keystore`, `*.jks`) are gitignored and excluded from version control.

### 3. Local Cache & Offline Storage
- To work offline without latency, `tmsg` caches tasks, projects, habits, focus sessions, and the pending mutation queue locally inside the OS WebView's IndexedDB (`tmsg-db`) with a `localStorage` fallback.
- On shared machines, treat your OS user profile as the trust boundary; signing out from **Settings -> Data & Account** clears the active session token, and **Factory Reset** wipes local IndexedDB and `localStorage` caches.
- Running in **Local-only mode** disables all remote network synchronization and keeps data strictly inside local device storage.

### 4. Tauri Capabilities
Native OS APIs follow Tauri v2's least-privilege capability model (`src-tauri/capabilities/`). Desktop-only plugins (`tray-icon`, `global-shortcut`, `autostart`, `window-state`) are compiled exclusively on desktop targets via `#[cfg(not(any(target_os = "android", target_os = "ios")))]`.

## Reporting a Vulnerability

If you discover a security vulnerability (such as an RLS policy bypass, XSS vector in Markdown rendering, or Tauri capability escalation):

1. **Do not open a public GitHub issue** with exploit details.
2. Use **GitHub Private Vulnerability Reporting** under the repository's **Security -> Report a vulnerability** tab, or contact the maintainer directly through GitHub (`@saidglyv`).
3. Include minimal reproduction steps, affected platform/version, and impact assessment. Reports are reviewed promptly and patched before disclosure.
