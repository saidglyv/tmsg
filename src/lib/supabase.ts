import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

function normalizeSupabaseUrl(url: string): string {
  return url
    .trim()
    .replace(/\/+(rest|auth|realtime|storage)\/v\d+\/?$/i, '')
    .replace(/\/+$/, '')
}

function isValidEnvValue(value: string): boolean {
  if (!value) return false
  if (value.includes('your-project-ref') || value.includes('your-supabase-anon')) {
    return false
  }
  return true
}

const supabaseUrl = normalizeSupabaseUrl(rawUrl)

export const isSupabaseConfigured: boolean =
  isValidEnvValue(supabaseUrl) && isValidEnvValue(rawAnonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'tmsg-supabase-auth',
      },
    })
  : null
