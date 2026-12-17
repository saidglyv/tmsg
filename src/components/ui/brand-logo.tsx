import { cn } from '@/lib/utils'

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CLASSES = {
  sm: 'h-7 w-7 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-12 w-12 rounded-2xl',
} as const

export function BrandLogo({ size = 'sm', className }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0 select-none shadow-2xs', SIZE_CLASSES[size], className)}
    >
      <rect width="1024" height="1024" rx="224" fill="#0F1117" />
      <rect
        x="18"
        y="18"
        width="988"
        height="988"
        rx="206"
        stroke="#262B38"
        strokeWidth="36"
      />
      <path
        fill="#F4F6FB"
        d="M434 228H478C492.359 228 504 239.641 504 254V360H690C704.359 360 716 371.641 716 386V442C716 456.359 704.359 468 690 468H504V654C504 669.464 516.536 682 532 682H642C656.359 682 668 693.641 668 708V764C668 778.359 656.359 790 642 790H520C458.144 790 408 739.856 408 678V468H334C319.641 468 308 456.359 308 442V386C308 371.641 319.641 360 334 360H408V254C408 239.641 419.641 228 434 228Z"
      />
      <rect
        x="564"
        y="522"
        width="104"
        height="104"
        rx="26"
        style={{ fill: 'var(--primary, #5E7BFF)' }}
      />
    </svg>
  )
}
