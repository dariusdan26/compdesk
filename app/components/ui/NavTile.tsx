import Link from 'next/link'
import { ChevronRightIcon } from './icons'

export type Tone = 'production' | 'knowledge' | 'neutral'

const markColor: Record<Tone, string> = {
  production: 'var(--cd-production-mark)',
  knowledge: 'var(--cd-knowledge-mark)',
  neutral: 'var(--cd-charcoal)',
}

// Uppercase section label with a small square in the group's color.
export function SectionLabel({ tone = 'neutral', children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <h2 style={{ margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--cd-text-muted)', display: 'flex', alignItems: 'center', gap: 10 }}>
      {tone !== 'neutral' && <span aria-hidden="true" style={{ flex: 'none', width: 10, height: 10, borderRadius: 2, background: markColor[tone] }} />}
      {children}
      <span aria-hidden="true" className="cd-hide-mobile" style={{ flex: 1, height: 1, background: 'var(--cd-border)' }} />
    </h2>
  )
}

// A dashboard tile: icon square in the group's color, title, one-line description.
// On phones the tiles in one grid join into a single list (see globals.css).
export function NavTile({ href, tone, icon, title, description }: { href: string; tone: Exclude<Tone, 'neutral'>; icon: React.ReactNode; title: string; description: string }) {
  return (
    <Link href={href} className={`cd-tile cd-tile--${tone}`}>
      <span style={{ flex: 'none', width: 44, height: 44, borderRadius: 'var(--cd-radius-sm)', background: `var(--cd-${tone}-tint)`, color: `var(--cd-${tone})`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontFamily: 'var(--cd-font-display)', fontWeight: 600, fontSize: 19, lineHeight: 1.25, color: 'var(--cd-navy)' }}>{title}</span>
        <span className="cd-tile__desc" style={{ display: 'block', fontSize: 14, color: 'var(--cd-text-muted)', marginTop: 2 }}>{description}</span>
      </span>
      <ChevronRightIcon size={18} className="cd-tile__chevron" />
    </Link>
  )
}

// A compact admin shortcut.
export function AdminLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="cd-admin-link">
      {icon}
      {children}
    </Link>
  )
}
