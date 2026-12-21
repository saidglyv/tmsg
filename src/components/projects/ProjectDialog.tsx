import { Choice, ToggleSwitch } from '@/components/ui/fields'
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
import { Preview, AppearancePicker } from '@/components/ui/AppearancePicker'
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
    else if (ui.activeView.type === 'project' && ui.activeView.id === id)
      ui.setTaskLayoutMode(layout)
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="editor">
      <div className="editor-body">
        <Preview
          icon={PROJECT_ICONS[icon]}
          color={color}
          title={name.trim() || t.projects.newProjectTitle}
          subtitle={folder}
        />
        <div className="setting-group field-group">
          <Input
            id="project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label={t.projects.nameLabel}
            placeholder={t.projects.namePlaceholder}
            maxLength={40}
            required
            autoFocus
          />
          <Input
            value={folder}
            onChange={(e) => setFolder(e.target.value)}
            aria-label={m('folder')}
            placeholder={m('folder')}
            maxLength={60}
          />
        </div>
        {Object.values(prefs.projects).some(Boolean) && (
          <div className="template-strip">
            {[...new Set(Object.values(prefs.projects).filter(Boolean))].map((value) => (
              <button
                type="button"
                key={value}
                className="pill"
                aria-pressed={value === folder}
                onClick={() => setFolder(value)}
              >
                {value}
              </button>
            ))}
          </div>
        )}
        <div className="setting-group">
          <Choice
            label={t.settings.general.startupView}
            value={layout}
            onChange={(next) => setLayout(next as typeof layout)}
            options={[
              ['list', t.tasks.listView],
              ['kanban', t.tasks.kanbanView],
              ['timeline', m('timeline')],
            ]}
          />
          <label className="pref-row">
            {m('pin')}
            <ToggleSwitch checked={pin} onChange={(checked) => setPin(checked)} />
          </label>
        </div>
        <AppearancePicker
          icon={icon}
          icons={PROJECT_ICONS}
          items={iconList}
          color={color}
          chooseIcon={setIcon}
          chooseColor={setColor}
          custom
        />
      </div>
      <DialogFooter className="editor-footer">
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
    >
      {open && (
        <ProjectForm
          key={project?.id ?? 'new'}
          project={project}
          onClose={() => onOpenChange(false)}
        />
      )}
    </ResponsiveModal>
  )
}
