import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-config'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/app/components/PageHeader'
import { loadWorkOrderSummaries } from '@/lib/workOrdersServer'
import WorkOrderLog from './WorkOrderLog'

export default async function WorkOrdersPage() {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  const role = (session.user as { role: string }).role

  const workOrders = await loadWorkOrderSummaries()

  return (
    <main style={{ minHeight: '100vh', background: 'var(--cd-bg)' }}>
      <PageHeader title="Work Orders" />
      <div style={{ maxWidth: '52rem', margin: '0 auto', padding: '1.75rem 1rem 3rem' }}>
        <WorkOrderLog initialWorkOrders={workOrders} isAdmin={role === 'admin'} />
      </div>
    </main>
  )
}
