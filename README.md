<div align="center">
  <img src="public/favicon.svg" alt="tmsg logo" width="72" height="72" />
  <h1>tmsg</h1>
  <p>Offline-first cross-platform task manager built with Tauri 2, React, TypeScript, and Supabase.</p>
  <p>
    <a href="https://github.com/saidglyv/tmsg/releases/latest"><img src="https://img.shields.io/github/v/release/saidglyv/tmsg?color=5b6cf9&label=release" alt="Latest Release" /></a>
    <a href="https://github.com/saidglyv/tmsg/actions/workflows/ci.yml"><img src="https://github.com/saidglyv/tmsg/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
    <a href="https://github.com/saidglyv/tmsg/actions/workflows/build.yml"><img src="https://github.com/saidglyv/tmsg/actions/workflows/build.yml/badge.svg" alt="Build & Release" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
  </p>
</div>

`tmsg` is a lightweight personal task manager and focus workspace targeting Windows, Linux, and Android from a single TypeScript and Rust codebase. It uses Tauri 2 and system WebViews instead of bundling Electron, stores all data locally in IndexedDB first for instant offline operation, and optionally synchronizes across devices through Supabase PostgreSQL with Row Level Security.

## Download

Prebuilt installers and packages for every platform are published on [**GitHub Releases**](https://github.com/saidglyv/tmsg/releases/latest):

| Platform | Package Formats |
| :--- | :--- |
| **Windows** (x64) | `.exe` (NSIS installer) · `.msi` |
| **Linux** (x64) | `.AppImage` · `.deb` |
| **Android** (universal) | `.apk` |

## Screenshots

![Desktop Dark Workspace](docs/screenshots/desktop-dark.png)

<p align="center">
  <img src="docs/screenshots/desktop-views.png" alt="Desktop Eisenhower Matrix" height="380" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-view.png" alt="Android Mobile Interface" height="380" />
</p>

## Core Capabilities

- **Multilingual Natural-Language Quick Add**: Parses inline dates, times, `#project` / `#tags`, and `!1`–`!4` priority tokens across 7 languages (`EN`, `RU`, `AZ`, `TR`, `FR`, `DE`, `ES`).
- **Multiple Task Perspectives**: List view with subtasks, Markdown notes, and recurring schedules (`daily`, `weekdays`, `weekly`, `monthly`, `yearly`), plus drag-and-drop Kanban board, 4-quadrant Eisenhower Matrix, and day/week timeblocking calendar.
- **Command Palette, Bulk Actions & Global Undo**: Keyboard-driven `Ctrl+K` Command Palette for search and actions, `Ctrl/Shift+Click` (or mobile long-press) multi-select toolbar, right-click context menus, Zen Mode (`Shift+F`), and `Ctrl+Z` action undo reconciled with the sync queue.
- **Task-Linked Pomodoro & Procedural Audio**: Focus timer tracking minutes per task alongside a zero-asset Web Audio API ambient noise synthesizer (*Rain*, *Brown Noise*, *White Noise*, *Muffled Café*).
- **Habits & Activity Heatmap**: Daily habit streaks, 30-day completion grids, and multi-month GitHub-style productivity heatmaps.
- **Offline-First Storage & Optional Cloud Sync**: Full local-only operation out of the box, with background IndexedDB mutation queuing and real-time multi-device sync when connected to Supabase.
- **Data Portability**: Full JSON backup export/import (merge or replace), plus structured Markdown (`.md`) and RFC-4180 CSV (`.csv`) task exports.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend (React 19 + TypeScript)"]
    UI["Views & Command Palette"]
    Stores["Zustand State Stores"]
    Audio["Procedural Web Audio Engine"]
    NLP["Multilingual NLP Parser"]
  end

  subgraph Local["Local Persistence (WebView)"]
    IDB[("IndexedDB Cache (idb)")]
    Queue[("Coalesced Sync Queue")]
  end

  subgraph Tauri["Tauri 2 Native Shell (Rust)"]
    Common["Shared Core & Notifications"]
    Desktop["Desktop cfg: Tray, Global Shortcut, Autostart, Window State"]
    Mobile["Android Target: Adaptive Icons, Cutout & Back Stack"]
  end

  subgraph Cloud["Optional Cloud Backend (Supabase)"]
    Auth["Supabase Auth"]
    PG[("PostgreSQL + Strict RLS")]
    RT["Realtime Postgres Changes"]
  end

  UI --> NLP
  UI --> Audio
  UI <--> Stores
  Stores <--> IDB
  Stores --> Queue
  Queue <-->|"Flush upserts / soft-deletes"| PG
  RT -->|"Live row deltas"| Stores
  Auth --> PG
  UI <-->|"IPC invoke & events"| Common
  Common --- Desktop
  Common --- Mobile
```

## Design Decisions & Trade-offs

1. **Tauri 2 instead of Electron**: Delegating rendering to the operating system's native WebView (`WebView2` on Windows, `WebKitGTK` on Linux, `Android WebView` on Android) keeps desktop installers small, lowers idle memory usage, and allows compiling desktop and Android packages from one Rust workspace. The trade-off is explicitly testing CSS and input behavior across three WebView engines.
2. **Offline-first sync with deterministic queue coalescing**: User actions mutate Zustand state and write to IndexedDB immediately without waiting on network round-trips. Outgoing changes are enqueued under deterministic `table:recordId` keys so rapid edits to the same task coalesce into one upsert. Deletions use soft-delete timestamps (`deleted_at`) rather than hard `DELETE` statements so offline peers converge reliably. During reconciliation, pending local mutations flush before remote snapshots are pulled.
3. **Compile-time `#[cfg]` isolation for desktop Rust plugins**: Desktop Tauri plugins (`tray-icon`, `tauri-plugin-global-shortcut`, `tauri-plugin-autostart`, `tauri-plugin-window-state`) do not compile for `aarch64-linux-android`. All desktop state, commands, and event handlers live inside a `#[cfg(not(any(target_os = "android", target_os = "ios")))]` module in [`src-tauri/src/lib.rs`](src-tauri/src/lib.rs) paired with platform-scoped permissions in [`src-tauri/capabilities/desktop.json`](src-tauri/capabilities/desktop.json). Window geometry persistence explicitly omits `StateFlags::VISIBLE` so hiding the window to the system tray never causes the next cold launch to start invisible.
4. **Procedural Web Audio API synthesis over static audio assets**: Shipping loopable WAV/MP3 ambient tracks bloats desktop and mobile binaries and often introduces audible loop seams. `tmsg` synthesizes rain, brown/white noise, café murmur formants, and timer chimes directly via Web Audio API noise buffers, biquad filters, and low-frequency oscillators at zero asset cost.
5. **Adapting a single React UI to native Desktop and Android ergonomics**: Rather than shipping a cramped desktop table on phones or oversized mobile controls on monitors, the layout switches interaction primitives by viewport and pointer capability. Desktop exposes right-click menus, `Ctrl+K` commands, `J`/`K` navigation, and 3-pane split views; mobile switches to a 5-slot bottom bar, thumb-reachable FAB, horizontal swipe actions with haptic feedback, pull-to-refresh, swipe-dismissible bottom sheets, and History API (`pushState`/`popstate`) interception so the Android system Back gesture closes active sheets/modals instead of exiting the app.

## Known Limitations

- **Unsigned Windows binaries**: Release `.exe` and `.msi` installers are built on GitHub Actions without a paid Authenticode certificate, so Windows SmartScreen prompts for confirmation on first run.
- **Android APK signing key**: When repository secrets `ANDROID_KEYSTORE_BASE64` and credentials are not configured, CI signs the universal APK with an ad-hoc keystore. Updating across separately signed builds on Android requires configuring a persistent keystore secret or reinstalling the app.
- **No native home-screen widgets yet**: Android home-screen widgets and bidirectional external calendar sync (CalDAV / Google Calendar) are not currently implemented.

## Local Development & Self-Hosting

### Prerequisites

- **Node.js** 22+ and **npm**
- **Rust** stable toolchain + platform WebView dependencies (required only for native `tauri` desktop/Android builds; see [Tauri v2 prerequisites](https://v2.tauri.app/start/prerequisites/))

### 1. Install and verify

```bash
npm install
npm run check   # runs tsc --noEmit, eslint, and vitest unit tests
```

### 2. Optional Supabase cloud setup

`tmsg` works immediately in **Local-only mode** with no backend configuration. To self-host cloud sync:

1. Create a Supabase project and execute [`supabase/schema.sql`](supabase/schema.sql) in the SQL Editor (idempotent schema, RLS policies, and Realtime publication).
2. Copy `.env.example` to `.env.local` and set your project URL and publishable anonymous key:
   ```bash
   cp .env.example .env.local
   ```

### 3. Run and build

```bash
# Start browser dev server (http://localhost:1420)
npm run dev

# Run unit tests in watch mode
npm run test:watch

# Launch native Tauri desktop app in development
npm run tauri:dev

# Build production desktop bundles (.exe/.msi on Windows, .AppImage/.deb on Linux)
npm run tauri:build

# Initialize and build Android universal APK (requires Android SDK + NDK 27)
npm run tauri:android:init
npm run tauri:android:build
```

## Security & License

See [`SECURITY.md`](SECURITY.md) for details on the Supabase RLS isolation model, local cache storage, and vulnerability disclosure.

Licensed under the [MIT License](LICENSE).
