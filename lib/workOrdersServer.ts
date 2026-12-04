import { prisma } from '@/lib/db'
import type { WOEntry, WOSummary } from '@/lib/workOrders'

type EntryRow = {
  id: number
  entryDate: string
  createdAt: Date
  submittedByName: string
  items: { material: string; qtyCompleted: number; qtyInProcess: number; scrap: number; detail: string | null }[]
}

export function serializeEntry(e: EntryRow): WOEntry {
  return {
    id: e.id,
    entryDate: e.entryDate,
    createdAt: e.createdAt.toISOString(),
    submittedByName: e.submittedByName,
    items: e.items.map(i => ({
      material: i.material,
      qtyCompleted: i.qtyCompleted,
      qtyInProcess: i.qtyInProcess,
      scrap: i.scrap,
      detail: i.detail,
    })),
  }
}

const itemOrder = { orderBy: { sortOrder: 'asc' as const } }

/** Every work order with its most recent entry (the current state). */
export async function loadWorkOrderSummaries(): Promise<WOSummary[]> {
  const rows = await prisma.workOrder.findMany({
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { entries: true } },
      entries: {
        orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
        take: 1,
        include: { items: itemOrder },
      },
    },
  })
  return rows.map(r => ({
    id: r.id,
    woNumber: r.woNumber,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    entryCount: r._count.entries,
    latest: r.entries[0] ? serializeEntry(r.entries[0]) : null,
  }))
}

/** All entries for one work order, oldest first. */
export async function loadWorkOrderHistory(id: number): Promise<WOEntry[]> {
  const entries = await prisma.workOrderEntry.findMany({
    where: { workOrderId: id },
    orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
    include: { items: itemOrder },
  })
  return entries.map(serializeEntry)
}
