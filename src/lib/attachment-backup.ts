import { buildBackupPayload, importFromJsonBackupText } from './backup-utils'
import { readFiles, writeAttachmentGroups, type LocalFile } from './idb-storage'
import { useSyncStore } from '@/stores/useSyncStore'
import { isPlainRecord } from './domain-validators'

const owner = () => useSyncStore.getState().user?.id ?? 'local'
const limit = 8 * 1024 * 1024
async function encode(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += 0x6000)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 0x6000))))
  return chunks.join('')
}
export async function createFileBackup() {
  const user = owner()
  const data = buildBackupPayload()
  const attachments = []
  for (const task of data.tasks) {
    for (const file of await readFiles(user, task.id)) {
      attachments.push({
        id: task.id,
        name: file.name,
        type: file.blob.type,
        data: await encode(file.blob),
      })
    }
  }
  if (user !== owner()) throw Error('Workspace changed')
  return JSON.stringify({ ...data, attachments })
}

export async function restoreFileBackup(raw: string, mode: 'merge' | 'replace') {
  const user = owner()
  try {
    const json = JSON.parse(raw)
    if (!json?.attachments) return importFromJsonBackupText(raw, mode).ok
    if (!Array.isArray(json.attachments)) return false
    const { attachments, ...entries } = json
    const data = JSON.stringify(entries)
    if (!importFromJsonBackupText(data, mode, true).ok) return false
    const ids = new Set(entries.tasks.map((x: { id: string }) => x.id))
    const groups = new Map<string, LocalFile[]>()
    for (const row of attachments) {
      if (
        !isPlainRecord(row) ||
        typeof row.id !== 'string' ||
        !ids.has(row.id) ||
        typeof row.name !== 'string' ||
        !row.name ||
        typeof row.type !== 'string' ||
        typeof row.data !== 'string' ||
        row.data.length > Math.ceil(limit / 3) * 4
      )
        return false
      const files = groups.get(row.id) ?? (mode === 'merge' ? await readFiles(user, row.id) : [])
      const name = row.name
      const bytes = Uint8Array.from(atob(row.data), (c) => c.charCodeAt(0))
      let repeated = false
      for (const saved of files) {
        if (
          saved.name === name &&
          saved.blob.size === bytes.length &&
          (await encode(saved.blob)) === row.data
        ) {
          repeated = true
          break
        }
      }
      if (repeated) continue
      if (files.reduce((sum, x) => sum + x.blob.size, bytes.length) > limit) return false
      files.push({ name, blob: new Blob([bytes], { type: row.type }) })
      groups.set(row.id, files)
    }
    if (user !== owner()) return false
    if (groups.size) await writeAttachmentGroups(user, groups)
    return user === owner() && importFromJsonBackupText(data, mode).ok
  } catch {
    return false
  }
}
