import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import * as XLSX from 'xlsx'
import { authOptions } from '@/lib/auth-config'
import { prisma } from '@/lib/db'
import { withChanges } from '@/lib/workOrders'
import { serializeEntry } from '@/lib/workOrdersServer'

// Excel export of every work order entry, one row per item per day.
// Optional ?from=YYYY-MM-DD&to=YYYY-MM-DD filters by production date.
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if ((session.user as { role: string }).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const from = req.nextUrl.searchParams.get('from') || ''
  const to = req.nextUrl.searchParams.get('to') || ''

  const workOrders = await prisma.workOrder.findMany({
    orderBy: { woNumber: 'asc' },
    include: {
      entries: {
        orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  })

  const rows: Record<string, string | number>[] = []
  for (const wo of workOrders) {
    // Changes are computed over the full history so the first row in a date range is still correct.
    for (const entry of withChanges(wo.entries.map(serializeEntry))) {
      if (from && entry.entryDate < from) continue
      if (to && entry.entryDate > to) continue
      for (const item of entry.items) {
        rows.push({
          'Work Order #': wo.woNumber,
          'WO Status': wo.status === 'complete' ? 'Complete' : 'Open',
          'Production Date': entry.entryDate,
          'Submitted At': new Date(entry.createdAt).toLocaleString('en-US', { timeZone: 'America/New_York' }),
          'Submitted By': entry.submittedByName,
          Material: item.material,
          'Qty Completed (total)': item.qtyCompleted,
          'Completed Since Last Entry': item.changeCompleted ?? item.qtyCompleted,
          'Qty In Process': item.qtyInProcess,
          'Scrap (total)': item.scrap,
          'Scrap Since Last Entry': item.changeScrap ?? item.scrap,
          Detail: item.detail ?? '',
        })
      }
    }
  }

  const sheet = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Work Order #': 'No entries in this range' }])
  sheet['!cols'] = [12, 10, 14, 20, 16, 28, 12, 14, 12, 10, 12, 50].map(wch => ({ wch }))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Work Orders')
  const buf = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer

  const today = new Date().toISOString().slice(0, 10)
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="work-orders-${today}.xlsx"`,
    },
  })
}
