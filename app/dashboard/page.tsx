import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-config'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { AppHeader } from '@/app/components/ui/AppHeader'
import { AdminLink, NavTile, SectionLabel } from '@/app/components/ui/NavTile'
import {
  BookIcon, CartIcon, ChartIcon, ClipboardCheckIcon, FileTextIcon,
  QuestionIcon, ShieldAlertIcon, SwapIcon, TruckIcon, UsersIcon,
} from '@/app/components/ui/icons'

const roleLabel: Record<string, string> = {
  admin: 'Admin',
  lead: 'Lead',
  staff: 'Staff',
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')

  const user = session.user as { name: string; role: string }
  const role = user.role

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cd-bg)' }}>
      <AppHeader
        right={
          <>
            <span className="cd-hide-mobile" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--cd-navy)', background: 'var(--cd-blue-ring)', padding: '3px 8px', borderRadius: 3 }}>
              {roleLabel[role] ?? role}
            </span>
            <span className="cd-hide-mobile" style={{ fontSize: 14, color: '#D6E0EC', maxWidth: '10rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.name}</span>
            <Link href="/api/auth/signout" className="cd-header-link" style={{ fontSize: 14, minHeight: 44, display: 'flex', alignItems: 'center' }}>Sign out</Link>
          </>
        }
      />

      <main style={{ maxWidth: '75rem', margin: '0 auto', padding: '2rem 1rem 3.5rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <div>
          <h1 style={{ margin: 0, fontFamily: 'var(--cd-font-display)', fontWeight: 700, fontSize: 'clamp(1.875rem, 4vw, 2.5rem)', lineHeight: 1.1, color: 'var(--cd-navy)' }}>
            Good to see you, {user.name.split(' ')[0]}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 15, color: 'var(--cd-text-muted)' }}>What do you need help with today?</p>
        </div>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SectionLabel tone="production">Production</SectionLabel>
          <div className="cd-tile-grid">
            <NavTile href="/work-orders" tone="production" icon={<ClipboardCheckIcon size={22} />} title="Work Orders" description="Log daily work order progress." />
            <NavTile href="/dispatch" tone="production" icon={<TruckIcon size={22} />} title="Dispatch Checklist" description="Complete a pre-dispatch quality check." />
            <NavTile href="/requisitions" tone="production" icon={<CartIcon size={22} />} title="Purchase Requisition" description="Request materials or supplies." />
          </div>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SectionLabel tone="knowledge">Process and knowledge</SectionLabel>
          <div className="cd-tile-grid">
            <NavTile href="/knowledge" tone="knowledge" icon={<QuestionIcon size={22} />} title="Ask a Question" description="Instant answers from the knowledge base." />
            <NavTile href="/sops" tone="knowledge" icon={<BookIcon size={22} />} title="SOP Library" description="View and acknowledge operating procedures." />
            <NavTile href="/change-requests" tone="knowledge" icon={<SwapIcon size={22} />} title="Change Requests" description="Propose process or material changes." />
            <NavTile href="/sds" tone="knowledge" icon={<ShieldAlertIcon size={22} />} title="SDS Vault" description="Access safety data sheets for all materials." />
            <NavTile href="/tds" tone="knowledge" icon={<FileTextIcon size={22} />} title="TDS Vault" description="Access technical data sheets for all materials." />
          </div>
        </section>

        {role === 'admin' && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SectionLabel>Admin</SectionLabel>
            <div className="cd-admin-grid">
              <AdminLink href="/admin/reports" icon={<ChartIcon size={18} />}>Reports</AdminLink>
              <AdminLink href="/work-orders" icon={<ClipboardCheckIcon size={18} />}>Work Order Log</AdminLink>
              <AdminLink href="/admin/change-requests" icon={<SwapIcon size={18} />}>Change Requests</AdminLink>
              <AdminLink href="/admin/requisitions" icon={<CartIcon size={18} />}>Requisitions</AdminLink>
              <AdminLink href="/admin/dispatch" icon={<TruckIcon size={18} />}>Dispatch Records</AdminLink>
              <AdminLink href="/admin/knowledge" icon={<QuestionIcon size={18} />}>Knowledge Base</AdminLink>
              <AdminLink href="/admin/sops" icon={<BookIcon size={18} />}>SOPs</AdminLink>
              <AdminLink href="/admin/sds" icon={<ShieldAlertIcon size={18} />}>SDS Vault</AdminLink>
              <AdminLink href="/admin/tds" icon={<FileTextIcon size={18} />}>TDS Vault</AdminLink>
              <AdminLink href="/admin/users" icon={<UsersIcon size={18} />}>Users</AdminLink>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
