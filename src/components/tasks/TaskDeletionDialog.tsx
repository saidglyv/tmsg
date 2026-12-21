import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useTranslation } from '@/i18n/useTranslation'
import { useUiStore } from '@/stores/useUiStore'

export function TaskDeletionDialog() {
  const { t, m } = useTranslation()
  const pending = useUiStore((s) => s.pendingDeletion)
  const close = () => useUiStore.setState({ pendingDeletion: null })
  const bulk = (pending?.count ?? 0) > 1

  return (
    <Dialog
      open={!!pending}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{bulk ? t.bulk.deleteSelected : t.tasks.confirmDeleteTaskTitle}</DialogTitle>
          <DialogDescription>
            {bulk
              ? t.bulk.selectedCount.replace('{count}', String(pending?.count))
              : m('trash') + ' · ' + m('restore')}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            {t.common.cancel}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              close()
              pending?.confirm()
            }}
          >
            {t.common.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
