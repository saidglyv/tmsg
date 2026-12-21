import { openDB, type IDBPDatabase } from 'idb'
import type { StateStorage } from 'zustand/middleware'
import { createId } from '@/lib/utils'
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
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

export interface LocalFile {
  name: string
  blob: Blob
}
function filesKey(owner: string, id: string) {
  return JSON.stringify(['files', owner, id])
}
export async function readFiles(owner: string, id: string): Promise<LocalFile[]> {
  const db = await getDatabase()
  return (await db.get(STORE_NAME, filesKey(owner, id))) ?? []
}
export async function saveFiles(owner: string, id: string, files: LocalFile[]) {
  const db = await getDatabase()
  if (!files.length) await db.delete(STORE_NAME, filesKey(owner, id))
  else await db.put(STORE_NAME, files, filesKey(owner, id))
}

export async function writeAttachmentGroups(owner: string, groups: Map<string, LocalFile[]>) {
  const db = await getDatabase()
  const tx = db.transaction(STORE_NAME, 'readwrite')
  await Promise.all([...groups].map(([id, files]) => tx.store.put(files, filesKey(owner, id))))
  await tx.done
}

// Called only when the first signed-in workspace adopts the local one.
export async function adoptLocalFiles(owner: string) {
  const db = await getDatabase()
  const tx = db.transaction(STORE_NAME, 'readwrite')
  for (const [prefix, scope] of [
    ['local', owner],
    ['appearance:local', 'appearance:' + owner],
  ]) {
    const start = JSON.stringify(['files', prefix]).slice(0, -1) + ','
    const keys = await tx.store.getAllKeys(IDBKeyRange.bound(start, start + '\uffff'))
    for (const key of keys) {
      const id = JSON.parse(String(key))[2]
      const next = filesKey(scope, id)
      if ((await tx.store.getKey(next)) !== undefined) continue
      const files = await tx.store.get(key)
      await tx.store.put(files, next)
      await tx.store.delete(key)
    }
  }
  await tx.done
}

function clearFallback(name: string): void {
  try {
    window.localStorage.removeItem(name)
  } catch {
    // localStorage may be restricted even when IndexedDB works.
  }
}

export const idbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    // A failed write can leave an older workspace in IndexedDB.
    try {
      const fallback = window.localStorage.getItem(name)
      if (fallback !== null) return fallback
    } catch {
      // Continue with IndexedDB.
    }
    try {
      const db = await getDatabase()
      const value = await db.get(STORE_NAME, name)
      return typeof value === 'string' ? value : null
    } catch {
      return null
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      const db = await getDatabase()
      await db.put(STORE_NAME, value, name)
      clearFallback(name)
    } catch {
      try {
        window.localStorage.setItem(name, value)
      } catch {
        // Ignore storage write errors in restricted environments
      }
    }
  },
  removeItem: async (name: string): Promise<void> => {
    clearFallback(name)
    try {
      const db = await getDatabase()
      await db.delete(STORE_NAME, name)
    } catch {
      // The fallback was cleared even when IndexedDB is unavailable.
    }
  },
}

// Serialize fallback reconciliation with normal transactions in this WebView.
let queueTail: Promise<unknown> = Promise.resolve()

// Keep a deletion marker until IDB recovers. Otherwise an older IDB copy
// could be sent again after its replacement was acknowledged in fallback mode.
type FallbackEntry = SyncQueueItem | { queueKey: string; removed: true }

function readFallbackQueue(): FallbackEntry[] {
  if (typeof window === 'undefined') return []
  const raw = window.localStorage.getItem(FALLBACK_QUEUE_KEY)
  const items = raw ? JSON.parse(raw) : []
  if (!Array.isArray(items)) throw new Error('Invalid sync queue')
  return items
}

interface QueueStore {
  get: (key: string) => Promise<SyncQueueItem | undefined>
  getAll: () => Promise<SyncQueueItem[]>
  count?: (query: IDBKeyRange) => Promise<number>
  put: (item: SyncQueueItem) => Promise<unknown>
  delete: (key: string) => Promise<void>
}

function withQueue<T>(operation: (store: QueueStore) => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    let fallback: FallbackEntry[] = []
    try {
      fallback = readFallbackQueue()
    } catch {
      // Some WebViews disable localStorage independently of IndexedDB.
    }
    try {
      const db = await getDatabase()
      const tx = db.transaction(SYNC_QUEUE_STORE, 'readwrite')
      try {
        // A failed put may have left a newer version only in localStorage.
        for (const item of fallback) {
          if ('removed' in item) await tx.store.delete(item.queueKey)
          else await tx.store.put(item)
        }
        const result = await operation(tx.store)
        await tx.done
        if (fallback.length) clearFallback(FALLBACK_QUEUE_KEY)
        return result
      } catch (error) {
        try {
          tx.abort()
        } catch {
          /* transaction already finished */
        }
        await tx.done.catch(() => {})
        throw error
      }
    } catch {
      dbPromise = null
    }
    const items = new Map(readFallbackQueue().map((item) => [item.queueKey, item]))
    let dirty = false
    const result = await operation({
      get: async (key) => {
        const item = items.get(key)
        return item && !('removed' in item) ? item : undefined
      },
      getAll: async () =>
        Array.from(items.values()).filter((item): item is SyncQueueItem => !('removed' in item)),
      put: async (item) => {
        items.set(item.queueKey, item)
        dirty = true
      },
      delete: async (queueKey) => {
        items.set(queueKey, { queueKey, removed: true })
        dirty = true
      },
    })
    if (dirty) window.localStorage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify([...items.values()]))
    return result
  })
  queueTail = run.catch(() => {})
  return run
}

export function makeQueueKey(userId: string, table: SyncQueueItem['table'], id: string) {
  return `${userId}:${table}:${id}`
}

// Only adopt unscoped v1 records when their previous workspace owner is known.
// Never infer their owner from a subsequent login.
export function migrateLegacyQueue(previousOwner: string | null): Promise<void> {
  return withQueue(async (store) => {
    for (const item of await store.getAll()) {
      if (item.userId) continue
      const owner = previousOwner ?? 'unassigned'
      const queueKey = makeQueueKey(owner, item.table, item.recordId)
      if (!(await store.get(queueKey))) {
        await store.put({ ...item, queueKey, userId: owner, mutationId: createId() })
      }
      await store.delete(item.queueKey)
    }
  })
}

export function putSyncQueueItem(item: SyncQueueItem): Promise<void> {
  return withQueue(async (store) => {
    await store.put(item)
  })
}

// Reconcile a snapshot in one transaction without replacing concurrent edits.
export function enqueueMissingItems(items: SyncQueueItem[]): Promise<void> {
  if (!items.length) return Promise.resolve()
  return withQueue(async (store) => {
    for (const item of items) {
      if (!(await store.get(item.queueKey))) await store.put(item)
    }
  })
}

export function getAllSyncQueueItems(userId: string): Promise<SyncQueueItem[]> {
  return withQueue(async (store) => (await store.getAll()).filter((item) => item.userId === userId))
}

export function getSyncQueueItem(key: string) {
  return withQueue((store) => store.get(key))
}

// Acknowledgements and failures must both compare the exact mutation that
// was sent. A later edit may share the same wall-clock millisecond.
export function finishQueueAttempt(
  sent: SyncQueueItem,
  failure?: { message: string; permanent: boolean }
): Promise<boolean> {
  return withQueue(async (store) => {
    const item = await store.get(sent.queueKey)
    if (item?.mutationId !== sent.mutationId) return false
    if (!failure) {
      await store.delete(sent.queueKey)
    } else {
      const retryCount = item.retryCount + 1
      const failed = failure.permanent && retryCount >= 3 ? failure.message : undefined
      await store.put({ ...item, retryCount, failed })
    }
    return true
  })
}

export function getSyncQueueCount(userId: string): Promise<number> {
  return withQueue(async (store) => {
    if (store.count) {
      const prefix = userId + ':'
      return store.count(IDBKeyRange.bound(prefix, prefix + '\uffff'))
    }
    return (await store.getAll()).filter((item) => item.userId === userId).length
  })
}

export async function clearAllIdbStores(): Promise<void> {
  await queueTail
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
