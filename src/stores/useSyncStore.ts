import { create } from 'zustand'
import { isSupabaseConfigured } from '@/lib/supabase'
import type { AuthUserInfo, SyncStatus } from '@/types'

const LOCAL_MODE_STORAGE_KEY = 'tmsg-local-mode-v1'

function readLocalOnlyMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(LOCAL_MODE_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeLocalOnlyMode(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (enabled) {
      window.localStorage.setItem(LOCAL_MODE_STORAGE_KEY, 'true')
    } else {
      window.localStorage.removeItem(LOCAL_MODE_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

function getInitialOnline(): boolean {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine
}

interface SyncStoreState {
  isConfigured: boolean
  user: AuthUserInfo | null
  authInitialized: boolean
  localOnlyMode: boolean
  showAuthModal: boolean
  status: SyncStatus
  isOnline: boolean
  pendingCount: number
  lastSyncedAt: string | null
  lastError: string | null

  setUser: (user: AuthUserInfo | null) => void
  setAuthInitialized: (initialized: boolean) => void
  setLocalOnlyMode: (enabled: boolean) => void
  setShowAuthModal: (open: boolean) => void
  setStatus: (status: SyncStatus) => void
  setIsOnline: (online: boolean) => void
  setPendingCount: (count: number) => void
  setLastSyncedAt: (iso: string | null) => void
  setLastError: (error: string | null) => void
}

export const useSyncStore = create<SyncStoreState>()((set) => ({
  isConfigured: isSupabaseConfigured,
  user: null,
  authInitialized: !isSupabaseConfigured,
  localOnlyMode: readLocalOnlyMode(),
  showAuthModal: false,
  status: isSupabaseConfigured ? (getInitialOnline() ? 'synced' : 'offline') : 'local',
  isOnline: getInitialOnline(),
  pendingCount: 0,
  lastSyncedAt: null,
  lastError: null,

  setUser: (user) =>
    set((state) => ({
      user,
      ...(user ? { showAuthModal: false, localOnlyMode: false } : {}),
      status: user
        ? state.isOnline
          ? state.status === 'local'
            ? 'syncing'
            : state.status
          : 'offline'
        : 'local',
    })),

  setAuthInitialized: (authInitialized) => set({ authInitialized }),

  setLocalOnlyMode: (enabled) => {
    writeLocalOnlyMode(enabled)
    set((state) => ({
      localOnlyMode: enabled,
      ...(enabled ? { showAuthModal: false, status: state.user ? state.status : 'local' } : {}),
    }))
  },

  setShowAuthModal: (showAuthModal) => set({ showAuthModal }),
  setStatus: (status) => set({ status }),
  setIsOnline: (isOnline) => set({ isOnline }),
  setPendingCount: (pendingCount) => set({ pendingCount }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setLastError: (lastError) => set({ lastError }),
}))
