import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-config'
import { prisma } from '@/lib/db'
import { loadWorkOrderHistory } from '@/lib/workOrdersServer'

// Full dated history for one work order (anyone signed in).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  return NextResponse.json(await loadWorkOrderHistory(Number(id)))
}

// Admin: reopen / mark complete.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if ((session.user as { role: string }).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await params
  const { status } = await req.json()
  if (status !== 'open' && status !== 'complete') return NextResponse.json({ error: 'Invalid status' }, { status: 400 })

  await prisma.workOrder.update({ where: { id: Number(id) }, data: { status } })
  return NextResponse.json({ ok: true })
}

// Admin: delete a work order and all its history (e.g. entered under the wrong number).
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if ((session.user as { role: string }).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { id } = await params
  const woId = Number(id)
  // Delete children explicitly so this works even if the database isn't enforcing cascades.
  const entries = await prisma.workOrderEntry.findMany({ where: { workOrderId: woId }, select: { id: true } })
  await prisma.workOrderItem.deleteMany({ where: { entryId: { in: entries.map(e => e.id) } } })
  await prisma.workOrderEntry.deleteMany({ where: { workOrderId: woId } })
  await prisma.workOrder.delete({ where: { id: woId } })
  return NextResponse.json({ ok: true })
}
