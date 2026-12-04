// Shared types and helpers for the Work Order Log.

export interface WOItem {
  material: string
  qtyCompleted: number
  qtyInProcess: number
  scrap: number
  detail: string | null
}

export interface WOEntry {
  id: number
  entryDate: string // YYYY-MM-DD
  createdAt: string // ISO timestamp of submission
  submittedByName: string
  items: WOItem[]
}

export interface WOSummary {
  id: number
  woNumber: string
  status: string // open | complete
  createdAt: string
  updatedAt: string
  entryCount: number
  latest: WOEntry | null
}

export interface ItemWithChange extends WOItem {
  changeCompleted: number | null // null = item is new on this entry
  changeScrap: number | null
}

const key = (m: string) => m.trim().toLowerCase()

/**
 * Given entries in chronological order (oldest first), returns each entry's items
 * annotated with how much "completed" and "scrap" moved since the previous entry.
 * Items are matched by material name (case-insensitive).
 */
export type EntryWithChanges = Omit<WOEntry, 'items'> & { items: ItemWithChange[] }

export function withChanges(entries: WOEntry[]): EntryWithChanges[] {
  let prev = new Map<string, WOItem>()
  return entries.map(entry => {
    const items = entry.items.map(item => {
      const p = prev.get(key(item.material))
      return {
        ...item,
        changeCompleted: p ? item.qtyCompleted - p.qtyCompleted : null,
        changeScrap: p ? item.scrap - p.scrap : null,
      }
    })
    prev = new Map(entry.items.map(i => [key(i.material), i]))
    return { ...entry, items }
  })
}

export function isValidDate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
}

/** "2026-12-04" → "12/4/26" without timezone shifts. */
export function formatEntryDate(s: string): string {
  const [y, m, d] = s.split('-').map(Number)
  return `${m}/${d}/${String(y).slice(2)}`
}
