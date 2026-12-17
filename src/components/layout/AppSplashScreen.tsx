import { BrandLogo } from '@/components/ui/brand-logo'

interface AppSplashScreenProps {
  label?: string
}

export function AppSplashScreen({ label }: AppSplashScreenProps) {
  return (
    <div className="flex h-dvh w-full flex-col items-center justify-center bg-background px-6 text-foreground select-none">
      <div className="flex flex-col items-center gap-3.5">
        <BrandLogo size="lg" />
        <div className="flex flex-col items-center gap-1.5">
          <span className="text-sm font-semibold tracking-tight text-foreground">
            tmsg
          </span>
          {label && (
            <span className="text-xs text-muted-foreground">{label}</span>
          )}
        </div>
        <div className="mt-1 h-[2px] w-28 overflow-hidden rounded-full bg-border">
          <div className="tmsg-splash-bar h-full w-1/2 rounded-full bg-primary" />
        </div>
      </div>
    </div>
  )
}
