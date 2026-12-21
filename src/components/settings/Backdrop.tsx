import { useEffect, useState } from 'react'
import { Check, ImagePlus } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { configure, useMobile } from '@/stores/mobile'
import { useSyncStore } from '@/stores/useSyncStore'
import { readFiles, saveFiles } from '@/lib/idb-storage'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useDeviceAppearance } from '@/lib/android'

const backgrounds = ['plain', 'spring', 'autumn', 'city', 'photo'] as const
const pictureKey = 'wallpaper'
export function useBackdrop(owner: string | null) {
  const backdrop = useSettingsStore((s) => s.cloud.mobile.backdrop)
  const updated = useSettingsStore((s) => s.cloud.mobile.pictureVersion)
  useEffect(() => {
    if (!owner || backdrop === 'plain') return
    const root = document.documentElement
    let live = true,
      url = ''
    if (backdrop === 'photo') {
      void readFiles('appearance:' + owner, pictureKey)
        .then(([file]) => {
          if (!live || !file) return
          url = URL.createObjectURL(file.blob)
          root.style.setProperty('--local-picture', 'url(' + url + ')')
          root.dataset.scene = 'photo'
        })
        .catch(() => {})
    } else root.dataset.scene = backdrop
    return () => {
      live = false
      delete root.dataset.scene
      root.style.removeProperty('--local-picture')
      if (url) URL.revokeObjectURL(url)
    }
  }, [owner, backdrop, updated])
}

export function Backdrop({ section }: { section?: 'icon' | 'theme' }) {
  const { m, t } = useTranslation()
  const owner = useSyncStore((s) => s.user?.id ?? 'local')
  const p = useMobile()
  const { accent, icon } = useDeviceAppearance()
  const [failed, fail] = useState(false)
  async function choose(file: File) {
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8388608)
        throw Error()
      await saveFiles('appearance:' + owner, pictureKey, [{ blob: file, name: 'background' }])
      if ((useSyncStore.getState().user?.id ?? 'local') === owner)
        configure({ backdrop: 'photo', pictureVersion: Date.now() })
      fail(false)
    } catch {
      fail(true)
    }
  }
  return (
    <section className="prefs card-stack">
      {section !== 'icon' && (
        <>
          <div className="mb-3 font-medium">{m('backdrop')}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {backgrounds.slice(0, 4).map((value) => (
              <button
                key={value}
                className="overflow-hidden rounded-xl border border-border text-left"
                aria-pressed={p.backdrop === value}
                onClick={() => configure({ backdrop: value })}
              >
                <span data-scene={value} className="scene-preview block h-14" />
                <span className="flex items-center gap-1 p-2 text-xs">
                  {p.backdrop === value && <Check size={14} className="text-primary" />}
                  {m(value)}
                </span>
              </button>
            ))}
          </div>
          <label className="pill mt-2 cursor-pointer">
            <ImagePlus size={15} />
            {m('photo')} · {m('localFile')}
            <input
              type="file"
              className="sr-only"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void choose(file)
                e.target.value = ''
              }}
            />
          </label>
          {p.backdrop === 'photo' && (
            <button
              className="pill mt-2"
              onClick={async () => {
                await saveFiles('appearance:' + owner, pictureKey, [])
                configure({ backdrop: 'plain' })
              }}
            >
              {t.common.delete}
            </button>
          )}
          {failed && <p role="alert">{t.settings.dataTab.importError} · 8 MB</p>}
          {accent && (
            <button
              className="pill mt-2"
              aria-pressed={p.systemAccent}
              onClick={() => configure({ systemAccent: !p.systemAccent })}
            >
              <span className="size-4 rounded-full" style={{ background: accent }} />
              Android · {t.settings.appearance.accentColor}
            </button>
          )}
        </>
      )}
      {section !== 'theme' && (icon || section === 'icon') && (
        <>
          <h3>{m('appIcon')}</h3>
          <div className="flex gap-2">
            {(['Default', 'Mint', 'Dusk'] as const).map((id) => (
              <button
                className="pill"
                aria-label={id}
                disabled={!icon}
                aria-pressed={(icon ?? 'Default') === id}
                key={id}
                onClick={() => window.TmsgNative?.postMessage(JSON.stringify({ op: 'icon', id }))}
              >
                {id === 'Default' ? (
                  <img className="size-10 rounded-xl" alt="" src="/app-logo.png" />
                ) : (
                  <span
                    className="grid size-10 place-items-center rounded-xl"
                    style={{
                      background: id === 'Mint' ? '#00e4c0' : '#5743b9',
                      color: id === 'Mint' ? '#171e46' : 'white',
                    }}
                  >
                    <Check size={25} strokeWidth={4} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
