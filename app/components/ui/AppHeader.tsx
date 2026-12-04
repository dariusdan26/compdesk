import Link from 'next/link'
import { BrandMark } from './BrandMark'
import { ChevronLeftIcon } from './icons'

// The navy bar at the top of every screen. `title` adds a "/ Page" crumb;
// `backHref` adds a back arrow; `right` holds anything on the right side.
export function AppHeader({ title, backHref, right }: { title?: string; backHref?: string; right?: React.ReactNode }) {
  return (
    <header style={{ background: 'var(--cd-navy)', borderBottom: '3px solid var(--cd-blue)', position: 'sticky', top: 0, zIndex: 50, flexShrink: 0 }}>
      <div style={{ maxWidth: '75rem', margin: '0 auto', padding: '0 1rem', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          {backHref && (
            <Link href={backHref} aria-label="Back" className="cd-header-link" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 44, marginLeft: -8 }}>
              <ChevronLeftIcon size={20} />
            </Link>
          )}
          <BrandMark size={28} />
          <span style={{ fontFamily: 'var(--cd-font-display)', fontWeight: 700, fontSize: 22, color: '#FFFFFF', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>CompDesk</span>
          {title && (
            <span style={{ fontSize: 15, color: '#8FA9C9', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span aria-hidden="true" style={{ margin: '0 6px 0 2px' }}>/</span>{title}
            </span>
          )}
        </div>
        {right && <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>{right}</div>}
      </div>
    </header>
  )
}
