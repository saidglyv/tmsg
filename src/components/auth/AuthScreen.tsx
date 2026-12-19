import { useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
} from 'lucide-react'
import { BrandLogo } from '@/components/ui/brand-logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SUPPORTED_LANGUAGES } from '@/i18n'
import { useTranslation } from '@/i18n/useTranslation'
import { syncEngine } from '@/lib/sync-engine'
import { resolveEffectiveDark } from '@/lib/theme-engine'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/stores/useSettingsStore'
import { useSyncStore } from '@/stores/useSyncStore'
import type { AppLanguage } from '@/types'

type AuthTab = 'signin' | 'signup'

interface AuthScreenProps {
  onCancel?: () => void
  onContinueLocal?: () => void
}

export function AuthScreen({ onCancel, onContinueLocal }: AuthScreenProps) {
  const { t, language, setLanguage } = useTranslation()
  const isConfigured = useSyncStore((s) => s.isConfigured)
  const setLocalOnlyMode = useSyncStore((s) => s.setLocalOnlyMode)
  const themeMode = useSettingsStore((s) => s.cloud.themeMode)
  const updateCloudSettings = useSettingsStore((s) => s.updateCloudSettings)

  const [tab, setTab] = useState<AuthTab>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  const isDark = resolveEffectiveDark(themeMode)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!isConfigured || submitting) return

    setErrorMessage(null)
    setInfoMessage(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage(t.auth.invalidEmail)
      return
    }
    if (password.length < 6) {
      setErrorMessage(t.auth.shortPassword)
      return
    }

    setSubmitting(true)
    try {
      if (tab === 'signin') {
        const result = await syncEngine.signInWithPassword(trimmedEmail, password)
        if (result.error) {
          setErrorMessage(result.error)
        }
      } else {
        const result = await syncEngine.signUpWithPassword(trimmedEmail, password)
        if (result.error) {
          setErrorMessage(result.error)
        } else if (result.needsEmailConfirmation) {
          setInfoMessage(t.auth.accountCreatedConfirm)
          setTab('signin')
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleContinueLocally = () => {
    if (onContinueLocal) return onContinueLocal()
    setLocalOnlyMode(true)
    onCancel?.()
  }

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-background pt-[calc(4.5rem+env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(2rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-0 h-[360px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl" />
      </div>

      {/* Top Controls: Back + Language + Theme */}
      <div className="absolute top-[calc(.75rem+env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-[max(1rem,env(safe-area-inset-left))] flex items-center justify-between gap-2">
        <div>
          {onCancel && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancel}
              className="gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              {onContinueLocal ? t.common.back : t.auth.backToApp}
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Select
            value={language}
            onValueChange={(v) => setLanguage(v as AppLanguage)}
          >
            <SelectTrigger className="h-8 w-auto gap-1.5 border-border/70 bg-card/80 px-2.5 text-xs">
              <Globe className="h-3.5 w-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {SUPPORTED_LANGUAGES.map((l) => (
                <SelectItem key={l.code} value={l.code}>
                  {l.nativeName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() =>
              updateCloudSettings({ themeMode: isDark ? 'light' : 'dark' })
            }
            title={t.nav.switchTheme}
            aria-label={t.nav.switchTheme}
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-muted-foreground" />
            ) : (
              <Moon className="h-4 w-4 text-muted-foreground" />
            )}
          </Button>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-[400px] rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-7">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandLogo size="md" className="mb-3" />
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            tmsg
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t.auth.tagline}
          </p>
        </div>

        {/* Supabase Missing Keys Banner */}
        {!isConfigured && (
          <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
            <div className="flex items-start gap-2.5">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div className="space-y-1 text-foreground/90">
                <p className="font-medium">{t.auth.missingKeysTitle}</p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {t.auth.missingKeysDesc}
                </p>
              </div>
            </div>
          </div>
        )}

        <div
          role="tablist"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-border bg-muted/60 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signin'}
            onClick={() => {
              setTab('signin')
              setErrorMessage(null)
              setInfoMessage(null)
            }}
            className={cn(
              'rounded-lg py-1.5 text-xs font-medium transition-colors',
              tab === 'signin'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.auth.signIn}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signup'}
            onClick={() => {
              setTab('signup')
              setErrorMessage(null)
              setInfoMessage(null)
            }}
            className={cn(
              'rounded-lg py-1.5 text-xs font-medium transition-colors',
              tab === 'signup'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.auth.signUp}
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-muted-foreground"
            >
              {t.auth.email}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={!isConfigured || submitting}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-xs font-medium text-muted-foreground"
            >
              {t.auth.password}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                placeholder={t.auth.passwordPlaceholder}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={!isConfigured || submitting}
                className="pl-9 pr-9"
              />
              <button
                type="button"
                tabIndex={-1}
                disabled={!isConfigured}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500"
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <Button
            type="submit"
            disabled={!isConfigured || submitting}
            className="w-full"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === 'signin' ? t.auth.signInBtn : t.auth.createAccountBtn}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-[11px] text-muted-foreground">{t.common.or}</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <Button
          type="button"
          variant={isConfigured ? 'outline' : 'default'}
          onClick={handleContinueLocally}
          className="w-full gap-2"
        >
          <HardDrive className="h-4 w-4" />
          {t.auth.continueLocal}
        </Button>

        <p className="mt-3 text-center text-[11px] text-muted-foreground">
          {t.auth.localNotice}
        </p>
      </div>
    </div>
  )
}
