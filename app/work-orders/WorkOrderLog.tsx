'use client'

import { useMemo, useState } from 'react'
import { formatEntryDate, withChanges, type WOEntry, type WOSummary } from '@/lib/workOrders'

interface FormItem { material: string; qtyCompleted: string; qtyInProcess: string; scrap: string; detail: string }

const emptyItem = (): FormItem => ({ material: '', qtyCompleted: '', qtyInProcess: '', scrap: '', detail: '' })

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const STATUS_LABEL: Record<string, string> = { open: 'In progress', complete: 'Complete' }

function Badge({ status }: { status: string }) {
  const s = status === 'complete' ? 'complete' : 'open'
  return <span className={`cd-badge cd-badge--${s}`}>{STATUS_LABEL[s]}</span>
}

function Change({ value }: { value: number | null }) {
  const base: React.CSSProperties = { fontFamily: 'var(--cd-font-mono)', fontSize: 12, marginLeft: 6 }
  if (value === null) return <span style={{ ...base, fontFamily: 'var(--cd-font-body)', color: 'var(--cd-blue-bright)' }}>new</span>
  if (value === 0) return <span style={{ ...base, color: '#A0A6AD' }}>—</span>
  return <span style={{ ...base, fontWeight: 500, color: value > 0 ? 'var(--cd-success)' : 'var(--cd-danger)' }}>{value > 0 ? `+${value}` : value}</span>
}

const num: React.CSSProperties = { fontFamily: 'var(--cd-font-mono)', fontWeight: 500, color: 'var(--cd-text)' }

function CloseIcon() {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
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

  const historyWithChanges = history ? withChanges(history).reverse() : null
  const thStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--cd-text-muted)' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontFamily: 'var(--cd-font-display)', fontWeight: 700, fontSize: 32, lineHeight: 1.1, color: 'var(--cd-navy)' }}>Work Orders</h1>
          <p style={{ margin: '4px 0 0', color: 'var(--cd-text-muted)', fontSize: 14 }}>{openCount === 0 ? 'No work orders in progress' : `${openCount} in progress`}</p>
        </div>
        <button type="button" onClick={() => openForm(null)} className="cd-btn cd-btn--primary">+ Log Progress</button>
      </div>

      {isAdmin && (
        <div className="cd-card" style={{ padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div>
            <label htmlFor="wo-export-from" className="cd-label">From</label>
            <input id="wo-export-from" type="date" value={exportFrom} onChange={e => setExportFrom(e.target.value)} className="cd-input" style={{ width: 'auto', fontSize: 15 }} />
          </div>
          <div>
            <label htmlFor="wo-export-to" className="cd-label">To</label>
            <input id="wo-export-to" type="date" value={exportTo} onChange={e => setExportTo(e.target.value)} className="cd-input" style={{ width: 'auto', fontSize: 15 }} />
          </div>
          <button type="button" onClick={exportExcel} className="cd-btn cd-btn--secondary">Export to Excel</button>
          <span style={{ fontSize: 13, color: 'var(--cd-text-faint)', alignSelf: 'center' }}>Leave dates blank to export everything.</span>
        </div>
      )}

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['open', 'complete', 'all'] as const).map(f => (
          <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className="cd-pill">
            {f === 'open' ? 'In Progress' : f === 'complete' ? 'Complete' : 'All'}
          </button>
        ))}
        <input value={search} onChange={e => setSearch(e.target.value)} aria-label="Search work orders" placeholder="Search WO # or material" className="cd-input" style={{ flex: '1 1 12rem', width: 'auto', fontSize: 15 }} />
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div className="cd-card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
          <p style={{ margin: '0 0 8px', color: 'var(--cd-text-muted)', fontSize: 15 }}>
            {workOrders.length === 0 ? 'No work orders logged yet.' : 'No work orders match.'}
          </p>
          {workOrders.length === 0 && (
            <button type="button" onClick={() => openForm(null)} className="cd-btn cd-btn--ghost">Log the first one</button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visible.map(wo => (
            <div key={wo.id} className="cd-card cd-card--link" style={{ overflow: 'hidden' }}>
              <button type="button" onClick={() => openHistory(wo)} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '14px 16px', cursor: 'pointer', font: 'inherit', color: 'inherit' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontFamily: 'var(--cd-font-display)', fontSize: 19, fontWeight: 600, color: 'var(--cd-navy)' }}>WO <span style={{ fontFamily: 'var(--cd-font-mono)', fontSize: 17 }}>{wo.woNumber}</span></span>
                    <Badge status={wo.status} />
                  </div>
                  {wo.latest && <span style={{ fontSize: 13, color: 'var(--cd-text-faint)', flexShrink: 0 }}>{formatEntryDate(wo.latest.entryDate)}</span>}
                </div>
                {wo.latest?.items.map((i, idx) => (
                  <p key={idx} style={{ margin: '0 0 3px', fontSize: 14, color: 'var(--cd-text-muted)' }}>
                    <span style={{ fontWeight: 600, color: 'var(--cd-text)' }}>{i.material}</span>
                    {' — '}<span style={num}>{i.qtyCompleted}</span> done · <span style={num}>{i.qtyInProcess}</span> in process
                    {i.scrap > 0 && <> · <span style={{ ...num, color: 'var(--cd-danger)' }}>{i.scrap}</span> <span style={{ color: 'var(--cd-danger)' }}>scrap</span></>}
                  </p>
                ))}
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--cd-text-faint)' }}>
                  {wo.latest ? `Last update by ${wo.latest.submittedByName}` : 'No entries'} · {wo.entryCount} {wo.entryCount === 1 ? 'entry' : 'entries'} · tap for history
                </p>
              </button>
              {wo.status === 'open' && (
                <div style={{ borderTop: '1px solid var(--cd-divider)', padding: '4px 8px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => openForm(wo)} className="cd-btn cd-btn--ghost">Update today →</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* History modal */}
      {viewing && (
        <div className="cd-modal-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="wo-history-title" className="cd-modal" style={{ maxWidth: '44rem' }}>
            <div className="cd-modal__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 id="wo-history-title" className="cd-modal__title">WO <span style={{ fontFamily: 'var(--cd-font-mono)', fontSize: '0.85em' }}>{viewing.woNumber}</span></h2>
                <Badge status={viewing.status} />
              </div>
              <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="cd-modal__close"><CloseIcon /></button>
            </div>
            <div className="cd-modal__body">
              {historyError && <p style={{ margin: 0, color: 'var(--cd-danger)', fontSize: 14 }}>{historyError}</p>}
              {!historyWithChanges && !historyError && <p style={{ margin: 0, color: 'var(--cd-text-faint)', fontSize: 14 }}>Loading history…</p>}
              {historyWithChanges?.map((entry, idx) => (
                <div key={entry.id} className="cd-card" style={{ overflow: 'hidden' }}>
                  <div style={{ background: idx === 0 ? 'var(--cd-blue-tint)' : '#F1F2F4', padding: '8px 12px', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--cd-divider)' }}>
                    <span style={{ fontWeight: 700, color: 'var(--cd-navy)', fontSize: 14 }}>{formatEntryDate(entry.entryDate)}{idx === 0 ? ' · latest' : ''}</span>
                    <span style={{ color: 'var(--cd-text-muted)', fontSize: 13 }}>
                      {entry.submittedByName} · submitted {new Date(entry.createdAt).toLocaleString([], { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                      <thead>
                        <tr>
                          {['Item', 'Completed', 'In process', 'Scrap'].map((h, i) => (
                            <th key={h} style={{ ...thStyle, textAlign: i === 0 ? 'left' : 'right' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {entry.items.map((i, k) => (
                          <tr key={k} style={{ borderTop: '1px solid var(--cd-divider)', verticalAlign: 'top' }}>
                            <td style={{ padding: '8px 12px', color: 'var(--cd-text)' }}>
                              <div style={{ fontWeight: 600 }}>{i.material}</div>
                              {i.detail && <div style={{ color: 'var(--cd-text-muted)', fontSize: 13, marginTop: 2 }}>{i.detail}</div>}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}><span style={num}>{i.qtyCompleted}</span><Change value={i.changeCompleted} /></td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}><span style={num}>{i.qtyInProcess}</span></td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}><span style={{ ...num, color: i.scrap > 0 ? 'var(--cd-danger)' : 'var(--cd-text)' }}>{i.scrap}</span>{i.scrap > 0 && <Change value={i.changeScrap} />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
            <div className="cd-modal__foot">
              <div style={{ display: 'flex', gap: 8 }}>
                {isAdmin && (
                  <>
                    <button type="button" onClick={() => setStatus(viewing, viewing.status === 'open' ? 'complete' : 'open')} className="cd-btn cd-btn--secondary cd-btn--sm">
                      {viewing.status === 'open' ? 'Mark complete' : 'Reopen'}
                    </button>
                    <button type="button" onClick={() => deleteWO(viewing)} className="cd-btn cd-btn--danger cd-btn--sm">Delete</button>
                  </>
                )}
              </div>
              {viewing.status === 'open' && (
                <button type="button" onClick={() => openForm(viewing)} className="cd-btn cd-btn--primary">Update today</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Log progress form */}
      {showForm && (
        <div className="cd-modal-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="wo-form-title" className="cd-modal" style={{ maxWidth: '45rem' }}>
            <div className="cd-modal__head">
              <h2 id="wo-form-title" className="cd-modal__title">Log Work Order Progress</h2>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Close" className="cd-modal__close"><CloseIcon /></button>
            </div>
            <div className="cd-modal__body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                <div>
                  <label htmlFor="wo-date" className="cd-label">Date</label>
                  <input id="wo-date" type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} className="cd-input" />
                </div>
                <div>
                  <label htmlFor="wo-number" className="cd-label">Work order #</label>
                  <input id="wo-number" value={woNumber} onChange={e => onWoNumberChange(e.target.value)} list="wo-open-list" inputMode="numeric" placeholder="123456" className="cd-input cd-input--num" style={{ fontSize: 18 }} />
                  <datalist id="wo-open-list">
                    {workOrders.filter(w => w.status === 'open').map(w => <option key={w.id} value={w.woNumber} />)}
                  </datalist>
                </div>
              </div>

              {woNumber.trim() && (
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 'var(--cd-radius-sm)', fontSize: 14, lineHeight: 1.45, color: 'var(--cd-navy)', background: prefilledFrom ? 'var(--cd-blue-tint)' : '#EEF0F2', border: `1px solid ${prefilledFrom ? 'var(--cd-blue-ring)' : 'var(--cd-border)'}` }}>
                  {prefilledFrom && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--cd-blue)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3" /><path d="M18 3v4h-4M6 21v-4h4" /></svg>}
                  <span>
                    {prefilledFrom?.latest
                      ? <>Continuing from <b>{formatEntryDate(prefilledFrom.latest.entryDate)}</b> ({prefilledFrom.latest.submittedByName}). Update the totals to where things stand now.{prefilledFrom.status === 'complete' && <> This work order was marked complete — submitting will reopen it.</>}</>
                      : <>New work order. Enter totals to date for each item.</>}
                  </span>
                </div>
              )}

              <datalist id="wo-materials">{materials.map(m => <option key={m} value={m} />)}</datalist>

              <div className="cd-item-grid cd-item-head" aria-hidden="true">
                <span className="cd-label">Material</span><span className="cd-label">Completed</span><span className="cd-label">In process</span><span className="cd-label">Scrap</span><span />
              </div>

              {items.map((item, i) => {
                const scrapping = Number(item.scrap) > 0
                const stale = scrapRoseWithOldDetail(item)
                return (
                  <div key={i} className="cd-card cd-item-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="cd-item-title" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontFamily: 'var(--cd-font-display)', fontWeight: 600, fontSize: 17, color: 'var(--cd-navy)' }}>Item {i + 1}</span>
                      {items.length > 1 && <button type="button" onClick={() => setItems(prev => prev.filter((_, idx) => idx !== i))} className="cd-btn cd-btn--ghost cd-btn--sm" style={{ color: 'var(--cd-text-faint)' }}>Remove</button>}
                    </div>
                    <div className="cd-item-grid">
                      <div className="cd-item-material">
                        <label htmlFor={`wo-mat-${i}`} className="cd-label cd-item-field-label">Material</label>
                        <input id={`wo-mat-${i}`} value={item.material} onChange={e => updateItem(i, 'material', e.target.value)} list="wo-materials" placeholder="13mm FRP panels" className="cd-input" />
                      </div>
                      <div>
                        <label htmlFor={`wo-done-${i}`} className="cd-label cd-item-field-label">Completed</label>
                        <input id={`wo-done-${i}`} type="number" min={0} inputMode="numeric" value={item.qtyCompleted} onChange={e => updateItem(i, 'qtyCompleted', e.target.value)} placeholder="0" className="cd-input cd-input--num cd-item-num" />
                      </div>
                      <div>
                        <label htmlFor={`wo-proc-${i}`} className="cd-label cd-item-field-label">In process</label>
                        <input id={`wo-proc-${i}`} type="number" min={0} inputMode="numeric" value={item.qtyInProcess} onChange={e => updateItem(i, 'qtyInProcess', e.target.value)} placeholder="0" className="cd-input cd-input--num cd-item-num" />
                      </div>
                      <div>
                        <label htmlFor={`wo-scrap-${i}`} className="cd-label cd-item-field-label" style={scrapping ? { color: 'var(--cd-danger)' } : undefined}>Scrap</label>
                        <input id={`wo-scrap-${i}`} type="number" min={0} inputMode="numeric" value={item.scrap} onChange={e => updateItem(i, 'scrap', e.target.value)} placeholder="0" className={`cd-input cd-input--num cd-item-num${scrapping ? ' cd-input--scrap' : ''}`} />
                      </div>
                      <div className="cd-item-remove">
                        {items.length > 1 && (
                          <button type="button" onClick={() => setItems(prev => prev.filter((_, idx) => idx !== i))} aria-label={`Remove item ${i + 1}`} className="cd-btn cd-btn--ghost" style={{ width: 44, padding: 0, color: 'var(--cd-text-faint)' }}>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`wo-detail-${i}`} className="cd-label" style={stale ? { color: '#92400E' } : scrapping ? { color: 'var(--cd-danger)' } : undefined}>
                        Detail{stale ? ' · scrap went up, update this' : scrapping ? ' · required for scrap' : <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}> (optional)</span>}
                      </label>
                      <textarea id={`wo-detail-${i}`} value={item.detail} onChange={e => updateItem(i, 'detail', e.target.value)} rows={scrapping ? 2 : 1} placeholder={scrapping ? 'What happened to the scrapped piece(s)?' : 'Notes'} className={`cd-input${stale ? ' cd-input--attention' : ''}`} style={{ fontSize: 15 }} />
                    </div>
                  </div>
                )
              })}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setItems(prev => [...prev, emptyItem()])} className="cd-btn cd-btn--dashed">+ Add item</button>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--cd-text-muted)', flex: '1 1 16rem' }}>Completed and scrap are running totals for the whole work order. In process is what&apos;s on the floor right now.</p>
              </div>

              <label className="cd-card" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '0 14px', fontSize: 15, fontWeight: 500, color: 'var(--cd-text)', cursor: 'pointer' }}>
                <input type="checkbox" checked={markComplete} onChange={e => setMarkComplete(e.target.checked)} style={{ width: 20, height: 20, margin: 0, accentColor: 'var(--cd-blue)' }} />
                This work order is finished
              </label>

              {formError && <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--cd-danger)', fontWeight: 500 }}>{formError}</p>}
            </div>
            <div className="cd-modal__foot" style={{ justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowForm(false)} className="cd-btn cd-btn--secondary">Cancel</button>
              <button type="button" onClick={handleSubmit} disabled={submitting} className="cd-btn cd-btn--primary" style={{ minWidth: 140, flex: '0 1 auto' }}>
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
