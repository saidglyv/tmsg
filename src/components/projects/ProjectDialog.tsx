import { configure, useMobile } from '@/stores/mobile'
import { useUiStore } from '@/stores/useUiStore'
import { useTaskStore } from '@/stores/useTaskStore'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ResponsiveModal } from '@/components/ui/responsive-modal'
import { useTranslation } from '@/i18n/useTranslation'
import { PROJECT_COLORS, PROJECT_ICONS, getProjectIconList } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { Project, ProjectIconName } from '@/types'

interface ProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project | null
}

function ProjectForm({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t, m } = useTranslation()
  const prefs = useMobile()
  const [folder, setFolder] = useState(project ? (prefs.projects[project.id] ?? '') : '')
  const [pin, setPin] = useState(project ? prefs.pins.includes(project.id) : false)
  const [layout, setLayout] = useState(project ? (prefs.layouts[project.id] ?? 'list') : 'list')
  const addProject = useTaskStore((s) => s.addProject)
  const updateProject = useTaskStore((s) => s.updateProject)
  const setActiveView = useUiStore((s) => s.setActiveView)

  const [name, setName] = useState(() => project?.name ?? '')
  const [color, setColor] = useState<string>(() => project?.color ?? PROJECT_COLORS[0])
  const [icon, setIcon] = useState<ProjectIconName>(() => project?.icon ?? 'folder')

  const iconList = useMemo(() => getProjectIconList(t), [t])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return

    const details = { name: trimmed, color, icon }
    const id = project?.id ?? addProject(details).id
    if (project) updateProject(id, details)
    configure({
      projects: { ...prefs.projects, [id]: folder.trim() },
      layouts: { ...prefs.layouts, [id]: layout },
      pins: pin ? [...new Set([...prefs.pins, id])] : prefs.pins.filter((x) => x !== id),
    })
    const ui = useUiStore.getState()
    if (!project) setActiveView({ type: 'project', id })
    else if (ui.activeView.type === 'project' && ui.activeView.id === id) ui.setTaskLayoutMode(layout)
    onClose()
  }

  return (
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
        <span className="text-xs font-medium text-muted-foreground">{t.projects.colorLabel}</span>
        <div className="flex flex-wrap gap-2">
          <input
            type="color"
            className="h-7 w-8 cursor-pointer rounded bg-transparent"
            aria-label={t.projects.colorLabel}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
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
        <span className="text-xs font-medium text-muted-foreground">{t.projects.iconLabel}</span>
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

      <div className="prefs">
        <label className="pref-row">
          {m('folder')}
          <input
            list="existing-folders"
            maxLength={60}
            value={folder}
            placeholder={t.common.none}
            onChange={(e) => setFolder(e.target.value)}
          />
        </label>
        <datalist id="existing-folders">
          {[...new Set(Object.values(prefs.projects).filter(Boolean))].map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
        <label className="pref-row">
          {t.settings.general.startupView}
          <select value={layout} onChange={(e) => setLayout(e.target.value as typeof layout)}>
            <option value="list">{t.tasks.listView}</option>
            <option value="kanban">{t.tasks.kanbanView}</option>
            <option value="timeline">{m('timeline')}</option>
          </select>
        </label>
        <label className="pref-row">
          {m('pin')}
          <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} />
        </label>
      </div>
      <DialogFooter className="pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t.common.cancel}
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          {project ? t.common.save : t.common.create}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function ProjectDialog({ open, onOpenChange, project }: ProjectDialogProps) {
  const { t } = useTranslation()

  return (
    <ResponsiveModal
      desktopClassName="max-h-[90dvh] overflow-y-auto"
      open={open}
      onOpenChange={onOpenChange}
      title={project ? t.projects.editProjectTitle : t.projects.newProjectTitle}
      description={t.projects.dialogDesc}
    >
      {open && (
        <ProjectForm key={project?.id ?? 'new'} project={project} onClose={() => onOpenChange(false)} />
      )}
    </ResponsiveModal>
  )
}
