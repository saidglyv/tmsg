import { cn } from '@/lib/utils'

const sizes = {
  sm: 'h-7 w-7 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
}

export function AppLogo({ size = 'sm', className }: { size?: keyof typeof sizes; className?: string }) {
  return (
    <img
      src="/app-logo.png"
      alt=""
      draggable={false}
      className={cn('shrink-0 select-none shadow-2xs', sizes[size], className)}
    />
  )
}
