import { create } from 'zustand'
import type { ActiveView, AppSection, TaskLayoutMode } from '@/types'

interface UiState {
  pendingDeletion: { count: number; confirm: () => void } | null
  activeView: ActiveView
  taskLayoutMode: TaskLayoutMode
  selectedTaskId: string | null
  selectedTaskIds: string[]
  lastSelectedAnchorId: string | null
  activeSection: AppSection
  isSearchOpen: boolean
  isSidebarOpen: boolean
  isZenMode: boolean
  isMobileQuickAddOpen: boolean
  isMobileMoreOpen: boolean
  toggleTaskSelection: (
    id: string,
    orderedVisibleIds?: string[],
    shiftKey?: boolean
  ) => void
  selectAllTasks: (ids: string[]) => void
  clearTaskSelection: () => void
  setActiveView: (view: ActiveView) => void
  setTaskLayoutMode: (mode: TaskLayoutMode) => void
  selectTask: (id: string | null) => void
  setActiveSection: (section: AppSection) => void
  setSearchOpen: (open: boolean) => void
  setSidebarOpen: (open: boolean) => void
  setZenMode: (zen: boolean) => void
  toggleZenMode: () => void
  setMobileQuickAddOpen: (open: boolean) => void
  setMobileMoreOpen: (open: boolean) => void
  resetWorkspaceUi: () => void
}

export const useUiStore = create<UiState>()((set, _get, store) => ({
  pendingDeletion: null,
  activeView: { type: 'smart', id: 'today' },
  taskLayoutMode: 'list',
  selectedTaskId: null,
  selectedTaskIds: [],
  lastSelectedAnchorId: null,
  activeSection: 'tasks',
  isSearchOpen: false,
  isSidebarOpen: false,
  isZenMode: false,
  isMobileQuickAddOpen: false,
  isMobileMoreOpen: false,

  toggleTaskSelection: (id, orderedVisibleIds, shiftKey) => {
    set((state) => {
      const current = new Set(state.selectedTaskIds)
      const anchor = state.lastSelectedAnchorId

      if (
        shiftKey &&
        anchor &&
        orderedVisibleIds &&
        orderedVisibleIds.includes(anchor) &&
        orderedVisibleIds.includes(id)
      ) {
        const startIdx = orderedVisibleIds.indexOf(anchor)
        const endIdx = orderedVisibleIds.indexOf(id)
        const [from, to] =
          startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx]
        for (let i = from; i <= to; i += 1) {
          current.add(orderedVisibleIds[i])
        }
        return {
          selectedTaskIds: Array.from(current),
          lastSelectedAnchorId: id,
        }
      }

      if (current.has(id)) {
        current.delete(id)
      } else {
        current.add(id)
      }

      return {
        selectedTaskIds: Array.from(current),
        lastSelectedAnchorId: id,
      }
    })
  },

  selectAllTasks: (ids) =>
    set({
      selectedTaskIds: Array.from(new Set(ids)),
      lastSelectedAnchorId: ids[ids.length - 1] ?? null,
    }),

  clearTaskSelection: () =>
    set({
      selectedTaskIds: [],
      lastSelectedAnchorId: null,
    }),

  setActiveView: (view) =>
    set({
      activeView: view,
      activeSection: 'tasks',
      isSidebarOpen: false,
      isMobileMoreOpen: false,
      selectedTaskIds: [],
      lastSelectedAnchorId: null,
    }),
  setTaskLayoutMode: (taskLayoutMode) => set({ taskLayoutMode }),
  selectTask: (id) => set({ selectedTaskId: id }),
  setActiveSection: (section) =>
    set({
      activeSection: section,
      isSidebarOpen: false,
      isMobileMoreOpen: false,
      selectedTaskIds: [],
      lastSelectedAnchorId: null,
    }),
  setSearchOpen: (open) => set({ isSearchOpen: open }),
  setSidebarOpen: (open) => set({ isSidebarOpen: open }),
  setZenMode: (isZenMode) => set({ isZenMode }),
  toggleZenMode: () => set((state) => ({ isZenMode: !state.isZenMode })),
  setMobileQuickAddOpen: (isMobileQuickAddOpen) => set({ isMobileQuickAddOpen }),
  setMobileMoreOpen: (isMobileMoreOpen) => set({ isMobileMoreOpen }),
  resetWorkspaceUi: () => set(store.getInitialState()),
}))
