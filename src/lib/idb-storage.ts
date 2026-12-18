import { openDB, type IDBPDatabase } from 'idb'
import type { StateStorage } from 'zustand/middleware'
import type { SyncQueueItem } from '@/types'

const DB_NAME = 'tmsg-db'
const STORE_NAME = 'keyval'
const SYNC_QUEUE_STORE = 'sync_queue'
const DB_VERSION = 2

const FALLBACK_QUEUE_KEY = 'tmsg-sync-queue-v1'

let dbPromise: Promise<IDBPDatabase> | null = null

function getDatabase(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
        if (!db.objectStoreNames.contains(SYNC_QUEUE_STORE)) {
          db.createObjectStore(SYNC_QUEUE_STORE, { keyPath: 'queueKey' })
        }
      },
    })
  }
  return dbPromise
}

export const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      const db = await getDatabase()
      const value = await db.get(STORE_NAME, name)
      return typeof value === 'string' ? value : null
    } catch {
      try {
        return window.localStorage.getItem(name)
      } catch {
        return null
      }
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      const db = await getDatabase()
      await db.put(STORE_NAME, value, name)
    } catch {
      try {
        window.localStorage.setItem(name, value)
      } catch {
        // Ignore storage write errors in restricted environments
      }
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      const db = await getDatabase()
      await db.delete(STORE_NAME, name)
    } catch {
      try {
        window.localStorage.removeItem(name)
      } catch {
        // Ignore storage delete errors
      }
    }
  },
}

// Falls back to localStorage when IndexedDB is unavailable (restricted WebViews / test runners).
function readFallbackQueue(): SyncQueueItem[] {
  try {
    const raw = window.localStorage.getItem(FALLBACK_QUEUE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as SyncQueueItem[]) : []
  } catch {
    return []
  }
}

function writeFallbackQueue(items: SyncQueueItem[]): void {
  try {
    window.localStorage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify(items))
  } catch {
    // Ignore restricted storage errors
  }
}

export async function putSyncQueueItem(item: SyncQueueItem): Promise<void> {
  try {
    const db = await getDatabase()
    await db.put(SYNC_QUEUE_STORE, item)
  } catch {
    const items = readFallbackQueue().filter((x) => x.queueKey !== item.queueKey)
    items.push(item)
    writeFallbackQueue(items)
  }
}

export async function getAllSyncQueueItems(): Promise<SyncQueueItem[]> {
  try {
    const db = await getDatabase()
    const items = await db.getAll(SYNC_QUEUE_STORE)
    return items as SyncQueueItem[]
  } catch {
    return readFallbackQueue()
  }
}

export async function removeSyncQueueItem(queueKey: string): Promise<void> {
  try {
    const db = await getDatabase()
    await db.delete(SYNC_QUEUE_STORE, queueKey)
  } catch {
    const items = readFallbackQueue().filter((x) => x.queueKey !== queueKey)
    writeFallbackQueue(items)
  }
}

/**
 * Atomically deletes a sync queue item only if its `updatedAt` still matches
 * the version that was just flushed, preventing data loss during rapid concurrent edits.
 */
export async function removeSyncQueueItemIfUnchanged(
  queueKey: string,
  expectedUpdatedAt: string
): Promise<boolean> {
  try {
    const db = await getDatabase()
    const tx = db.transaction(SYNC_QUEUE_STORE, 'readwrite')
    const current = (await tx.store.get(queueKey)) as SyncQueueItem | undefined
    if (current && current.updatedAt === expectedUpdatedAt) {
      await tx.store.delete(queueKey)
      await tx.done
      return true
    }
    await tx.done
    return false
  } catch {
    const existing = readFallbackQueue()
    const target = existing.find((x) => x.queueKey === queueKey)
    if (!target || target.updatedAt !== expectedUpdatedAt) {
      return false
    }
    writeFallbackQueue(existing.filter((x) => x.queueKey !== queueKey))
    return true
  }
}

export async function clearSyncQueue(): Promise<void> {
  try {
    const db = await getDatabase()
    await db.clear(SYNC_QUEUE_STORE)
  } catch {
    writeFallbackQueue([])
  }
}

export async function clearAllIdbStores(): Promise<void> {
  try {
    const db = await getDatabase()
    const tx = db.transaction([STORE_NAME, SYNC_QUEUE_STORE], 'readwrite')
    await tx.objectStore(STORE_NAME).clear()
    await tx.objectStore(SYNC_QUEUE_STORE).clear()
    await tx.done
  } catch {
    // Fall through to localStorage cleanup
  }
  try {
    if (typeof window !== 'undefined') {
      const keysToRemove: string[] = []
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i)
        if (k && k.startsWith('tmsg-')) keysToRemove.push(k)
      }
      for (const k of keysToRemove) {
        window.localStorage.removeItem(k)
      }
      window.sessionStorage.removeItem('tmsg-notified-reminders-v1')
    }
  } catch {
    // Ignore storage cleanup errors in restricted environments
  }
}

export async function getSyncQueueCount(): Promise<number> {
  try {
    const db = await getDatabase()
    return await db.count(SYNC_QUEUE_STORE)
  } catch {
    return readFallbackQueue().length
  }
}
