import { create } from 'zustand'

export const APP_VERSION = '1.0.1'
const GITHUB_LATEST_RELEASE_URL = 'https://api.github.com/repos/saidglyv/tmsg/releases/latest'
const RELEASES_FALLBACK_URL = 'https://github.com/saidglyv/tmsg/releases'
const UPDATE_CACHE_KEY = 'tmsg-update-check-v1'
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000

interface CachedUpdateCheck {
  checkedAt: number
  latestVersion: string | null
  releaseUrl: string
}

function parseSemver(version: string): [number, number, number] | null {
  const clean = version.trim().replace(/^v/i, '').split('-')[0]
  const parts = clean.split('.')
  if (parts.length < 2) return null
  const major = Number(parts[0])
  const minor = Number(parts[1])
  const patch = parts[2] !== undefined ? Number(parts[2]) : 0
  if ([major, minor, patch].some((n) => Number.isNaN(n) || n < 0)) return null
  return [major, minor, patch]
}

export function isNewerVersion(candidate: string, current: string = APP_VERSION): boolean {
  const cand = parseSemver(candidate)
  const curr = parseSemver(current)
  if (!cand || !curr) return false
  for (let i = 0; i < 3; i += 1) {
    if (cand[i] > curr[i]) return true
    if (cand[i] < curr[i]) return false
  }
  return false
}

export function clearUpdateCache(): void {
  window.localStorage.removeItem(UPDATE_CACHE_KEY)
  useUpdateStore.setState({ availableVersion: null, manualStatus: 'idle' })
}

function readUpdateCache(): CachedUpdateCheck | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(UPDATE_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedUpdateCheck>
    if (typeof parsed.checkedAt !== 'number') return null
    return {
      checkedAt: parsed.checkedAt,
      latestVersion: typeof parsed.latestVersion === 'string' ? parsed.latestVersion : null,
      releaseUrl:
        typeof parsed.releaseUrl === 'string' && parsed.releaseUrl
          ? parsed.releaseUrl
          : RELEASES_FALLBACK_URL,
    }
  } catch {
    return null
  }
}

function writeUpdateCache(data: CachedUpdateCheck): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(data))
  } catch {
    // Ignore restricted storage
  }
}

export type ManualCheckStatus = 'idle' | 'checking' | 'up_to_date' | 'available' | 'failed'

interface UpdateStoreState {
  availableVersion: string | null
  releaseUrl: string
  bannerDismissed: boolean
  manualStatus: ManualCheckStatus
  checkForUpdates: (options?: { manual?: boolean }) => Promise<void>
  dismissBanner: () => void
}

export const useUpdateStore = create<UpdateStoreState>()((set, get) => ({
  availableVersion: null,
  releaseUrl: RELEASES_FALLBACK_URL,
  bannerDismissed: false,
  manualStatus: 'idle',

  dismissBanner: () => set({ bannerDismissed: true }),

  checkForUpdates: async (options) => {
    const manual = Boolean(options?.manual)

    if (!manual) {
      const cached = readUpdateCache()
      if (cached && Date.now() - cached.checkedAt < CHECK_INTERVAL_MS) {
        if (cached.latestVersion && isNewerVersion(cached.latestVersion)) {
          set({
            availableVersion: cached.latestVersion,
            releaseUrl: cached.releaseUrl,
          })
        }
        return
      }
    } else {
      set({ manualStatus: 'checking' })
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (manual) set({ manualStatus: 'failed' })
      return
    }

    const controller = new AbortController()
    const timeout =
      typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), 5000)
        : null

    try {
      const res = await fetch(GITHUB_LATEST_RELEASE_URL, {
        method: 'GET',
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
      })

      if (!res.ok) {
        if (manual) set({ manualStatus: 'failed' })
        return
      }

      const json = (await res.json()) as {
        tag_name?: unknown
        html_url?: unknown
        draft?: unknown
        prerelease?: unknown
      }

      if (json.draft || json.prerelease || typeof json.tag_name !== 'string') {
        writeUpdateCache({
          checkedAt: Date.now(),
          latestVersion: APP_VERSION,
          releaseUrl: RELEASES_FALLBACK_URL,
        })
        if (manual) set({ manualStatus: 'up_to_date' })
        return
      }

      const tag = json.tag_name.trim()
      const url =
        typeof json.html_url === 'string' && json.html_url.startsWith('https://')
          ? json.html_url
          : RELEASES_FALLBACK_URL

      writeUpdateCache({
        checkedAt: Date.now(),
        latestVersion: tag,
        releaseUrl: url,
      })

      if (isNewerVersion(tag, APP_VERSION)) {
        const prevVersion = get().availableVersion
        set({
          availableVersion: tag,
          releaseUrl: url,
          bannerDismissed: prevVersion === tag ? get().bannerDismissed : false,
          ...(manual ? { manualStatus: 'available' } : {}),
        })
      } else {
        set({
          availableVersion: null,
          ...(manual ? { manualStatus: 'up_to_date' } : {}),
        })
      }
    } catch {
      if (manual) set({ manualStatus: 'failed' })
    } finally {
      if (timeout !== null && typeof window !== 'undefined') {
        window.clearTimeout(timeout)
      }
    }
  },
}))
