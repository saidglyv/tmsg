# Security policy

## Reporting a vulnerability

The supported release line is 1.0.x. Please use [GitHub private vulnerability reporting](https://github.com/saidglyv/tmsg/security/advisories/new) or email `said.guliev07@gmail.com` with the subject `[SECURITY] tmsg`.

Include the affected version, platform, steps to reproduce and likely impact. Use sample data and remove credentials from logs or screenshots. Keep exploit details out of public issues.

## Local data and accounts

Anyone with access to your OS profile may be able to read app data. tmsg does not encrypt its local stores or JSON exports.

- The WebView stores workspace data and queued changes in IndexedDB (`tmsg-db`), with a localStorage fallback. It also caches preferences in localStorage. When configured, Supabase Auth persists its session under `tmsg-supabase-auth`.
- **Local-only mode** works without an account. While signed out, tmsg skips workspace sync and automatic GitHub release checks. A manual update check contacts GitHub. Markdown previews can load remote images. A configured Supabase client also checks for an existing session at startup.
- **Signing in** can merge local tasks, projects, habits and focus sessions into the account. A change of account resets cached workspace preferences. If the previous workspace belonged to an account, tmsg resets the active task, habit and focus stores before loading the next account. It cancels the previous sync session and replays pending edits by user ID.
- **Signing out** asks for confirmation if changes are pending. The app attempts global sign-out and can fall back to local sign-out. Successful sign-out resets the active workspace and cloud preferences. Queued edits remain on this device for that account. Desktop preferences such as the global shortcut and tray behavior stay with the device.
- **Reset settings to factory defaults** resets workspace preferences and the local settings cache, keeping the current language. Workspace preferences sync when signed in. The reset does not change native desktop settings.
- **Wipe all local workspace data** attempts to clear both IndexedDB stores, including pending changes for every account, `tmsg-` localStorage keys and the reminder session cache. It restores default settings and sample data. This does not erase cloud records, exported files or native desktop preferences. Storage restrictions can prevent cleanup.

## Supabase

The [schema](supabase/schema.sql) revokes table privileges from `anon`. Row Level Security policies restrict authenticated reads, inserts, updates and deletes to rows where `auth.uid()` matches `user_id`. Projects, tasks, habits, habit logs and focus sessions use `(user_id, id)` as the primary key. Settings use `user_id` alone. Apply the [migration](supabase/migrations/20261219_v1_0_0_to_v1_0_1.sql) to existing 1.0.0 or 1.0.1 databases before upgrading clients.

Use only the project URL and a publishable or legacy anon key in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Client builds expose these values. Keep service-role keys, database passwords and signing credentials out of frontend builds.

[Git ignore rules](.gitignore) cover `.env`, `.env.*` except `.env.example`, `*.jks`, `*.keystore` and `keystore.properties`. They do not remove tracked files or previous commits.

## Native access and network policy

The [main window capability](src-tauri/capabilities/default.json) grants `core:default` and `notification:default`. The desktop build registers Rust commands for desktop status, autostart, tray behavior, startup visibility, always-on-top and the global shortcut. Android excludes this desktop module.

The [Tauri WebView policy](src-tauri/tauri.conf.json) sets `script-src 'self'`, allows inline styles for animations and blocks objects and framing. Connections are limited to the app origin, Tauri IPC, HTTPS and secure WebSockets on Supabase subdomains, and the GitHub API. Image sources also include arbitrary HTTPS hosts, data URLs, blobs and local assets. This policy applies to the packaged app. A browser serving the frontend separately needs its own CSP.
