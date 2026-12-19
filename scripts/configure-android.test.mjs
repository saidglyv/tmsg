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
  fs.writeFileSync(path.join(main, 'AndroidManifest.xml'), `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:theme="@style/Theme.example" />
</manifest>`)
  return {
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
    write(`${folder}/themes.xml`, `<resources>
      <style name="Other" parent="OtherTheme" />
      <style name="Theme.example" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:statusBarColor">@color/old</item>
        <item name="custom">${folder}</item>
      </style>
    </resources>`)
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
  legacy.write('values/styles.xml', '<resources><style name="Theme.example" parent="Legacy" /></resources>')
  legacy.run()
  assert.match(legacy.read('values-v28/styles.xml'), /parent="Legacy"/)
})
