# Changelog

All notable changes to `tmsg` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-12-21

### Added
- Choose from 36 bundled fonts, even offline.

### Changed
- Android animations support 120 Hz displays. The Pomodoro duration wheel keeps scrolling after a flick and snaps to the nearest value.
- Mobile forms now share the same controls for dates, times and other inputs.

### Fixed
- Improved back navigation and fixed issues in Tasks, Habits, Calendar, Matrix and Countdown.

## [1.1.0] - 2026-12-19

### Added
- Added a [Supabase migration](supabase/migrations/20261219_v1_0_0_to_v1_0_1.sql) that isolates records by account and rejects stale writes. Apply it to existing databases before upgrading all clients together.

### Changed
- The Eisenhower matrix now uses priority for importance and due dates for urgency. Overdue tasks and those due through the day after tomorrow count as urgent.
- Quick Add now interprets dates, projects and priorities consistently across desktop, mobile and Kanban. Translations load on demand.

### Fixed
- Kept pending offline edits with the correct account and prevented duplicate recurring tasks when devices reconnect.
- Fixed backup validation and made task deletion respect the confirmation setting, including bulk deletes.
- Preserved paused focus sessions when changing settings and kept the previous desktop shortcut working if a new binding fails.
- Fixed Android theme generation for both light and dark mode.

## [1.0.1] - 2026-12-18

### Security
- Enabled a strict Content Security Policy (CSP) in `src-tauri/tauri.conf.json` and moved the pre-paint theme boot script to an external asset (`public/theme-boot.js`).
- Enforced `target="_blank"` and `rel="noopener noreferrer"` on Markdown links rendered inside task notes and all external links.
- Hardened Supabase database privileges (`REVOKE ALL` from `anon`, revoked public `EXECUTE` on `rls_auto_enable()`, aligned `habits.unit` default to `'times'`) and transitioned tables/upserts to composite `(user_id, id)` keys to eliminate multi-user primary-key collisions.
- Added strict element-level schema validation/normalization when importing JSON backups and neutralized CSV spreadsheet formula injection prefixes (`=`, `+`, `-`, `@`).
- Scoped GitHub Actions `build.yml` permissions to `contents: read` globally (`contents: write` only on `publish-release`), passed Android signing passwords via `env:`, added `EXIT` trap cleanup for temporary keystores, and narrowed `src-tauri/capabilities/desktop.json` to window-only permissions.

### Fixed
- Replaced deterministic demo seed IDs with random UUIDs and epoch seed timestamps so signing into an existing cloud account never collides with or overwrites cloud data.
- Fixed an IndexedDB sync queue race condition in `flushQueue()` by removing queued items only when the stored `updatedAt` still matches the flushed version.
- Added full local workspace isolation on sign-out / account switch plus a `Full Workspace Wipe` action in Settings → Data.
- Gated `startupView` and `rolloverOverdueTasks()` strictly behind IndexedDB store hydration (`hasHydrated`).
- Improved WCAG foreground contrast calculation for light accent colors (Sky, Emerald, Teal, Amber) and bundled `@fontsource-variable/inter` locally.
- Tightened multilingual NLP parsing so numeric tokens (`#42`, `2h`, `8h`) and ambiguous short weekday words (`sun`, `mer`, `bazar`) no longer false-trigger in normal task titles.
- Fixed global shortcuts firing while typing inside inputs, blocked binding single-letter global shortcuts without modifiers, fixed cross-midnight task reminders, and respected 12h/24h time format across timestamps.
- Polished mobile & desktop UI: hid duplicate desktop Quick Add on mobile, scoped FAB to Tasks view (hidden during Undo/Bulk Selection), elevated `UndoToast` above `BulkActionBar`, removed completed tasks from bulk selection, hid empty `TaskDetailPanel` in Kanban and compact widths, displayed real due times in Calendar blocks, fixed Android Back stack unwinding, aligned Pomodoro duration inputs across all 7 languages, localized remaining `aria-label`s, and removed duplicate priority flag icon.

## [1.0.0] - 2026-12-17

### Added
- Cross-platform Tauri 2 application targeting Windows (`.exe`, `.msi`), Linux (`.AppImage`, `.deb`), and Android (`.apk`), plus standalone offline-first Web mode.
- Multilingual natural-language task parser (`EN`, `RU`, `AZ`, `TR`, `FR`, `DE`, `ES`) recognizing relative/explicit dates, 12h/24h times, `#project` / `#tags`, and `!1`–`!4` priorities.
- Task List, Kanban Board, 4-quadrant Eisenhower Matrix, and Day/Week Timeblocking Calendar views.
- Command Palette (`Ctrl+K`) supporting instant task/project search and keyboard command execution (navigation, theme/AMOLED toggle, Zen Mode, Pomodoro controls, language switch, JSON backup export).
- Native desktop UX standards: window geometry persistence (`tauri-plugin-window-state`), system tray integration, launch at login (`tauri-plugin-autostart`), global Quick Add hotkey (`Alt+Shift+T`), right-click context menus on tasks and projects, multi-select (`Ctrl/Shift+Click`), Vim-style navigation (`J`/`K`), and Zen Mode (`Shift+F`).
- Native Android & mobile touch UX: 5-slot bottom navigation with overflow drawer, thumb-friendly Quick Add FAB, swipe-to-complete and two-stage swipe-to-schedule/delete gestures with haptics, swipe-dismissible bottom sheets, pull-to-refresh, long-press bulk selection, and Android Back button modal stack handling.
- Global `Ctrl+Z` Undo system with 5-second toast notification and offline sync queue reconciliation.
- Task-linked Pomodoro timer with procedural Web Audio API ambient noise generator (*Rain*, *Brown Noise*, *White Noise*, *Muffled Café*).
- Daily habit tracking with streak calculations and productivity analytics featuring a multi-month activity heatmap.
- IndexedDB local storage with deterministic offline mutation queue and optional Supabase Auth, PostgreSQL RLS, and Realtime sync.
- JSON backup export/import (merge or replace), Markdown export, CSV export, and non-intrusive GitHub Releases update checker.
- Vitest unit test suite covering natural-language parsing, Supabase sync mappers, recurrence date math, and backup serialization/validation.
- GitHub Actions workflows for fast PR/push checks (`ci.yml`: typecheck, ESLint, Vitest, frontend build, `cargo check`) and tagged multi-platform release builds (`build.yml`).
