# Changelog

All notable changes to `tmsg` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
