# tmsg

[![CI](https://github.com/saidglyv/tmsg/actions/workflows/ci.yml/badge.svg)](https://github.com/saidglyv/tmsg/actions/workflows/ci.yml)
[![Latest Release](https://img.shields.io/github/v/release/saidglyv/tmsg?label=Latest%20Release)](https://github.com/saidglyv/tmsg/releases/latest)

tmsg is an offline-first task manager for Windows, Linux and Android. Plan your week, keep notes with each task and track time spent on it. You can work without an account or sign in to sync devices through Supabase.

[Download the latest release](https://github.com/saidglyv/tmsg/releases/latest) for Windows (.exe or .msi), Linux (.AppImage or .deb) or Android (.apk).

![The next seven days in tmsg with a task open in the details panel](docs/screenshots/desktop-dark.png)

## Working with tasks

Press `N` and type `Call the dentist tomorrow at 15:30 #personal !2`. Quick Add picks out the date, time and priority. A matching project name assigns the task to that project. Other hashtags become tags.

- Add subtasks, Markdown notes, reminders and recurring schedules. Switch between a list and a drag-and-drop Kanban board.
- Use `Ctrl+K` for search and commands, select tasks for bulk edits and undo changes with `Ctrl+Z`. Zen mode hides distractions.
- On desktop, capture a task from another app with `Alt+Shift+T`. You can change the shortcut, start at login, close to the tray or keep the window on top.
- On Android, swipe a task for actions or long-press to select several tasks.
- Export tasks as Markdown or CSV. A JSON backup includes projects, tasks, habits, focus sessions and workspace settings. Import it to merge or replace data.

<img src="docs/screenshots/mobile-view.png" alt="Task list on Android" width="260" />

## Optional modules

Turn modules on or off in **Settings → Appearance**. You can also change the theme, layout density and keyboard shortcuts.

| Module | What it does |
| --- | --- |
| Calendar | Schedule tasks in day or week view. |
| Eisenhower matrix | Sort by two axes. P1 and P2 are important. Overdue tasks and those due through the day after tomorrow are urgent. |
| Pomodoro | Run focus sessions against a task, set break lengths and play ambient sounds. |
| Habits | Set daily targets and follow streaks over 30 days. |
| Analytics | Review completed tasks, focus time and habits on an activity heatmap. |

The interface and Quick Add support seven languages. English ships in the main bundle. Azerbaijani, French, German, Russian, Spanish and Turkish load on demand.

## Storage and sync

The app saves work locally in IndexedDB. When signed in, it queues changes by account and sends them after reconnecting. Supabase Realtime delivers changes from other devices.

```mermaid
flowchart LR
  UI[React and TypeScript] <--> State[Zustand stores]
  UI <--> Native[Tauri 2 and Rust]
  State <--> Local[(IndexedDB)]
  State --> Queue[Pending edits]
  Queue --> Cloud[(Supabase Postgres)]
  Cloud --> Realtime[Realtime] --> State
```

## Development

Use Node.js 22 and npm. Choose **Continue offline without account** to work locally.

```sh
npm ci
npm run check
npm run build
npm run dev
```

For native builds, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), including stable Rust. Run `npm run tauri:dev` or `npm run tauri:build` for desktop. With the Android SDK and NDK installed, run `npm run tauri:android:init` followed by `npm run tauri:android:build`.

For optional sync, run [schema.sql](supabase/schema.sql) on a new Supabase project. For an existing 1.0.0 or 1.0.1 database, apply the [migration](supabase/migrations/20261219_v1_0_0_to_v1_0_1.sql) and upgrade clients together. Copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then restart or rebuild.

## Known Limitations

- Conflicts use last-write-wins per row. The server rejects stale upserts by comparing `updated_at`. Concurrent edits to different fields can overwrite each other, especially if device clocks disagree.
- Windows installers are unsigned. SmartScreen may display a warning.
- Without [Android signing secrets](docs/android-signing.md), CI uses a temporary key. Switching keys can require a reinstall.
- The Tauri content security policy allows `'unsafe-inline'` in `style-src` for dynamic styles and animations.
- External calendar sync and Android home screen widgets are unavailable.

[Security policy](SECURITY.md) · [MIT license](LICENSE)
