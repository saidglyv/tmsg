import { useConfirmation } from '@/lib/confirmation'
import { createFileBackup, restoreFileBackup } from '@/lib/attachment-backup'
import { getTodayISO } from '@/lib/date-utils'
import { useSyncStore } from '@/stores/useSyncStore'
import { CalendarFiles } from './CalendarFiles'
import { useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useTranslation } from '@/i18n/useTranslation'
import {
  exportFullJsonBackup,
  exportTasksCsv,
  exportTasksMarkdown,
  triggerFileDownload,
} from '@/lib/backup-utils'
import { syncEngine } from '@/lib/sync-engine'
import { clearUpdateCache } from '@/lib/update-checker'
import { useSettingsStore } from '@/stores/useSettingsStore'

export function DataSettings() {
  const ask = useConfirmation()
  const { t, m } = useTranslation()
  const [withFiles, includeFiles] = useState(false)
  const [busy, lock] = useState(false)
  async function saveBackup() {
    if (!withFiles) return exportFullJsonBackup()
    lock(true)
    try {
      triggerFileDownload(
        'tmsg-backup-' + getTodayISO() + '.json',
        await createFileBackup(),
        'application/json;charset=utf-8'
      )
    } catch {
      setBackupMessage(t.settings.dataTab.exportError)
    } finally {
      lock(false)
    }
  }
  const resetFactorySettings = useSettingsStore((s) => s.resetFactorySettings)

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge')
  const [backupMessage, setBackupMessage] = useState<string | null>(null)
  const [confirmingFactoryReset, setConfirmingFactoryReset] = useState(false)
  const [confirmingFullWipe, setConfirmingFullWipe] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const owner = useSyncStore.getState().user?.id
    if (importMode === 'replace' && !(await ask(t.settings.dataTab.importModeReplace, file.name))) {
      e.target.value = ''
      return
    }
    lock(true)
    void file
      .text()
      .then(async (text) => {
        const ok =
          owner === useSyncStore.getState().user?.id && (await restoreFileBackup(text, importMode))
        setBackupMessage(ok ? t.settings.dataTab.importSuccess : t.settings.dataTab.importError)
      })
      .catch(() => setBackupMessage(t.settings.dataTab.importError))
      .finally(() => {
        lock(false)
        if (fileInputRef.current) fileInputRef.current.value = ''
      })
  }

  return (
    <div className="space-y-5">
      <CalendarFiles />
      <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-4">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t.settings.dataTab.backupsTitle}
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {t.settings.dataTab.backupsDesc}
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={withFiles}
            onChange={(e) => includeFiles(e.target.checked)}
          />
          JSON + {m('attachment')} · {m('localFile')}
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={saveBackup}
            className="gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t.settings.dataTab.exportJson}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={exportTasksMarkdown}
            className="gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t.settings.dataTab.exportMd}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={exportTasksCsv}
            className="gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t.settings.dataTab.exportCsv}
          </Button>
        </div>

        <div className="space-y-2.5 border-t border-border/60 pt-3">
          <span className="block text-xs font-medium text-foreground">
            {t.settings.dataTab.importJsonTitle}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={importMode}
              onValueChange={(v) => setImportMode(v as 'merge' | 'replace')}
            >
              <SelectTrigger className="h-8 w-52 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="merge">{t.settings.dataTab.importModeMerge}</SelectItem>
                <SelectItem value="replace">{t.settings.dataTab.importModeReplace}</SelectItem>
              </SelectContent>
            </Select>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="gap-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              {t.settings.dataTab.importSelectFile}
            </Button>
          </div>

          {backupMessage && <p className="text-xs font-medium text-primary">{backupMessage}</p>}
        </div>
      </div>

      {/* Maintenance & Factory Reset */}
      <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-destructive">
          {t.settings.dataTab.dangerZoneTitle}
        </h3>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              clearUpdateCache()
              setBackupMessage(t.settings.dataTab.clearCacheDone)
            }}
            className="text-xs"
          >
            {t.settings.dataTab.clearCacheBtn}
          </Button>

          {!confirmingFactoryReset ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setConfirmingFullWipe(false)
                setConfirmingFactoryReset(true)
              }}
              className="text-xs text-destructive hover:text-destructive"
            >
              {t.settings.dataTab.resetFactoryBtn}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-destructive">
                {t.settings.dataTab.confirmResetFactory}
              </span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  resetFactorySettings()
                  setConfirmingFactoryReset(false)
                }}
                className="text-xs"
              >
                {t.common.confirm}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmingFactoryReset(false)}
                className="text-xs"
              >
                {t.common.cancel}
              </Button>
            </div>
          )}

          {!confirmingFullWipe ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => {
                setConfirmingFactoryReset(false)
                setConfirmingFullWipe(true)
              }}
              className="text-xs"
            >
              {t.settings.dataTab.wipeWorkspaceBtn}
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-destructive">
                {t.settings.dataTab.confirmWipeWorkspace}
              </span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => {
                  void syncEngine.wipeLocalWorkspace().then((wiped) => {
                    if (!wiped) return
                    setConfirmingFullWipe(false)
                    setBackupMessage(t.settings.dataTab.wipeWorkspaceDone)
                  })
                }}
                className="text-xs"
              >
                {t.common.confirm}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmingFullWipe(false)}
                className="text-xs"
              >
                {t.common.cancel}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
