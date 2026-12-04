'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronRightIcon } from '@/app/components/ui/icons'

interface ChecklistItem { label: string; checked: boolean }
interface Checklist {
  id: number
  bcSoNumber: string
  customerName: string
  department: string
  items: string
  overallStatus: string
  notes: string | null
  photoUrls: string | null
  createdAt: string
  user: { name: string }
}

const MAX_PHOTOS = 5

// Resize an image File to max 1600px longest side, JPEG 0.85.
// Drops EXIF as a side effect of canvas re-encoding.
async function compressImage(file: File): Promise<File> {
  const MAX = 1600
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = reject
      i.src = objectUrl
    })
    const scale = Math.min(1, MAX / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.85)
    )
    if (!blob) return file
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

const DEPARTMENTS = ['General', 'Production', 'Quality', 'Safety', 'Warehouse', 'Maintenance', 'Administration', 'Business Central']

const DEPT_COLORS: Record<string, { bg: string; color: string }> = {
  Production:         { bg: '#E8EFF8', color: '#1D569E' },
  Quality:            { bg: '#FEF9C3', color: '#CA8A04' },
  Safety:             { bg: '#FEE2E2', color: '#DC2626' },
  Warehouse:          { bg: '#D1FAE5', color: '#059669' },
  Maintenance:        { bg: '#EDE9FE', color: '#7C3AED' },
  'Business Central': { bg: '#FFF7ED', color: '#EA580C' },
  Administration:     { bg: '#FFE4E6', color: '#E11D48' },
  General:            { bg: '#F1F2F4', color: '#494B4D' },
}

const DEFAULT_ITEMS: ChecklistItem[] = [
  { label: 'Correct product / item matches Sales Order', checked: false },
  { label: 'Quantity matches Sales Order', checked: false },
  { label: 'Product labelling complete and correct', checked: false },
  { label: 'Packaging condition acceptable', checked: false },
  { label: 'Certificate of Conformance included (if required)', checked: false },
  { label: 'Dangerous goods documentation complete (if applicable)', checked: false },
  { label: 'Customer special instructions noted and actioned', checked: false },
  { label: 'Driver / carrier details confirmed', checked: false },
]

function Badge({ label, style }: { label: string; style: { bg: string; color: string } }) {
  return (
    <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 3, background: style.bg, color: style.color, whiteSpace: 'nowrap' }}>
      {label}
    </span>
  )
}

function CheckIcon({ size = 12 }: { size?: number }) {
  return <svg width={size} height={size} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
}

function CloseIcon({ size = 20 }: { size?: number }) {
  return <svg width={size} height={size} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
}

function PlusIcon() {
  return <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 5v14M5 12h14" /></svg>
}

function PassBadge({ pass }: { pass: boolean }) {
  return (
    <span className={`cd-badge ${pass ? 'cd-badge--complete' : ''}`} style={pass ? { display: 'inline-flex', alignItems: 'center', gap: 4 } : { display: 'inline-flex', alignItems: 'center', gap: 4, background: '#FEE2E2', color: '#991B1B' }}>
      {pass ? <CheckIcon size={11} /> : <CloseIcon size={11} />}{pass ? 'Pass' : 'Fail'}
    </span>
  )
}

// Show "SO " before the number unless it already starts with SO.
function soPrefix(n: string) {
  return /^so/i.test(n.trim()) ? '' : 'SO '
}

// Big pass/fail marker at the start of each list row.
function StatusSquare({ pass }: { pass: boolean }) {
  return (
    <span aria-hidden="true" style={{ flex: 'none', width: 40, height: 40, borderRadius: 'var(--cd-radius-sm)', background: pass ? '#DCFCE7' : '#FEE2E2', color: pass ? 'var(--cd-success)' : 'var(--cd-danger)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {pass ? <CheckIcon size={20} /> : <CloseIcon size={18} />}
    </span>
  )
}

export default function DispatchList({ initialChecklists }: { initialChecklists: Checklist[] }) {
  const [checklists, setChecklists] = useState<Checklist[]>(initialChecklists)
  const [showForm, setShowForm] = useState(false)
  const [viewing, setViewing] = useState<Checklist | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState({ bcSoNumber: '', customerName: '', department: 'Warehouse', notes: '' })
  const [items, setItems] = useState<ChecklistItem[]>(DEFAULT_ITEMS.map(i => ({ ...i })))
  const [photos, setPhotos] = useState<File[]>([])
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([])
  const [compressing, setCompressing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Revoke object URLs on unmount or when previews change
  useEffect(() => {
    return () => {
      photoPreviews.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function toggleItem(i: number) {
    setItems(prev => prev.map((item, idx) => idx === i ? { ...item, checked: !item.checked } : item))
  }

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    // Reset the input so the same file can be selected again after removal
    if (fileInputRef.current) fileInputRef.current.value = ''
    if (files.length === 0) return

    const remaining = MAX_PHOTOS - photos.length
    if (remaining <= 0) return
    const toAdd = files.slice(0, remaining)

    setCompressing(true)
    try {
      const compressed: File[] = []
      for (const f of toAdd) {
        try {
          compressed.push(await compressImage(f))
        } catch (err) {
          console.error('[dispatch] compression failed:', err)
          // Fall back to the original file if compression fails
          compressed.push(f)
        }
      }
      const newPreviews = compressed.map((f) => URL.createObjectURL(f))
      setPhotos((prev) => [...prev, ...compressed])
      setPhotoPreviews((prev) => [...prev, ...newPreviews])
    } finally {
      setCompressing(false)
    }
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index))
    setPhotoPreviews((prev) => {
      const url = prev[index]
      if (url) URL.revokeObjectURL(url)
      return prev.filter((_, i) => i !== index)
    })
  }

  function resetForm() {
    photoPreviews.forEach((url) => URL.revokeObjectURL(url))
    setForm({ bcSoNumber: '', customerName: '', department: 'Warehouse', notes: '' })
    setItems(DEFAULT_ITEMS.map(i => ({ ...i })))
    setPhotos([])
    setPhotoPreviews([])
  }

  const allChecked = items.every(i => i.checked)
  const checkedCount = items.filter(i => i.checked).length

  async function handleSubmit() {
    if (!form.bcSoNumber.trim()) { setFormError('BC Sales Order number is required.'); return }
    if (!form.customerName.trim()) { setFormError('Customer name is required.'); return }
    if (photos.length < 1) { setFormError('At least one photo is required.'); return }
    setFormError('')
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('bcSoNumber', form.bcSoNumber)
      fd.append('customerName', form.customerName)
      fd.append('department', form.department)
      fd.append('notes', form.notes)
      fd.append('items', JSON.stringify(items))
      photos.forEach((p) => fd.append('photos', p))

      const res = await fetch('/api/dispatch', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok) { setFormError(data.error ?? 'Submission failed.'); return }
      setChecklists(prev => [data, ...prev])
      setShowForm(false)
      resetForm()
    } finally {
      setSubmitting(false)
    }
  }

  const blocked = submitting || compressing || photos.length === 0

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 className="cd-page-title">Dispatch Checklists</h1>
          <p className="cd-page-sub">{checklists.length === 0 ? 'No checklists submitted yet' : `${checklists.length} checklist${checklists.length === 1 ? '' : 's'}`}</p>
        </div>
        <button type="button" className="cd-btn cd-btn--primary" onClick={() => { setShowForm(true); setFormError(''); resetForm() }}>
          <PlusIcon /> New Checklist
        </button>
      </div>

      {checklists.length === 0 ? (
        <div className="cd-card" style={{ textAlign: 'center', padding: '4rem 1rem' }}>
          <div style={{ width: 56, height: 56, borderRadius: 'var(--cd-radius)', background: 'var(--cd-production-tint)', color: 'var(--cd-production)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
            <svg width="26" height="26" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </div>
          <p style={{ margin: '0 0 12px', color: 'var(--cd-text-muted)', fontSize: 15 }}>No dispatch checklists yet.</p>
          <button type="button" className="cd-btn cd-btn--secondary" onClick={() => setShowForm(true)}>Start your first checklist</button>
        </div>
      ) : (
        <div className="cd-doc-list">
          {checklists.map(cl => {
            const parsed: ChecklistItem[] = JSON.parse(cl.items)
            const done = parsed.filter(i => i.checked).length
            const isPass = cl.overallStatus === 'pass'
            const ds = DEPT_COLORS[cl.department] ?? DEPT_COLORS.General
            return (
              <button key={cl.id} type="button" onClick={() => setViewing(cl)} className="cd-doc-row cd-doc-row--button" style={{ alignItems: 'flex-start', paddingTop: 14, paddingBottom: 14 }}>
                <StatusSquare pass={isPass} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
                    <span className="cd-doc-row__title">{soPrefix(cl.bcSoNumber)}<span style={{ fontFamily: 'var(--cd-font-mono)', fontWeight: 500 }}>{cl.bcSoNumber}</span></span>
                    <span style={{ flex: 'none', fontSize: 13, color: 'var(--cd-text-faint)' }}>{new Date(cl.createdAt).toLocaleDateString()}</span>
                  </span>
                  <span className="cd-doc-row__meta" style={{ color: 'var(--cd-text-muted)', fontSize: 14 }}>{cl.customerName}</span>
                  <span className="cd-doc-row__meta" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
                    <Badge label={cl.department} style={ds} />
                    <PassBadge pass={isPass} />
                    <span><span style={{ fontFamily: 'var(--cd-font-mono)' }}>{done}/{parsed.length}</span> checks · by {cl.user.name}</span>
                  </span>
                </span>
                <ChevronRightIcon size={18} className="cd-tile__chevron" />
              </button>
            )
          })}
        </div>
      )}

      {/* View modal */}
      {viewing && (() => {
        const parsed: ChecklistItem[] = JSON.parse(viewing.items)
        const isPass = viewing.overallStatus === 'pass'
        return (
          <div className="cd-modal-overlay">
            <div className="cd-modal" role="dialog" aria-modal="true" aria-labelledby="dispatch-view-title" style={{ maxWidth: '40rem' }}>
              <div className="cd-modal__head" style={{ alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0, paddingTop: 6 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <Badge label={viewing.department} style={DEPT_COLORS[viewing.department] ?? DEPT_COLORS.General} />
                    <PassBadge pass={isPass} />
                  </div>
                  <h2 id="dispatch-view-title" className="cd-modal__title" style={{ fontSize: 22, lineHeight: 1.2 }}>
                    {soPrefix(viewing.bcSoNumber)}<span style={{ fontFamily: 'var(--cd-font-mono)', fontWeight: 500 }}>{viewing.bcSoNumber}</span> — {viewing.customerName}
                  </h2>
                </div>
                <button type="button" onClick={() => setViewing(null)} className="cd-modal__close" aria-label="Close"><CloseIcon /></button>
              </div>
              <div className="cd-modal__body" style={{ gap: 8 }}>
                {parsed.map((item, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 44, padding: '8px 12px', borderRadius: 'var(--cd-radius-sm)', background: item.checked ? '#F0FDF4' : '#FEF2F2', border: `1px solid ${item.checked ? '#BBF7D0' : '#FECACA'}` }}>
                    <span aria-hidden="true" style={{ flex: 'none', width: 22, height: 22, borderRadius: 3, background: item.checked ? 'var(--cd-success)' : 'var(--cd-danger)', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {item.checked ? <CheckIcon size={13} /> : <CloseIcon size={12} />}
                    </span>
                    <span style={{ fontSize: 15, color: item.checked ? '#166534' : '#991B1B' }}>
                      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{item.checked ? 'Passed: ' : 'Failed: '}</span>{item.label}
                    </span>
                  </div>
                ))}
                {viewing.photoUrls && (() => {
                  let urls: string[] = []
                  try { urls = JSON.parse(viewing.photoUrls) } catch { urls = [] }
                  if (urls.length === 0) return null
                  return (
                    <div style={{ marginTop: 10 }}>
                      <p className="cd-label">Photos ({urls.length})</p>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8 }}>
                        {urls.map((url, i) => (
                          <a key={i} href={url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', aspectRatio: '1', borderRadius: 'var(--cd-radius-sm)', overflow: 'hidden', border: '1px solid var(--cd-border)', background: 'var(--cd-divider)' }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={`Dispatch photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )
                })()}
                {viewing.notes && (
                  <div className="cd-card" style={{ marginTop: 10, padding: '12px 14px', background: '#F8F9FA' }}>
                    <p className="cd-label">Notes</p>
                    <p style={{ margin: 0, fontSize: 15, color: 'var(--cd-text)' }}>{viewing.notes}</p>
                  </div>
                )}
                <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--cd-text-faint)' }}>Submitted by {viewing.user.name} on {new Date(viewing.createdAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
              </div>
              <div className="cd-modal__foot" style={{ justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setViewing(null)} className="cd-btn cd-btn--secondary">Close</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* New checklist form modal */}
      {showForm && (
        <div className="cd-modal-overlay">
          <div className="cd-modal" role="dialog" aria-modal="true" aria-labelledby="dispatch-form-title" style={{ maxWidth: '40rem' }}>
            <div className="cd-modal__head">
              <h2 id="dispatch-form-title" className="cd-modal__title">New Dispatch Checklist</h2>
              <button type="button" onClick={() => setShowForm(false)} className="cd-modal__close" aria-label="Close"><CloseIcon /></button>
            </div>
            <div className="cd-modal__body" style={{ gap: 18 }}>
              <div className="cd-form-2col">
                <div>
                  <label htmlFor="dispatch-so" className="cd-label">BC Sales Order No.</label>
                  <input id="dispatch-so" className="cd-input" style={{ fontFamily: 'var(--cd-font-mono)' }} value={form.bcSoNumber} onChange={e => setForm(f => ({ ...f, bcSoNumber: e.target.value }))} placeholder="e.g. SO-2024-0456" autoCapitalize="characters" />
                </div>
                <div>
                  <label htmlFor="dispatch-dept" className="cd-label">Department</label>
                  <select id="dispatch-dept" className="cd-input" value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))}>
                    {DEPARTMENTS.map(d => <option key={d}>{d}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="dispatch-customer" className="cd-label">Customer Name</label>
                <input id="dispatch-customer" className="cd-input" value={form.customerName} onChange={e => setForm(f => ({ ...f, customerName: e.target.value }))} placeholder="e.g. Acme Industries" />
              </div>

              {/* Checklist items */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="cd-label" style={{ marginBottom: 0 }}>Dispatch Checks</span>
                  <span style={{ fontFamily: 'var(--cd-font-mono)', fontSize: 14, fontWeight: 500, color: allChecked ? 'var(--cd-success)' : 'var(--cd-text-muted)' }}>{checkedCount} / {items.length}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {items.map((item, i) => (
                    <button key={i} onClick={() => toggleItem(i)} type="button" aria-pressed={item.checked} className="cd-check-row">
                      <span aria-hidden="true" className="cd-check-row__box">
                        {item.checked && <CheckIcon size={13} />}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="dispatch-notes" className="cd-label">Notes (optional)</label>
                <textarea id="dispatch-notes" className="cd-input" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Any additional notes or exceptions..." rows={2} />
              </div>

              {/* Photo capture */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="cd-label" style={{ marginBottom: 0 }}>Photos <span style={{ color: 'var(--cd-danger)' }}>*</span></span>
                  <span style={{ fontFamily: 'var(--cd-font-mono)', fontSize: 14, color: 'var(--cd-text-muted)' }}>{photos.length} / {MAX_PHOTOS}</span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handlePhotoSelect}
                />

                <button
                  type="button"
                  className="cd-btn cd-btn--dashed"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={compressing || photos.length >= MAX_PHOTOS}
                  style={{ width: '100%', minHeight: 52 }}
                >
                  <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  {compressing
                    ? 'Processing...'
                    : photos.length >= MAX_PHOTOS
                      ? 'Maximum reached'
                      : photos.length === 0
                        ? 'Take or upload photos'
                        : 'Add another photo'}
                </button>

                {photoPreviews.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 8, marginTop: 10 }}>
                    {photoPreviews.map((url, i) => (
                      <div key={i} style={{ position: 'relative', aspectRatio: '1', borderRadius: 'var(--cd-radius-sm)', overflow: 'hidden', border: '1px solid var(--cd-border)', background: 'var(--cd-divider)' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        <button
                          type="button"
                          onClick={() => removePhoto(i)}
                          aria-label={`Remove photo ${i + 1}`}
                          style={{ position: 'absolute', top: 4, right: 4, width: 32, height: 32, borderRadius: '50%', background: 'rgba(7, 26, 48, 0.75)', color: '#FFFFFF', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
                        >
                          <CloseIcon size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {formError && (
                <p role="alert" style={{ margin: 0, padding: '10px 12px', borderRadius: 'var(--cd-radius-sm)', fontSize: 14, fontWeight: 500, background: '#FEF2F2', border: '1px solid #F1B5B5', color: 'var(--cd-danger)' }}>{formError}</p>
              )}
            </div>
            <div className="cd-modal__foot">
              <span style={{ fontSize: 14, fontWeight: 600, color: allChecked ? 'var(--cd-success)' : 'var(--cd-production)' }}>
                {allChecked ? '✓ All checks passed — ready to dispatch' : `${items.length - checkedCount} check${items.length - checkedCount === 1 ? '' : 's'} remaining`}
              </span>
              <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
                <button type="button" onClick={() => setShowForm(false)} className="cd-btn cd-btn--secondary">Cancel</button>
                <button type="button" onClick={handleSubmit} disabled={blocked} className="cd-btn cd-btn--primary" style={{ cursor: blocked ? 'not-allowed' : 'pointer' }}>
                  {submitting ? 'Submitting...' : 'Submit Checklist'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
