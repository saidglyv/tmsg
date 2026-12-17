import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_COLORS, PROJECT_ICONS, getProjectIconList } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useTaskStore } from '@/stores/useTaskStore'
import type { Project, ProjectIconName } from '@/types'

interface ProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project | null
}

export function ProjectDialog({ open, onOpenChange, project }: ProjectDialogProps) {
  const { t } = useTranslation()
  const addProject = useTaskStore((s) => s.addProject)
  const updateProject = useTaskStore((s) => s.updateProject)
  const setActiveView = useTaskStore((s) => s.setActiveView)

  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(PROJECT_COLORS[0])
  const [icon, setIcon] = useState<ProjectIconName>('folder')

  const iconList = useMemo(() => getProjectIconList(t), [t])

  useEffect(() => {
    if (!open) return
    if (project) {
      setName(project.name)
      setColor(project.color)
      setIcon(project.icon)
    } else {
      setName('')
      setColor(PROJECT_COLORS[0])
      setIcon('folder')
    }
  }, [open, project])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    if (project) {
      updateProject(project.id, { name: trimmed, color, icon })
    } else {
      const created = addProject({ name: trimmed, color, icon })
      setActiveView({ type: 'project', id: created.id })
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {project ? t.projects.editProjectTitle : t.projects.newProjectTitle}
          </DialogTitle>
          <DialogDescription>{t.projects.dialogDesc}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="project-name" className="text-xs font-medium text-muted-foreground">
              {t.projects.nameLabel}
            </label>
            <Input
              id="project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.projects.namePlaceholder}
              autoFocus
              maxLength={40}
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t.projects.colorLabel}
            </span>
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={swatch}
                  className={cn(
                    'h-7 w-7 rounded-full transition-transform hover:scale-110',
                    color === swatch && 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t.projects.iconLabel}
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {iconList.map((item) => {
                const IconComp = PROJECT_ICONS[item.name]
                const selected = icon === item.name
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setIcon(item.name)}
                    title={item.label}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-lg border transition-colors',
                      selected
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border/70 bg-transparent text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    <IconComp className="h-4 w-4" style={selected ? { color } : undefined} />
                  </button>
                )
              })}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              {project ? t.common.save : t.common.create}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
