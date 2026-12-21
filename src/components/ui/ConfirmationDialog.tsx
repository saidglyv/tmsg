import { useTranslation } from '@/i18n/useTranslation'
import { usePrompt } from '@/lib/confirmation'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from './dialog'
import { Button } from './button'

export function ConfirmationDialog() {
  const { t } = useTranslation()
  const current = usePrompt((s) => s.current)
  return (
    <Dialog
      open={!!current}
      onOpenChange={(open) => {
        if (!open) current?.finish(false)
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogTitle>{current?.title}</DialogTitle>
        <DialogDescription className="break-words">{current?.item}</DialogDescription>
        <DialogFooter>
          <Button variant="ghost" onClick={() => current?.finish(false)}>
            {t.common.cancel}
          </Button>
          <Button
            variant={current?.destructive ? 'destructive' : 'default'}
            onClick={() => current?.finish(true)}
          >
            {t.common.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
