// Outline icons used across CompDesk. All inherit color via currentColor.
import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Icon({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const ClipboardCheckIcon = (p: IconProps) => (
  <Icon {...p}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 3h6v3H9z" /><path d="M9 13l2 2 4-4" /></Icon>
)
export const TruckIcon = (p: IconProps) => (
  <Icon {...p}><rect x="2" y="7" width="12" height="9" /><path d="M14 10h4l3 3v3h-7" /><circle cx="6.5" cy="17.5" r="1.6" /><circle cx="17.5" cy="17.5" r="1.6" /></Icon>
)
export const CartIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /><path d="M3 4h2l2.5 11h11L21 8H6.5" /></Icon>
)
export const QuestionIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-.9.8-.9 1.5V14" /><path d="M12 17h.01" /></Icon>
)
export const BookIcon = (p: IconProps) => (
  <Icon {...p}><path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" /><path d="M5 18a2 2 0 0 1 2-2h11" /><path d="M9 8h5" /></Icon>
)
export const SwapIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 7h13l-3-3" /><path d="M20 17H7l3 3" /></Icon>
)
export const ShieldAlertIcon = (p: IconProps) => (
  <Icon {...p}><path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" /><path d="M12 9v4" /><path d="M12 16h.01" /></Icon>
)
export const FileTextIcon = (p: IconProps) => (
  <Icon {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h6" /></Icon>
)
export const ChartIcon = (p: IconProps) => (
  <Icon {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Icon>
)
export const UsersIcon = (p: IconProps) => (
  <Icon {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14a6 6 0 0 1 3 6" /></Icon>
)
export const ChevronRightIcon = (p: IconProps) => (
  <Icon strokeWidth={2} {...p}><path d="M9 6l6 6-6 6" /></Icon>
)
export const ChevronLeftIcon = (p: IconProps) => (
  <Icon strokeWidth={2} {...p}><path d="M15 6l-6 6 6 6" /></Icon>
)
