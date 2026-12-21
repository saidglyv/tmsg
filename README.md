# tmsg

tmsg is a task manager for Windows, Linux and Android. It stores your work in IndexedDB on the device. You can use it without an account or connect Supabase to sync between devices.

[Download a release](https://github.com/saidglyv/tmsg/releases/latest) · [Report a bug](https://github.com/saidglyv/tmsg/issues)

## What you can do

- Organize tasks with projects, tags and saved filters. Plan a week in the calendar, move tasks across a Kanban board, or sort them by urgency and importance.
- Add Markdown notes, subtasks, recurring dates and reminders. Try typing `Call the dentist tomorrow at 15:30 #personal !2` in Quick Add.
- Track a habit on selected weekdays, count down to an event, or log time against a task with Pomodoro and the stopwatch.
- On desktop, press `Ctrl+K` to search or `Alt+Shift+T` to capture a task from another app. On Android, swipe a task for actions or add a home screen widget.
- Export a JSON backup from Settings. You can merge it into another workspace or replace the local data.

## Local development

The interface uses React 19, TypeScript, Zustand, Tailwind CSS and Vite. Tauri 2 hosts it on desktop and Android. The native code is written in Rust and Kotlin.

Use Node.js 22 LTS (22.13 or later) and npm. Run commands from the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:1420](http://localhost:1420) and choose **Continue offline**. Stop the dev server before starting a Tauri development build, which uses the same port.

### Desktop

Install stable Rust with rustup and the [Tauri prerequisites for your OS](https://v2.tauri.app/start/prerequisites/). Windows needs the MSVC C++ build tools and WebView2. Linux needs WebKitGTK 4.1 and the desktop libraries listed in [CI](.github/workflows/ci.yml).

```sh
npm run tauri:dev
npm run tauri:build
```

Installers are written to `src-tauri/target/release/bundle/`. To compile a debug executable without packaging, run `npm run tauri:build -- --debug --no-bundle`.

### Android

Install JDK 17, the Android SDK (including platform 37, Build Tools 36 and platform-tools), and the NDK. CI uses NDK 27.2.12479018. Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME` to their installation directories. Add the SDK's `platform-tools` directory to your PATH.

Initialize the generated Gradle project once. For development, connect a device with USB debugging enabled and confirm that it appears in `adb devices`.

```sh
npm run tauri:android:init
npm run tauri:android:dev
```

To build and install a debug APK for an ARM64 phone, stop the dev server and run

```sh
node scripts/configure-android.mjs
npm run tauri:android:build -- --debug --target aarch64 --ci
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

The configuration script copies the Kotlin sources and generates Android resources. Run it again after changing files in `src-tauri/android/`. Use `npm run tauri:android:build` for a release build and follow the [signing guide](docs/android-signing.md) before distributing an APK.

### Optional sync

For a new Supabase project, run [schema.sql](supabase/schema.sql). For an existing 1.0 installation, review the [migration](supabase/migrations/20261219_v1_0_0_to_v1_0_1.sql) first. Copy `.env.example` to `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then restart or rebuild. Vite includes these values in the client, so use only the public client key.

## Checks

```sh
npm run check
npm run build
node --test scripts/configure-android.test.mjs
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --lib --locked --manifest-path src-tauri/Cargo.toml
```

`npm run check` runs TypeScript, ESLint and Vitest. After Android initialization, run `./gradlew :app:compileArm64DebugKotlin :app:testArm64DebugUnitTest` from `src-tauri/gen/android/`. In PowerShell, use `.\gradlew.bat`.

## Source layout

- `src/components/` contains the views and shared controls. `src/i18n/` holds translations.
- `src/stores/` and `src/lib/` handle application state, scheduling, local storage and sync.
- `src-tauri/src/` contains the native application. `src-tauri/android/` contains Android integrations and tests.
- `supabase/` contains the database schema and migrations.

## License

The application is distributed under the [MIT license](LICENSE). Bundled fonts have their own [sources and licenses](public/fonts/SOURCES.txt).
