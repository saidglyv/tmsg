import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tmsg-android-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const script = path.join(root, 'scripts/configure-android.mjs')
  fs.mkdirSync(path.dirname(script))
  fs.copyFileSync(new URL('./configure-android.mjs', import.meta.url), script)
  const main = path.join(root, 'src-tauri/gen/android/app/src/main')
  fs.mkdirSync(main, { recursive: true })
  fs.writeFileSync(
    path.join(main, 'AndroidManifest.xml'),
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:theme="@style/Theme.example" />
</manifest>`
  )
  return {
    root,
    main,
    run: () => execFileSync(process.execPath, [script], { encoding: 'utf8' }),
    read: (file) => fs.readFileSync(path.join(main, 'res', file), 'utf8'),
    write: (file, xml) => {
      const target = path.join(main, 'res', file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, xml)
    },
  }
}

test('patches the manifest theme for day and night without duplicating items', (t) => {
  const { run, read, write } = fixture(t)
  for (const folder of ['values', 'values-night']) {
    write(
      `${folder}/themes.xml`,
      `<resources>
      <style name="Other" parent="OtherTheme" />
      <style name="Theme.example" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:statusBarColor">@color/old</item>
        <item name="custom">${folder}</item>
      </style>
    </resources>`
    )
  }
  const log = run()
  const day = read('values-v28/styles.xml')
  assert.match(log, /AndroidManifest\.xml/)
  assert.match(log, /values-night-v28[\\/]styles\.xml/)
  assert.match(day, /name="Theme.example" parent="Theme.Material3.DayNight.NoActionBar"/)
  assert.match(day, /windowLayoutInDisplayCutoutMode">shortEdges/)
  assert.match(day, /navigationBarColor">@android:color\/transparent/)
  assert.doesNotMatch(day, /OtherTheme|@color\/old/)
  assert.match(read('values-night-v28/styles.xml'), />values-night<\/item>/)
  run()
  assert.equal(read('values-v28/styles.xml'), day)
})

test('accepts a legacy styles.xml and creates missing base resources', (t) => {
  const { run, read } = fixture(t)
  run()
  assert.match(read('values/styles.xml'), /Theme.example/)
  assert.match(read('values-v28/styles.xml'), /shortEdges/)
  const legacy = fixture(t)
  legacy.write(
    'values/styles.xml',
    '<resources><style name="Theme.example" parent="Legacy" /></resources>'
  )
  legacy.run()
  assert.match(legacy.read('values-v28/styles.xml'), /parent="Legacy"/)
})

test('installs the native mobile layer only once on a fresh Tauri project', (t) => {
  const { root, main, run, read } = fixture(t)
  const template = path.join(root, 'src-tauri/android/MainActivity.kt')
  fs.mkdirSync(path.dirname(template), { recursive: true })
  fs.copyFileSync(new URL('../src-tauri/android/MainActivity.kt', import.meta.url), template)
  const manifest = path.join(main, 'AndroidManifest.xml')
  fs.writeFileSync(
    manifest,
    fs
      .readFileSync(manifest, 'utf8')
      .replace(
        ' />',
        '><activity android:name=".MainActivity"><intent-filter><action android:name="android.intent.action.MAIN" /></intent-filter></activity></application>'
      )
  )
  run()
  const before = fs.readFileSync(manifest, 'utf8')
  run()
  assert.equal(fs.readFileSync(manifest, 'utf8'), before)
  assert.equal((before.match(/<receiver /g) ?? []).length, 17)
  assert.match(before, /READ_CALENDAR/)
  assert.match(before, /android:hardwareAccelerated="true"/)
  assert.match(before, /android:windowSoftInputMode="adjustResize"/)
  assert.match(read('values-de/tmsg_widgets.xml'), /Zeitplan/)
  assert.equal((before.match(/android\.speech\.action\.RECOGNIZE_SPEECH/g) ?? []).length, 1)
  assert.match(before, /RECEIVE_BOOT_COMPLETED/)
  assert.equal((before.match(/<activity-alias /g) ?? []).length, 3)
  assert.equal((before.match(/action.PROCESS_TEXT/g) ?? []).length, 1)
  assert.match(read('xml/tmsg_shortcuts.xml'), /new-task/)
  assert.match(read('values-ru/tmsg_widgets.xml'), /Отсчёт/)
  assert.match(read('xml/tmsg_widget.xml'), /workspace_widget/)
  assert.equal(read('raw/signal4.wav').slice(0, 4), 'RIFF')
  assert.equal(
    fs.readFileSync(path.join(main, 'java/com/saidglyv/tmsg/MainActivity.kt'), 'utf8'),
    fs.readFileSync(template, 'utf8')
  )
})
