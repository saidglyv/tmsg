import { Disclosure } from '@/components/ui/fields'
import { useConfirmation } from '@/lib/confirmation'
import { useEffect, useState } from 'react'
import { Paperclip, Trash2, Download } from 'lucide-react'
import { useTranslation } from '@/i18n/useTranslation'
import { readFiles, saveFiles, type LocalFile } from '@/lib/idb-storage'
import { useSyncStore } from '@/stores/useSyncStore'

function download({ name, blob }: LocalFile) {
  const bridge = window.TmsgNative
  if (bridge) {
    const reader = new FileReader()
    reader.onload = () =>
      bridge.postMessage(
        JSON.stringify({
          op: 'export',
          filename: name,
          mime: 'application/octet-stream',
          base64: String(reader.result).split(',')[1],
        })
      )
    reader.readAsDataURL(blob)
    return
  }
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
}

export function TaskFiles({ id }: { id: string }) {
  const ask = useConfirmation()
  const { m, t } = useTranslation()
  const owner = useSyncStore((s) => s.user?.id ?? 'local')
  const [files, set] = useState<LocalFile[]>([])
  const [error, fail] = useState(false)
  const [busy, lock] = useState(true)
  useEffect(() => {
    let live = true
    readFiles(owner, id)
      .then((rows) => {
        if (live) {
          set(rows)
          lock(false)
        }
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [owner, id])
  async function write(rows: LocalFile[]) {
    if (rows.reduce((n, f) => n + f.blob.size, 0) > 8 * 1024 * 1024) {
      fail(true)
      return
    }
    lock(true)
    try {
      await saveFiles(owner, id, rows)
      set(rows)
      fail(false)
    } catch {
      fail(true)
    } finally {
      lock(false)
    }
  }
  return (
    <Disclosure
      title={
        <>
          {m('attachment')} · {files.length}
        </>
      }
    >
      <label className="pill cursor-pointer">
        <Paperclip size={16} />
        {t.common.add}
        <input
          className="sr-only"
          type="file"
          multiple
          disabled={busy}
          onChange={(e) => {
            const added = Array.from(e.target.files ?? [], (blob) => ({ name: blob.name, blob }))
            e.target.value = ''
            void write([...files, ...added])
          }}
        />
      </label>
      <small className="ml-2 text-muted-foreground">{m('localFile')} · 8 MB</small>
      {error && <p role="alert">{t.settings.dataTab.importError}</p>}
      {files.map((file, i) => (
        <div key={i} className="pref-row">
          <button className="flex min-w-0 items-center gap-2" onClick={() => download(file)}>
            <Download size={15} />
            <span className="truncate">{file.name}</span>
          </button>
          <button
            disabled={busy}
            aria-label={t.common.delete}
            onClick={async () => {
              if (await ask(t.common.delete, file.name)) void write(files.filter((_, n) => n !== i))
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
    </Disclosure>
  )
}
