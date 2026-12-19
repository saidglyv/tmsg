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
        `<uses-permission android:name="${perm}" />\n    <application`
      )
      changed = true
      console.log(`[configure-android] Added permission: ${perm}`)
    }
  }

  if (changed) {
    writeResource(manifestPath, xml)
  } else {
    console.log('[configure-android] AndroidManifest.xml permissions already configured.')
  }
}

// Tauri 2 generates values/themes.xml and values-night/themes.xml. Android
// resolves styles by name, so a second definition in styles.xml would conflict.
function findTheme(folder, name) {
  for (const file of ['themes.xml', 'styles.xml']) {
    const target = path.join(resDir, folder, file)
    if (!fs.existsSync(target)) continue
    const xml = fs.readFileSync(target, 'utf8')
    const styles = xml.match(/<style\b[^>]*?(?:\/>|>[\s\S]*?<\/style>)/g) ?? []
    const style = styles.find((value) => value.match(/\bname="([^"]+)"/)?.[1] === name)
    if (style) return { target, xml, style }
  }
}

function writeResource(target, xml) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, xml, 'utf8')
  console.log(`[configure-android] Wrote ${path.relative(rootDir, target)}`)
}

function addStyle(folder, style) {
  const target = path.join(resDir, folder, 'styles.xml')
  const xml = fs.existsSync(target)
    ? fs.readFileSync(target, 'utf8')
    : '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n'
  if (!xml.includes('</resources>')) throw new Error(`Invalid Android resources: ${target}`)
  writeResource(target, xml.replace('</resources>', `    ${style}\n</resources>`))
}

function patchStylesForCutout() {
  const manifest = fs.readFileSync(manifestPath, 'utf8')
  const name = manifest.match(/<application\b[^>]*\bandroid:theme="@style\/([\w.]+)"/)?.[1]
  if (!name) throw new Error(`Missing application theme in ${manifestPath}`)

  if (!findTheme('values', name)) {
    addStyle('values', `<style name="${name}" parent="Theme.Material3.DayNight.NoActionBar" />`)
  }

  for (const folder of ['values', 'values-night']) {
    const base = findTheme(folder, name)
    if (!base) continue
    console.log(`[configure-android] Using ${name} from ${path.relative(rootDir, base.target)}`)
    const existing = findTheme(`${folder}-v28`, name)
    let style = (existing ?? base).style.replace(/\s*\/>$/, '>\n    </style>')
    for (const [key, value] of Object.entries({
      windowLayoutInDisplayCutoutMode: 'shortEdges',
      statusBarColor: '@android:color/transparent',
      navigationBarColor: '@android:color/transparent',
    })) {
      const item = `<item name="android:${key}">${value}</item>`
      const current = new RegExp(`<item name="android:${key}">[^<]*</item>`)
      style = current.test(style)
        ? style.replace(current, item)
        : style.replace(/\s*<\/style>$/, `\n        ${item}\n    </style>`)
    }
    if (existing) {
      writeResource(existing.target, existing.xml.replace(existing.style, style))
    } else {
      addStyle(`${folder}-v28`, style)
    }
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
      const target = path.join(dstFolder, file)
      fs.copyFileSync(path.join(srcFolder, file), target)
      console.log(`[configure-android] Copied ${path.relative(rootDir, target)}`)
      copied += 1
    }
  }
  console.log(`[configure-android] Copied ${copied} Android icon & resource files.`)
}

patchManifest()
patchStylesForCutout()
copyAndroidIcons()
