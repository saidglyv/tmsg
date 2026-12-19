import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { useUiStore } from '@/stores/useUiStore'

export function TaskDeletionDialog() {
  const { t } = useTranslation()
  const pending = useUiStore((s) => s.pendingDeletion)
  if (!pending) return null
  const close = () => useUiStore.setState({ pendingDeletion: null })
  const bulk = pending.count > 1

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{bulk ? t.bulk.deleteSelected : t.tasks.confirmDeleteTaskTitle}</DialogTitle>
          <DialogDescription>
            {bulk ? t.bulk.selectedCount.replace('{count}', String(pending.count)) : t.tasks.confirmDeleteTaskDesc}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>{t.common.cancel}</Button>
          <Button type="button" variant="destructive" onClick={() => {
            close()
            pending.confirm()
          }}>
            {t.common.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
