import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { it, expect } from 'vitest'
it('upgrades the real v1 database in place and isolates attached files by owner', async () => {
  const old = await openDB('tmsg-db', 1, {
    upgrade: (db) => {
      db.createObjectStore('keyval')
    },
  })
  const key = 'tmsg-tasks-v1',
    data = JSON.stringify({ state: { tasks: [{ id: 'old' }] } })
  await old.put('keyval', data, key)
  old.close()
  const { adoptLocalFiles, idbStorage, getSyncQueueCount, readFiles, saveFiles, clearAllIdbStores } =
    await import('../idb-storage')
  expect(await idbStorage.getItem(key)).toEqual(data)
  expect(await getSyncQueueCount('user')).toEqual(0)
  const upgraded = await openDB('tmsg-db')
  expect(upgraded.version).toBe(2)
  expect([...upgraded.objectStoreNames]).toEqual(['keyval', 'sync_queue'])
  upgraded.close()
  await saveFiles('me', 'one', [{ name: 'test.txt', blob: new Blob(['abc']) }])
  expect(await readFiles('you', 'one')).toEqual([])
  expect((await readFiles('me', 'one'))[0].blob.size).toBe(3)
  await saveFiles('local', 'legacy', [{ name: 'a', blob: new Blob(['text']) }])
  await adoptLocalFiles('new-owner')
  expect(await readFiles('local', 'legacy')).toEqual([])
  expect((await readFiles('new-owner', 'legacy'))[0].blob.size).toEqual(4)
  expect(await readFiles('new-owner', 'one')).toEqual([])
  await clearAllIdbStores()
  expect(await readFiles('me', 'one')).toEqual([])
})
