import { create } from 'zustand'
import type { Project, Task } from '@/types'

export type ContextMenuTarget =
  | {
      kind: 'task'
      task: Task
      x: number
      y: number
    }
  | {
      kind: 'project'
      project: Project
      x: number
      y: number
      onEdit: (project: Project) => void
      onDelete: (project: Project) => void
    }

interface ContextMenuState {
  target: ContextMenuTarget | null
  openTaskMenu: (task: Task, x: number, y: number) => void
  openProjectMenu: (
    project: Project,
    x: number,
    y: number,
    handlers: { onEdit: (project: Project) => void; onDelete: (project: Project) => void }
  ) => void
  closeMenu: () => void
}

export const useContextMenuStore = create<ContextMenuState>()((set) => ({
  target: null,
  openTaskMenu: (task, x, y) => set({ target: { kind: 'task', task, x, y } }),
  openProjectMenu: (project, x, y, handlers) =>
    set({
      target: {
        kind: 'project',
        project,
        x,
        y,
        onEdit: handlers.onEdit,
        onDelete: handlers.onDelete,
      },
    }),
  closeMenu: () => set({ target: null }),
}))
