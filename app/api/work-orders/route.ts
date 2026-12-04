import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth-config'
import { prisma } from '@/lib/db'
import { isValidDate } from '@/lib/workOrders'
import { loadWorkOrderSummaries } from '@/lib/workOrdersServer'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await loadWorkOrderSummaries())
}

interface ItemInput { material?: unknown; qtyCompleted?: unknown; qtyInProcess?: unknown; scrap?: unknown; detail?: unknown }

function toQty(v: unknown): number | null {
  if (v === '' || v === null || v === undefined) return 0
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 ? n : null
}

// Submit today's snapshot for a work order. Creates the work order the first time
// its number is used; every later submission adds a new dated entry.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const user = session.user as { id: string | number; name: string }

  const body = await req.json()
  const woNumber = typeof body.woNumber === 'string' ? body.woNumber.trim() : ''
  const entryDate = body.entryDate
  const markComplete = body.markComplete === true

  if (!woNumber) return NextResponse.json({ error: 'Work order # is required.' }, { status: 400 })
  if (!isValidDate(entryDate)) return NextResponse.json({ error: 'A valid date is required.' }, { status: 400 })
  if (!Array.isArray(body.items)) return NextResponse.json({ error: 'At least one item is required.' }, { status: 400 })

  const items = []
  for (const raw of body.items as ItemInput[]) {
    const material = typeof raw.material === 'string' ? raw.material.trim() : ''
    if (!material) continue
    const qtyCompleted = toQty(raw.qtyCompleted)
    const qtyInProcess = toQty(raw.qtyInProcess)
    const scrap = toQty(raw.scrap)
    if (qtyCompleted === null || qtyInProcess === null || scrap === null) {
      return NextResponse.json({ error: `Quantities for "${material}" must be whole numbers (0 or more).` }, { status: 400 })
    }
    const detail = typeof raw.detail === 'string' && raw.detail.trim() ? raw.detail.trim() : null
    if (scrap > 0 && !detail) {
      return NextResponse.json({ error: `Please add a detail explaining the scrap on "${material}".` }, { status: 400 })
    }
    items.push({ sortOrder: items.length, material, qtyCompleted, qtyInProcess, scrap, detail })
  }
  if (items.length === 0) return NextResponse.json({ error: 'At least one item with a material is required.' }, { status: 400 })

  const status = markComplete ? 'complete' : 'open'
  const workOrder = await prisma.workOrder.upsert({
    where: { woNumber },
    create: { woNumber, status },
    update: { status },
  })

  await prisma.workOrderEntry.create({
    data: {
      workOrderId: workOrder.id,
      submittedBy: Number(user.id),
      submittedByName: user.name,
      entryDate,
      items: { create: items },
    },
  })

  return NextResponse.json({ ok: true, id: workOrder.id }, { status: 201 })
}
