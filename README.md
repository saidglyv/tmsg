# tmsg

**tmsg** is a fast, offline-first personal productivity workspace and task manager built for **Windows**, **Linux**, **Android**, and the **Web** from a single codebase.

Designed for keyboard-driven speed and zero-latency interactions, **tmsg** combines smart natural-language task capture, Kanban workflows, an Eisenhower Matrix, timeblocking calendar, procedural Pomodoro focus audio, habit tracking, and GitHub-style productivity analytics — backed by local IndexedDB persistence and optional real-time cloud sync via Supabase.

---

## Key Features

- **Multilingual Smart Quick Add (NLP)** — Capture tasks naturally with live token recognition and visual chips for dates, times, `#project` / `#tags`, and `!1`–`!4` priorities across 7 languages.
- **Flexible Task Workflows** — Switch seamlessly between **List View** (with subtasks, recurring schedules, Markdown notes, and Vim-style `J`/`K` navigation), **Kanban Board** (`To Do`, `In Progress`, `Done` with drag-and-drop), and a 4-quadrant **Eisenhower Matrix**.
- **Timeblocking Calendar** — Day and Week timelines (`06:00–24:00`) with drag-and-drop scheduling and resizable duration blocks.
- **Focus & Procedural Ambient Audio** — Task-linked Pomodoro timer with automatic break transitions, tracked focus minutes per task, and a built-in zero-asset **Web Audio API** sound synthesizer (*Rain*, *Brown Noise*, *White Noise*, and *Muffled Café*).
- **Habits & Productivity Analytics** — Daily goal tracking, streaks, 30-day consistency grids, and an Analytics dashboard featuring a GitHub-style multi-month activity heatmap.
- **Deep Customization & Modularity** — System, Light, Dark, and pure **AMOLED (`#000000`)** themes, custom HEX accents, UI density, font family & scale, border radius presets, reduced motion, and modular sidebar/navigation toggles.
- **7 Built-in Languages** — English (`EN`), Русский (`RU`), Azərbaycan (`AZ`), Türkçe (`TR`), Français (`FR`), Deutsch (`DE`), and Español (`ES`) with instant switching and auto-detection.
- **Offline-First & Real-Time Cloud Sync** — Optimistic local storage in IndexedDB with an automatic offline mutation queue, Supabase PostgreSQL Row-Level Security (RLS), Realtime cross-device updates, and synced cloud preferences (`user_settings`).
- **Native Desktop & Mobile Integration** — System tray, launch at login (`tauri-plugin-autostart`), customizable global Quick Add shortcut (`Alt+Shift+T`), always-on-top mode, quiet hours, and native notifications across Windows, Linux, and Android.
- **Full Data Portability** — Export and import full JSON backups (Merge or Replace), or export tasks to Markdown (`.md`) and CSV (`.csv`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6 |
| **Styling & UI** | Tailwind CSS v4, Radix UI Primitives, Lucide Icons |
| **State & Offline Storage** | Zustand 5, IndexedDB (`idb`) |
| **Drag & Drop** | `@dnd-kit/core`, `@dnd-kit/sortable` |
| **Cloud Backend** | Supabase (Auth, PostgreSQL, RLS, Realtime) |
| **Native Packaging** | Tauri v2 (Rust — Windows `.exe`/`.msi`, Linux `.AppImage`/`.deb`, Android `.apk`) |

---

## Architecture Overview

```text
tmsg/
├── src/
│   ├── components/       # Modular UI views (tasks, kanban, matrix, calendar, pomodoro, habits, analytics, settings)
│   ├── i18n/             # Strictly-typed localization dictionaries (EN, RU, AZ, TR, FR, DE, ES)
│   ├── lib/              # NLP parser, procedural Web Audio engine, offline sync engine, notifications, backup exporters
│   ├── stores/           # Zustand stores persisted to IndexedDB & localStorage zero-flash theme cache
│   └── types/            # Shared TypeScript domain and database models
├── src-tauri/            # Tauri v2 Rust core with strict cfg isolation for desktop plugins vs. Android
├── scripts/              # Android manifest, display-cutout, and adaptive icon post-init configuration
└── supabase/             # Idempotent PostgreSQL schema, RLS policies, and Realtime publication setup
```

---

## Releases & Downloads

Prebuilt native installers for **Windows** (`.exe`, `.msi`), **Linux** (`.AppImage`, `.deb`), and **Android** (`.apk`) are published automatically via GitHub Actions on every tagged release:

- **[Latest Releases (`v1.0.0`)](https://github.com/saidglyv/tmsg/releases)**

---

## Local Development

### Prerequisites

- **Node.js** 22+ and **npm**
- **Rust** stable toolchain (required only for native Tauri desktop/Android builds)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment (optional for cloud sync)

**tmsg** runs out of the box in offline local mode. To enable Supabase cloud authentication and real-time sync:

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Apply [`supabase/schema.sql`](supabase/schema.sql) in your Supabase SQL Editor.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.

### 3. Run in development

```bash
# Web development server
npm run dev

# Native desktop window (Tauri v2)
npm run tauri:dev
```

### 4. Production checks & builds

```bash
# Type-check and build frontend bundle
npx tsc --noEmit
npm run build

# Build native desktop installer
npm run tauri:build

# Initialize & build Android APK (requires Android SDK + NDK)
npm run tauri:android:init
npm run tauri:android:build
```

---

## License

Copyright © saidglyv. All rights reserved.
