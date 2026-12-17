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

// ============================================================================
// Offline Sync Queue Storage (IndexedDB `sync_queue` store + localStorage fallback)
// ============================================================================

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

export async function clearSyncQueue(): Promise<void> {
  try {
    const db = await getDatabase()
    await db.clear(SYNC_QUEUE_STORE)
  } catch {
    writeFallbackQueue([])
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
