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
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.READ_CALENDAR',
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
      xml = xml.replace(/<application\b/, `<uses-permission android:name="${perm}" />\n    <application`)
      changed = true
      console.log(`[configure-android] Added permission: ${perm}`)
    }
  }

  for (const [element, key, value] of [
    ['application', 'hardwareAccelerated', 'true'],
    ['activity', 'windowSoftInputMode', 'adjustResize'],
  ]) {
    xml = xml.replace(new RegExp('<' + element + '\\b[^>]*>'), (tag) => {
      const attribute = 'android:' + key + '="' + value + '"'
      if (tag.includes(attribute)) return tag
      changed = true
      return tag.includes('android:' + key + '=')
        ? tag.replace(new RegExp('android:' + key + '="[^"]*"'), attribute)
        : tag.replace('<' + element, '<' + element + ' ' + attribute)
    })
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

function installMobileLayer() {
  const src = path.join(rootDir, 'src-tauri/android/MainActivity.kt')
  if (!fs.existsSync(src)) return
  const dest = path.join(androidMainDir, 'java/com/saidglyv/tmsg/MainActivity.kt')
  writeResource(dest, fs.readFileSync(src, 'utf8'))
  const test = path.join(path.dirname(src), 'BackExitTest.kt')
  if (fs.existsSync(test)) {
    const target = path.join(androidMainDir, '../test/java/com/saidglyv/tmsg/BackExitTest.kt')
    writeResource(target, fs.readFileSync(test, 'utf8'))
  }
  const widgets = [
    'TasksWidget',
    'QuickWidget',
    'HabitWidget',
    'EventWidget',
    'FocusWidget',
    'MatrixWidget',
    'WeekWidget',
    'StatsWidget',
    'StartFocusWidget',
    'FocusListsWidget',
    'DailyHabitsWidget',
    'PlannerWidget',
    'MonthWidget',
    'TimelineWidget',
    'ScheduleWidget',
    'HeatWidget',
  ]
  let xml = fs.readFileSync(manifestPath, 'utf8')
  if (!xml.includes('android.speech.action.RECOGNIZE_SPEECH')) {
    xml = xml.replace(
      '<application',
      '<queries><intent><action android:name="android.speech.action.RECOGNIZE_SPEECH"/></intent></queries>\n    <application'
    )
    writeResource(manifestPath, xml)
  }
  const receivers = widgets.flatMap((name, i) =>
    xml.includes('android:name=".' + name + '"')
      ? []
      : [
          `<receiver android:name=".${name}" android:label="@string/widget_${i}" android:exported="false">
        <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE"/></intent-filter>
        <meta-data android:name="android.appwidget.provider" android:resource="@xml/tmsg_widget"/>
    </receiver>`,
        ]
  )
  if (!xml.includes('.ReminderReceiver'))
    receivers.unshift(`<receiver android:name=".ReminderReceiver" android:exported="false">
        <intent-filter><action android:name="android.intent.action.BOOT_COMPLETED"/></intent-filter>
    </receiver>`)
  if (receivers.length) {
    xml = xml.replace('</application>', receivers.join('\n    ') + '\n    </application>')
    writeResource(manifestPath, xml)
  }
  if (!xml.includes('.LauncherDefault')) {
    const launcher = xml.match(
      /<intent-filter>\s*<action android:name="android.intent.action.MAIN"[\s\S]*?<\/intent-filter>/
    )?.[0]
    if (launcher) {
      const aliases = ['Default', 'Mint', 'Dusk']
        .map((name, i) => {
          const icon = i === 0 ? '@mipmap/ic_launcher' : '@drawable/launcher_' + name.toLowerCase()
          if (i !== 0) {
            writeResource(
              path.join(resDir, 'drawable', 'launcher_' + name.toLowerCase() + '.xml'),
              `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
 <path android:fillColor="${i === 1 ? '#00e4c0' : '#5743b9'}" android:pathData="M0,0h108v108h-108z"/>
 <path android:fillColor="${i === 1 ? '#171e46' : '#ffffff'}" android:pathData="M23,55l9,-9 15,15 29,-29 9,9 -38,38z"/>
 </vector>`
            )
          }
          return `<activity-alias android:name=".Launcher${name}" android:label="@string/app_name" android:icon="${icon}" android:targetActivity=".MainActivity" android:enabled="${i === 0}" android:exported="true">${launcher}</activity-alias>`
        })
        .join('\n')
      xml = xml.replace(launcher, '').replace('</activity>', '</activity>\n' + aliases)
      writeResource(manifestPath, xml)
    }
  }
  const names = {
    values: ['Tasks', 'Quick entry', 'Habits', 'Countdown'],
    ru: ['Задачи', 'Быстрый ввод', 'Привычки', 'Отсчёт'],
    tr: ['Görevler', 'Hızlı ekle', 'Alışkanlıklar', 'Geri sayım'],
    az: ['Tapşırıqlar', 'Tez giriş', 'Vərdişlər', 'Geri sayım'],
    es: ['Tareas', 'Añadir', 'Hábitos', 'Cuenta atrás'],
    fr: ['Tâches', 'Ajout rapide', 'Habitudes', 'Compte à rebours'],
    de: ['Aufgaben', 'Schnelleingabe', 'Gewohnheiten', 'Countdown'],
  }
  if (xml.includes('.LauncherDefault') && !xml.includes('android.intent.action.PROCESS_TEXT')) {
    xml = xml
      .replace(
        '</activity>',
        `<intent-filter>
          <action android:name="android.intent.action.PROCESS_TEXT"/>
          <category android:name="android.intent.category.DEFAULT"/>
          <data android:mimeType="text/plain"/>
        </intent-filter>
        </activity>`
      )
      .replaceAll(
        '</activity-alias>',
        '<meta-data android:name="android.app.shortcuts" android:resource="@xml/tmsg_shortcuts"/></activity-alias>'
      )
    writeResource(manifestPath, xml)
  }
  writeResource(
    path.join(resDir, 'xml/tmsg_shortcuts.xml'),
    `<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
 <shortcut android:shortcutId="new-task" android:shortcutShortLabel="@string/widget_1" android:icon="@mipmap/ic_launcher">
 <intent android:action="com.saidglyv.tmsg.ADD" android:targetPackage="com.saidglyv.tmsg" android:targetClass="com.saidglyv.tmsg.MainActivity"/>
 </shortcut></shortcuts>`
  )
  const moreWidgets = {
    values: ['Focus', 'Matrix', 'Week', 'Statistics'],
    ru: ['Фокус', 'Матрица', 'Неделя', 'Статистика'],
    tr: ['Odak', 'Matris', 'Hafta', 'İstatistik'],
    az: ['Fokus', 'Matris', 'Həftə', 'Statistika'],
    es: ['Concentración', 'Matriz', 'Semana', 'Estadísticas'],
    fr: ['Concentration', 'Matrice', 'Semaine', 'Statistiques'],
    de: ['Fokus', 'Matrix', 'Woche', 'Statistik'],
  }
  const additional = {
    values: [
      'Start focus',
      'Focus by project',
      'Habits today',
      'Planning assistant',
      'Month',
      'Timeline',
      'Schedule',
    ],
    ru: [
      'Начать фокус',
      'Фокус по спискам',
      'Привычки сегодня',
      'Помощник планирования',
      'Месяц',
      'Шкала времени',
      'Расписание',
    ],
    tr: [
      'Odaklan',
      'Projeye göre odak',
      'Bugünün alışkanlıkları',
      'Planlama asistanı',
      'Ay',
      'Zaman çizelgesi',
      'Program',
    ],
    az: [
      'Fokusu başlat',
      'Layihə üzrə fokus',
      'Bu günün vərdişləri',
      'Planlama köməkçisi',
      'Ay',
      'Vaxt xətti',
      'Cədvəl',
    ],
    es: [
      'Iniciar enfoque',
      'Tiempo por proyecto',
      'Hábitos de hoy',
      'Asistente de planificación',
      'Mes',
      'Cronología',
      'Horario',
    ],
    fr: [
      'Démarrer le focus',
      'Focus par projet',
      'Habitudes du jour',
      'Assistant de planification',
      'Mois',
      'Chronologie',
      'Planning',
    ],
    de: [
      'Fokus starten',
      'Fokus pro Liste',
      'Gewohnheiten heute',
      'Planungsassistent',
      'Monat',
      'Zeitleiste',
      'Zeitplan',
    ],
  }
  const heatLabel = {
    values: 'Habit calendar',
    ru: 'Календарь привычек',
    az: 'Vərdiş təqvimi',
    tr: 'Alışkanlık takvimi',
    de: 'Gewohnheitskalender',
    fr: 'Calendrier des habitudes',
    es: 'Calendario de hábitos',
  }
  const exportError = {
    values: 'Cannot save file',
    ru: 'Не удалось сохранить файл',
    az: 'Fayl saxlanmadı',
    tr: 'Dosya kaydedilemedi',
    es: 'Error al guardar el archivo',
    fr: 'Échec de l’enregistrement',
    de: 'Speichern fehlgeschlagen',
  }
  for (const [lang, labels] of Object.entries(names)) {
    writeResource(
      path.join(resDir, lang === 'values' ? 'values' : 'values-' + lang, 'tmsg_widgets.xml'),
      '<resources><string name="export_error">' +
        exportError[lang] +
        '</string>' +
        [...labels, ...moreWidgets[lang], ...additional[lang], heatLabel[lang]]
          .map((s, i) => `<string name="widget_${i}">tmsg · ${s}</string>`)
          .join('') +
        '</resources>'
    )
  }
  writeResource(
    path.join(resDir, 'xml/tmsg_widget.xml'),
    `<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android" android:minWidth="160dp" android:minHeight="145dp" android:updatePeriodMillis="1800000" android:resizeMode="horizontal|vertical" android:initialLayout="@layout/workspace_widget" android:widgetCategory="home_screen"/>`
  )
  writeResource(
    path.join(resDir, 'layout/workspace_widget.xml'),
    `<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android" android:id="@+id/widget" android:layout_width="match_parent" android:layout_height="match_parent" android:background="@drawable/widget_panel" android:orientation="vertical" android:padding="14dp">
 <TextView android:id="@+id/heading" android:layout_width="match_parent" android:layout_height="wrap_content" android:textColor="#30ebd1" android:textStyle="bold" android:textSize="14sp" android:text="tmsg"/>
 <TextView android:id="@+id/rows" android:layout_width="match_parent" android:layout_height="wrap_content" android:textColor="#ffffff" android:layout_marginTop="6dp" android:textSize="15sp"/>
 </LinearLayout>`
  )
  writeResource(
    path.join(resDir, 'drawable/widget_panel.xml'),
    '<shape xmlns:android="http://schemas.android.com/apk/res/android"><solid android:color="#181D46"/><corners android:radius="20dp"/></shape>'
  )
  writeResource(
    path.join(resDir, 'drawable/ic_status.xml'),
    '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:fillColor="#FFFFFFFF" android:pathData="M3,11 L6,8 L10,12 L19,3 L22,6 L10,18 Z M3,20 H21 V22 H3 Z"/></vector>'
  )
  const raw = path.join(resDir, 'raw')
  fs.mkdirSync(raw, { recursive: true })
  const rate = 24000
  for (const [i, freqs] of [
    [523, 784],
    [784, 1175, 988],
    [392, 523],
    [660, 880, 1320],
  ].entries()) {
    const wav = Buffer.alloc(44 + rate * 2)
    wav.write('RIFF')
    wav.writeUInt32LE(wav.length - 8, 4)
    wav.write('WAVEfmt ', 8)
    wav.writeUInt32LE(16, 16)
    wav.writeUInt16LE(1, 20)
    wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(rate, 24)
    wav.writeUInt32LE(rate * 2, 28)
    wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34)
    wav.write('data', 36)
    wav.writeUInt32LE(rate * 2, 40)
    for (let n = 0; n < rate; n++) {
      const sample = freqs.reduce((sum, f, j) => {
        const t = n / rate - j * 0.12
        return t < 0
          ? sum
          : sum + Math.sin(2 * Math.PI * f * t) * Math.min(1, t * 100) * Math.exp(-9 * t)
      }, 0)
      wav.writeInt16LE(Math.round(sample * 12000), 44 + n * 2)
    }
    fs.writeFileSync(path.join(raw, 'signal' + (i + 1) + '.wav'), wav)
  }
}
patchManifest()
installMobileLayer()
patchStylesForCutout()
copyAndroidIcons()
