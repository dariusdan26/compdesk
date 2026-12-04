'use client'

import { useMemo, useState } from 'react'
import { formatEntryDate, withChanges, type WOEntry, type WOSummary } from '@/lib/workOrders'

interface FormItem { material: string; qtyCompleted: string; qtyInProcess: string; scrap: string; detail: string }

const emptyItem = (): FormItem => ({ material: '', qtyCompleted: '', qtyInProcess: '', scrap: '', detail: '' })

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const STATUS_STYLES: Record<string, { bg: string; color: string; label: string }> = {
  open:     { bg: '#FEF3C7', color: '#B45309', label: 'In Progress' },
  complete: { bg: '#D1FAE5', color: '#059669', label: 'Complete' },
}

const ACCENT = '#0284C7'
const ACCENT_HOVER = '#0369A1'

function Badge({ status }: { status: string }) {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.open
  return <span style={{ fontSize: '0.6875rem', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', background: s.bg, color: s.color, whiteSpace: 'nowrap' }}>{s.label}</span>
}

function Change({ value }: { value: number | null }) {
  if (value === null) return <span style={{ color: '#4E7FB5', fontSize: '0.75rem' }}>new</span>
  if (value === 0) return <span style={{ color: '#B0B4B9', fontSize: '0.75rem' }}>—</span>
  return <span style={{ color: value > 0 ? '#059669' : '#DC2626', fontSize: '0.75rem', fontWeight: 600 }}>{value > 0 ? `+${value}` : value}</span>
}

const sameWO = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export default function WorkOrderLog({ initialWorkOrders, isAdmin = false }: { initialWorkOrders: WOSummary[]; isAdmin?: boolean }) {
  const [workOrders, setWorkOrders] = useState<WOSummary[]>(initialWorkOrders)
  const [filter, setFilter] = useState<'open' | 'complete' | 'all'>('open')
  const [search, setSearch] = useState('')

  // Form state
  const [showForm, setShowForm] = useState(false)
  const [entryDate, setEntryDate] = useState(todayLocal())
  const [woNumber, setWoNumber] = useState('')
  const [items, setItems] = useState<FormItem[]>([emptyItem()])
  const [markComplete, setMarkComplete] = useState(false)
  const [prefilledFrom, setPrefilledFrom] = useState<WOSummary | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // History state
  const [viewing, setViewing] = useState<WOSummary | null>(null)
  const [history, setHistory] = useState<WOEntry[] | null>(null)
  const [historyError, setHistoryError] = useState('')

  // Export state (admin)
  const [exportFrom, setExportFrom] = useState('')
  const [exportTo, setExportTo] = useState('')

  const materials = useMemo(() => {
    const set = new Set<string>()
    workOrders.forEach(wo => wo.latest?.items.forEach(i => set.add(i.material)))
    return [...set].sort()
  }, [workOrders])

  const visible = workOrders.filter(wo => {
    if (filter !== 'all' && wo.status !== filter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return wo.woNumber.toLowerCase().includes(q) || (wo.latest?.items.some(i => i.material.toLowerCase().includes(q)) ?? false)
  })

  const openCount = workOrders.filter(wo => wo.status === 'open').length

  async function refresh() {
    const res = await fetch('/api/work-orders')
    if (res.ok) setWorkOrders(await res.json())
  }

  function prefill(wo: WOSummary | null) {
    setPrefilledFrom(wo)
    if (wo?.latest) {
      setItems(wo.latest.items.map(i => ({
        material: i.material,
        qtyCompleted: String(i.qtyCompleted),
        qtyInProcess: String(i.qtyInProcess),
        scrap: String(i.scrap),
        detail: i.detail ?? '',
      })))
    } else {
      setItems([emptyItem()])
    }
  }

  function openForm(wo: WOSummary | null) {
    setEntryDate(todayLocal())
    setWoNumber(wo?.woNumber ?? '')
    setMarkComplete(false)
    setFormError('')
    prefill(wo)
    setViewing(null)
    setShowForm(true)
  }

  // When someone types a WO # that already exists, carry its latest numbers forward.
  function onWoNumberChange(value: string) {
    setWoNumber(value)
    const match = workOrders.find(wo => sameWO(wo.woNumber, value)) ?? null
    if (match?.id !== prefilledFrom?.id) prefill(match)
  }

  // The carried-over item from the previous entry, matched by material.
  function previousItem(item: FormItem) {
    return prefilledFrom?.latest?.items.find(p => p.material.trim().toLowerCase() === item.material.trim().toLowerCase())
  }

  // Scrap increased but the detail is still yesterday's text, so the new scrap is unexplained.
  function scrapRoseWithOldDetail(item: FormItem) {
    const prev = previousItem(item)
    return !!prev && Number(item.scrap) > prev.scrap && item.detail.trim() === (prev.detail ?? '').trim()
  }

  function updateItem(i: number, field: keyof FormItem, value: string) {
    setItems(prev => prev.map((it, idx) => (idx === i ? { ...it, [field]: value } : it)))
  }

  async function handleSubmit() {
    if (!woNumber.trim()) { setFormError('Work order # is required.'); return }
    const filled = items.filter(i => i.material.trim())
    if (filled.length === 0) { setFormError('Add at least one item.'); return }
    for (const i of filled) {
      if (Number(i.scrap) > 0 && !i.detail.trim()) { setFormError(`Add a detail explaining the scrap on "${i.material}".`); return }
      if (scrapRoseWithOldDetail(i)) { setFormError(`Scrap on "${i.material}" went up. Update the detail to explain the new scrap.`); return }
    }
    setFormError('')
    setSubmitting(true)
    try {
      const res = await fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ woNumber, entryDate, markComplete, items: filled }),
      })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error ?? 'Submission failed.'); return }
      setShowForm(false)
      await refresh()
    } finally {
      setSubmitting(false)
    }
  }

  async function openHistory(wo: WOSummary) {
    setViewing(wo)
    setHistory(null)
    setHistoryError('')
    const res = await fetch(`/api/work-orders/${wo.id}`)
    if (res.ok) setHistory(await res.json())
    else setHistoryError('Could not load history.')
  }

  async function setStatus(wo: WOSummary, status: 'open' | 'complete') {
    const res = await fetch(`/api/work-orders/${wo.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
    if (res.ok) {
      setWorkOrders(prev => prev.map(w => (w.id === wo.id ? { ...w, status } : w)))
      setViewing(v => (v && v.id === wo.id ? { ...v, status } : v))
    }
  }

  async function deleteWO(wo: WOSummary) {
    if (!window.confirm(`Delete work order ${wo.woNumber} and all ${wo.entryCount} of its entries? This cannot be undone.`)) return
    const res = await fetch(`/api/work-orders/${wo.id}`, { method: 'DELETE' })
    if (res.ok) {
      setWorkOrders(prev => prev.filter(w => w.id !== wo.id))
      setViewing(null)
    }
  }

  function exportExcel() {
    const params = new URLSearchParams()
    if (exportFrom) params.set('from', exportFrom)
    if (exportTo) params.set('to', exportTo)
    window.location.href = `/api/admin/work-orders/export${params.size ? `?${params}` : ''}`
  }

  const inputStyle = { width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem', border: '1px solid #C8CDD3', color: '#1B3A5C', fontSize: '1rem', background: '#fff', boxSizing: 'border-box' as const }
  const labelStyle: React.CSSProperties = { display: 'block', fontSize: '0.8125rem', fontWeight: 600, color: '#4E7FB5', marginBottom: '0.25rem' }
  const smallLabel: React.CSSProperties = { display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#717680', marginBottom: '0.25rem' }
  const historyWithChanges = history ? withChanges(history).reverse() : null

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1B3A5C', marginBottom: '2px' }}>Work Orders</h1>
          <p style={{ color: '#717680', fontSize: '0.875rem' }}>{openCount === 0 ? 'No work orders in progress' : `${openCount} in progress`}</p>
        </div>
        <button onClick={() => openForm(null)}
          style={{ padding: '0.625rem 1.125rem', background: ACCENT, color: '#fff', border: 'none', borderRadius: '0.625rem', fontWeight: 600, fontSize: '0.9375rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
          onMouseEnter={e => (e.currentTarget.style.background = ACCENT_HOVER)}
          onMouseLeave={e => (e.currentTarget.style.background = ACCENT)}
        >+ Log Progress</button>
      </div>

      {isAdmin && (
        <div style={{ background: '#fff', border: '1px solid #D4D7DC', borderRadius: '0.875rem', padding: '0.875rem 1rem', marginBottom: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label style={smallLabel}>From</label>
            <input type="date" value={exportFrom} onChange={e => setExportFrom(e.target.value)} style={{ ...inputStyle, fontSize: '0.875rem', width: 'auto' }} />
          </div>
          <div>
            <label style={smallLabel}>To</label>
            <input type="date" value={exportTo} onChange={e => setExportTo(e.target.value)} style={{ ...inputStyle, fontSize: '0.875rem', width: 'auto' }} />
          </div>
          <button onClick={exportExcel} style={{ padding: '0.55rem 1rem', background: '#1B3A5C', color: '#fff', border: 'none', borderRadius: '0.5rem', fontWeight: 600, fontSize: '0.875rem', cursor: 'pointer' }}>
            Export to Excel
          </button>
          <span style={{ fontSize: '0.75rem', color: '#8A8F96' }}>Leave dates blank to export everything.</span>
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {(['open', 'complete', 'all'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            style={{ padding: '0.375rem 0.875rem', borderRadius: '9999px', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer', border: '1px solid', borderColor: filter === f ? '#1B3A5C' : '#D4D7DC', background: filter === f ? '#1B3A5C' : '#fff', color: filter === f ? '#fff' : '#717680' }}>
            {f === 'open' ? 'In Progress' : f === 'complete' ? 'Complete' : 'All'}
          </button>
        ))}
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search WO # or material" style={{ ...inputStyle, fontSize: '0.875rem', flex: '1 1 12rem', width: 'auto' }} />
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', background: '#fff', borderRadius: '1rem', border: '1px solid #D4D7DC' }}>
          <p style={{ color: '#717680', fontSize: '0.9375rem', marginBottom: '0.75rem' }}>
            {workOrders.length === 0 ? 'No work orders logged yet.' : 'No work orders match.'}
          </p>
          {workOrders.length === 0 && (
            <button onClick={() => openForm(null)} style={{ color: ACCENT, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }}>Log the first one</button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {visible.map(wo => (
            <div key={wo.id} style={{ background: '#fff', borderRadius: '0.875rem', border: '1px solid #D4D7DC', overflow: 'hidden' }}>
              <button onClick={() => openHistory(wo)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '1rem 1.25rem', cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '1rem', fontWeight: 700, color: '#1B3A5C' }}>WO {wo.woNumber}</span>
                    <Badge status={wo.status} />
                  </div>
                  {wo.latest && <span style={{ fontSize: '0.75rem', color: '#8A8F96', flexShrink: 0 }}>{formatEntryDate(wo.latest.entryDate)}</span>}
                </div>
                {wo.latest?.items.map((i, idx) => (
                  <p key={idx} style={{ fontSize: '0.8125rem', color: '#1B3A5C', marginBottom: '2px' }}>
                    <span style={{ fontWeight: 600 }}>{i.material}</span>
                    <span style={{ color: '#717680' }}> — {i.qtyCompleted} done · {i.qtyInProcess} in process{i.scrap > 0 ? ` · ` : ''}</span>
                    {i.scrap > 0 && <span style={{ color: '#DC2626' }}>{i.scrap} scrap</span>}
                  </p>
                ))}
                <p style={{ fontSize: '0.75rem', color: '#B0B4B9', marginTop: '0.375rem' }}>
                  {wo.latest ? `Last update by ${wo.latest.submittedByName}` : 'No entries'} · {wo.entryCount} {wo.entryCount === 1 ? 'entry' : 'entries'} · tap for history
                </p>
              </button>
              {wo.status === 'open' && (
                <div style={{ borderTop: '1px solid #F0F2F5', padding: '0.5rem 1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button onClick={() => openForm(wo)} style={{ color: ACCENT, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem', padding: '0.25rem 0' }}>Update today →</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* History modal */}
      {viewing && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: '#fff', borderRadius: '1rem', width: '100%', maxWidth: '44rem', maxHeight: '88vh', display: 'flex', flexDirection: 'column', border: '1px solid #D4D7DC' }}>
            <div style={{ padding: '1.125rem 1.5rem', borderBottom: '1px solid #F0F2F5', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ fontWeight: 700, color: '#1B3A5C', fontSize: '1.0625rem' }}>WO {viewing.woNumber}</h2>
                <Badge status={viewing.status} />
              </div>
              <button onClick={() => setViewing(null)} aria-label="Close" style={{ color: '#8A8F96', background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.5rem', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', overscrollBehavior: 'contain', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {historyError && <p style={{ color: '#B91C1C', fontSize: '0.875rem' }}>{historyError}</p>}
              {!historyWithChanges && !historyError && <p style={{ color: '#8A8F96', fontSize: '0.875rem' }}>Loading history…</p>}
              {historyWithChanges?.map((entry, idx) => (
                <div key={entry.id} style={{ border: '1px solid #D4D7DC', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <div style={{ background: idx === 0 ? '#E0F2FE' : '#F0F2F5', padding: '0.5rem 0.875rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, color: '#1B3A5C', fontSize: '0.875rem' }}>{formatEntryDate(entry.entryDate)}{idx === 0 ? ' · latest' : ''}</span>
                    <span style={{ color: '#717680', fontSize: '0.75rem' }}>
                      {entry.submittedByName} · submitted {new Date(entry.createdAt).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
                      <thead>
                        <tr>
                          {['Item', 'Completed', 'In process', 'Scrap'].map((h, i) => (
                            <th key={h} style={{ padding: '0.375rem 0.75rem', textAlign: i === 0 ? 'left' : 'right', color: '#8A8F96', fontWeight: 600, fontSize: '0.6875rem', textTransform: 'uppercase' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {entry.items.map((i, k) => (
                          <tr key={k} style={{ borderTop: '1px solid #F0F2F5', verticalAlign: 'top' }}>
                            <td style={{ padding: '0.5rem 0.75rem', color: '#1B3A5C' }}>
                              <div style={{ fontWeight: 600 }}>{i.material}</div>
                              {i.detail && <div style={{ color: '#717680', fontSize: '0.75rem', marginTop: '2px' }}>{i.detail}</div>}
                            </td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', color: '#1B3A5C', whiteSpace: 'nowrap' }}>{i.qtyCompleted} <Change value={i.changeCompleted} /></td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', color: '#1B3A5C' }}>{i.qtyInProcess}</td>
                            <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', color: i.scrap > 0 ? '#DC2626' : '#1B3A5C', whiteSpace: 'nowrap' }}>{i.scrap} {i.scrap > 0 && <Change value={i.changeScrap} />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ padding: '0.875rem 1.5rem', borderTop: '1px solid #F0F2F5', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {isAdmin && (
                  <>
                    <button onClick={() => setStatus(viewing, viewing.status === 'open' ? 'complete' : 'open')}
                      style={{ padding: '0.5rem 0.875rem', fontSize: '0.8125rem', fontWeight: 600, background: '#F0F2F5', color: '#1B3A5C', border: '1px solid #D4D7DC', borderRadius: '0.5rem', cursor: 'pointer' }}>
                      {viewing.status === 'open' ? 'Mark complete' : 'Reopen'}
                    </button>
                    <button onClick={() => deleteWO(viewing)}
                      style={{ padding: '0.5rem 0.875rem', fontSize: '0.8125rem', fontWeight: 600, background: 'none', color: '#DC2626', border: '1px solid #FECACA', borderRadius: '0.5rem', cursor: 'pointer' }}>
                      Delete
                    </button>
                  </>
                )}
              </div>
              {viewing.status === 'open' && (
                <button onClick={() => openForm(viewing)} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 600, background: ACCENT, color: '#fff', border: 'none', borderRadius: '0.5rem', cursor: 'pointer' }}>Update today</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Log progress form */}
      {showForm && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ background: '#fff', borderRadius: '1rem', width: '100%', maxWidth: '40rem', maxHeight: '94vh', display: 'flex', flexDirection: 'column', border: '1px solid #D4D7DC' }}>
            <div style={{ padding: '1.125rem 1.5rem', borderBottom: '1px solid #F0F2F5', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={{ fontWeight: 700, color: '#1B3A5C', fontSize: '1.0625rem' }}>Log Work Order Progress</h2>
              <button onClick={() => setShowForm(false)} aria-label="Close" style={{ color: '#8A8F96', background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.5rem', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', overscrollBehavior: 'contain', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={labelStyle}>Date</label>
                  <input type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Work Order #</label>
                  <input value={woNumber} onChange={e => onWoNumberChange(e.target.value)} list="wo-open-list" inputMode="numeric" placeholder="e.g. 123456" style={inputStyle} />
                  <datalist id="wo-open-list">
                    {workOrders.filter(w => w.status === 'open').map(w => <option key={w.id} value={w.woNumber} />)}
                  </datalist>
                </div>
              </div>

              {woNumber.trim() && (
                <div style={{ fontSize: '0.8125rem', padding: '0.625rem 0.875rem', borderRadius: '0.5rem', background: prefilledFrom ? '#E0F2FE' : '#E0E4E9', color: '#1B3A5C' }}>
                  {prefilledFrom?.latest
                    ? <>Continuing from <b>{formatEntryDate(prefilledFrom.latest.entryDate)}</b> ({prefilledFrom.latest.submittedByName}). Update the totals below to where things stand now.{prefilledFrom.status === 'complete' && <> This work order was marked complete — submitting will reopen it.</>}</>
                    : <>New work order. Enter totals to date for each item.</>}
                </div>
              )}

              <datalist id="wo-materials">{materials.map(m => <option key={m} value={m} />)}</datalist>

              {items.map((item, i) => (
                <div key={i} style={{ border: '1px solid #D4D7DC', borderRadius: '0.75rem', padding: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#1B3A5C' }}>Item {i + 1}</span>
                    {items.length > 1 && (
                      <button onClick={() => setItems(prev => prev.filter((_, idx) => idx !== i))} style={{ background: 'none', border: 'none', color: '#B0B4B9', cursor: 'pointer', fontSize: '0.8125rem' }}>Remove</button>
                    )}
                  </div>
                  <input value={item.material} onChange={e => updateItem(i, 'material', e.target.value)} list="wo-materials" placeholder="Material, e.g. 13mm FRP panels" style={inputStyle} />
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                    <div>
                      <label style={smallLabel}>Completed</label>
                      <input type="number" min={0} inputMode="numeric" value={item.qtyCompleted} onChange={e => updateItem(i, 'qtyCompleted', e.target.value)} placeholder="0" style={inputStyle} />
                    </div>
                    <div>
                      <label style={smallLabel}>In process</label>
                      <input type="number" min={0} inputMode="numeric" value={item.qtyInProcess} onChange={e => updateItem(i, 'qtyInProcess', e.target.value)} placeholder="0" style={inputStyle} />
                    </div>
                    <div>
                      <label style={smallLabel}>Scrap</label>
                      <input type="number" min={0} inputMode="numeric" value={item.scrap} onChange={e => updateItem(i, 'scrap', e.target.value)} placeholder="0" style={inputStyle} />
                    </div>
                  </div>
                  <div>
                    <label style={{ ...smallLabel, color: scrapRoseWithOldDetail(item) ? '#B45309' : smallLabel.color }}>Detail{scrapRoseWithOldDetail(item) ? ' (scrap went up, update this)' : Number(item.scrap) > 0 ? ' (required for scrap)' : ' (optional)'}</label>
                    <textarea value={item.detail} onChange={e => updateItem(i, 'detail', e.target.value)} rows={2} placeholder={Number(item.scrap) > 0 ? 'What happened to the scrapped piece(s)?' : 'Notes'} style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} />
                  </div>
                </div>
              ))}

              <button onClick={() => setItems(prev => [...prev, emptyItem()])} style={{ alignSelf: 'flex-start', color: '#4E7FB5', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }}>+ Add item</button>

              <p style={{ fontSize: '0.75rem', color: '#8A8F96' }}>Completed and scrap are running totals for the whole work order. In process is what&apos;s on the floor right now.</p>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9375rem', color: '#1B3A5C', cursor: 'pointer' }}>
                <input type="checkbox" checked={markComplete} onChange={e => setMarkComplete(e.target.checked)} style={{ width: '1.125rem', height: '1.125rem' }} />
                This work order is finished
              </label>

              {formError && <p style={{ fontSize: '0.875rem', color: '#B91C1C' }}>{formError}</p>}
            </div>
            <div style={{ padding: '0.875rem 1.5rem', borderTop: '1px solid #F0F2F5', display: 'flex', justifyContent: 'flex-end', gap: '0.625rem' }}>
              <button onClick={() => setShowForm(false)} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 500, color: '#717680', background: 'none', border: 'none', cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleSubmit} disabled={submitting}
                style={{ padding: '0.625rem 1.25rem', fontSize: '0.9375rem', fontWeight: 600, background: ACCENT, color: '#fff', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', opacity: submitting ? 0.6 : 1 }}>
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
