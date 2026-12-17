import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const androidMainDir = path.join(rootDir, 'src-tauri', 'gen', 'android', 'app', 'src', 'main')
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml')
const resDir = path.join(androidMainDir, 'res')
const androidIconsSrc = path.join(rootDir, 'src-tauri', 'icons', 'android')

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.VIBRATE',
]

function patchManifest() {
  if (!fs.existsSync(manifestPath)) {
    console.error(`[configure-android] AndroidManifest.xml not found at: ${manifestPath}`)
    console.error('[configure-android] Run "npx tauri android init" first.')
    process.exit(1)
  }

  let xml = fs.readFileSync(manifestPath, 'utf8')
  let changed = false

  for (const perm of REQUIRED_PERMISSIONS) {
    if (!xml.includes(perm)) {
      xml = xml.replace(
        /<application\b/,
        `    <uses-permission android:name="${perm}" />\n    <application`
      )
      changed = true
      console.log(`[configure-android] Added permission: ${perm}`)
    }
  }

  if (changed) {
    fs.writeFileSync(manifestPath, xml, 'utf8')
  } else {
    console.log('[configure-android] AndroidManifest.xml permissions already configured.')
  }
}

function patchStylesForCutout() {
  const valuesDir = path.join(resDir, 'values')
  const valuesV28Dir = path.join(resDir, 'values-v28')
  const stylesPath = path.join(valuesDir, 'styles.xml')

  if (!fs.existsSync(stylesPath)) {
    console.log('[configure-android] styles.xml not found, skipping cutout style patch.')
    return
  }

  fs.mkdirSync(valuesV28Dir, { recursive: true })
  const v28StylesPath = path.join(valuesV28Dir, 'styles.xml')
  const v28Content = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.tmsg" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`

  const baseStyles = fs.readFileSync(stylesPath, 'utf8')
  const themeMatch = baseStyles.match(/<style\s+name="([^"]+)"\s+parent="([^"]+)"/)
  if (themeMatch) {
    const [, themeName, parentName] = themeMatch
    const tailored = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="${themeName}" parent="${parentName}">
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`
    fs.writeFileSync(v28StylesPath, tailored, 'utf8')
    console.log(
      `[configure-android] Configured display cutout & edge-to-edge theme (${themeName}) in values-v28/styles.xml`
    )
  } else {
    fs.writeFileSync(v28StylesPath, v28Content, 'utf8')
    console.log('[configure-android] Wrote fallback values-v28/styles.xml')
  }
}

function copyAndroidIcons() {
  if (!fs.existsSync(androidIconsSrc)) {
    console.log('[configure-android] src-tauri/icons/android not found, skipping icon copy.')
    return
  }

  const entries = fs.readdirSync(androidIconsSrc, { withFileTypes: true })
  let copied = 0
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (!entry.name.startsWith('mipmap-') && entry.name !== 'values') continue
    const srcFolder = path.join(androidIconsSrc, entry.name)
    const dstFolder = path.join(resDir, entry.name)
    fs.mkdirSync(dstFolder, { recursive: true })
    for (const file of fs.readdirSync(srcFolder)) {
      fs.copyFileSync(path.join(srcFolder, file), path.join(dstFolder, file))
      copied += 1
    }
  }
  console.log(`[configure-android] Copied ${copied} Android icon & resource files.`)
}

patchManifest()
patchStylesForCutout()
copyAndroidIcons()
