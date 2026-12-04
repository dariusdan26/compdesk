'use client'

import { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@/app/components/ui/icons'

interface SOP {
  id: number
  title: string
  department: string
  version: string
  content: string
  createdAt: string
  updatedAt: string
}

const DEPT_COLORS: Record<string, { bg: string; icon: string; text: string }> = {
  Production:        { bg: '#E8EFF8', icon: '#1D569E', text: '#072B56' },
  Quality:           { bg: '#FEF9C3', icon: '#CA8A04', text: '#713F12' },
  Safety:            { bg: '#FEE2E2', icon: '#DC2626', text: '#7F1D1D' },
  Warehouse:         { bg: '#D1FAE5', icon: '#059669', text: '#064E3B' },
  Maintenance:       { bg: '#EDE9FE', icon: '#7C3AED', text: '#3B0764' },
  'Business Central': { bg: '#FFEDD5', icon: '#EA580C', text: '#7C2D12' },
  Administration: { bg: '#FFE4E6', icon: '#E11D48', text: '#881337' },
  General:        { bg: '#F1F2F4', icon: '#494B4D', text: '#0F172A' },
}

const PINNED_DEPTS = [
  'Production', 'Quality', 'Safety', 'Warehouse',
  'Maintenance', 'Business Central', 'Administration', 'General',
]

function getDeptStyle(dept: string) {
  return DEPT_COLORS[dept] ?? DEPT_COLORS.General
}

function SOPIcon({ dept, size = 28 }: { dept: string; size?: number }) {
  const s = getDeptStyle(dept)
  return (
    <svg width={size} height={size} fill="none" stroke={s.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  )
}

function FolderIcon({ dept, size = 32 }: { dept: string; size?: number }) {
  const s = getDeptStyle(dept)
  return (
    <svg width={size} height={size} fill="none" stroke={s.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
        d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
    </svg>
  )
}

function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
    </svg>
  )
}

function IconSquare({ dept, size, children }: { dept: string; size: number; children: React.ReactNode }) {
  return (
    <span style={{ flex: 'none', width: size, height: size, borderRadius: 'var(--cd-radius-sm)', background: getDeptStyle(dept).bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {children}
    </span>
  )
}

// Title, "x of y acknowledged", percent and a progress bar.
function ProgressHeader({ title, icon, acked, total, emptyText }: { title: string; icon?: React.ReactNode; acked: number; total: number; emptyText: string }) {
  const pct = total > 0 ? Math.round((acked / total) * 100) : 0
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, marginBottom: 12 }}>
        {icon}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="cd-page-title">{title}</h1>
          <p className="cd-page-sub">{total === 0 ? emptyText : `${acked} of ${total} acknowledged`}</p>
        </div>
        {total > 0 && (
          <span className="cd-pct" style={{ color: pct === 100 ? 'var(--cd-success)' : undefined }}>{pct}%</span>
        )}
      </div>
      {total > 0 && (
        <div className="cd-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${title} acknowledged`}>
          <div className={`cd-progress__bar${pct === 100 ? ' cd-progress__bar--done' : ''}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  )
}

export default function SOPList({
  initialSops,
  initialAcknowledgedIds,
}: {
  initialSops: SOP[]
  initialAcknowledgedIds: number[]
}) {
  const [sops] = useState<SOP[]>(initialSops)
  const [acknowledgedIds, setAcknowledgedIds] = useState<Set<number>>(new Set(initialAcknowledgedIds))
  const [acknowledging, setAcknowledging] = useState<number | null>(null)
  const [viewingSop, setViewingSop] = useState<SOP | null>(null)
  const [view, setView] = useState<'departments' | 'sops'>('departments')
  const [selectedDept, setSelectedDept] = useState<string | null>(null)

  // Build department list: pinned + any extra from actual SOPs
  const actualDepts = Array.from(new Set(sops.map(s => s.department)))
  const allDepts = [...PINNED_DEPTS, ...actualDepts.filter(d => !PINNED_DEPTS.includes(d))].sort(
    (a, b) => PINNED_DEPTS.indexOf(a) - PINNED_DEPTS.indexOf(b) || a.localeCompare(b)
  )

  const total = sops.length
  const acknowledged = sops.filter(s => acknowledgedIds.has(s.id)).length

  const deptSops = selectedDept ? sops.filter(s => s.department === selectedDept) : []
  const deptTotal = deptSops.length
  const deptAcked = deptSops.filter(s => acknowledgedIds.has(s.id)).length

  async function handleAcknowledge(sopId: number) {
    setAcknowledging(sopId)
    try {
      await fetch('/api/sops/acknowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sopId }),
      })
      setAcknowledgedIds(prev => new Set([...prev, sopId]))
    } finally {
      setAcknowledging(null)
    }
  }

  function openDept(dept: string) {
    setSelectedDept(dept)
    setView('sops')
  }

  function goBack() {
    setView('departments')
    setSelectedDept(null)
  }

  // ── Department folder view ──────────────────────────────────────────────────
  if (view === 'departments') {
    return (
      <div>
        <ProgressHeader title="SOP Library" acked={acknowledged} total={total} emptyText="No procedures published yet" />

        <div className="cd-folder-grid">
          {allDepts.map(dept => {
            const dSops = sops.filter(s => s.department === dept)
            const dAcked = dSops.filter(s => acknowledgedIds.has(s.id)).length
            const allAcked = dSops.length > 0 && dAcked === dSops.length

            return (
              <button key={dept} type="button" onClick={() => openDept(dept)} className="cd-folder">
                <IconSquare dept={dept} size={44}><FolderIcon dept={dept} size={24} /></IconSquare>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 4, width: '100%' }}>
                  <span className="cd-folder__name">{dept}</span>
                  {dSops.length === 0 ? (
                    <span className="cd-folder__meta" style={{ color: '#8A9199' }}>No SOPs yet</span>
                  ) : allAcked ? (
                    <span className="cd-folder__meta" style={{ color: 'var(--cd-success)', fontWeight: 600 }}><CheckIcon /> All done</span>
                  ) : (
                    <span className="cd-folder__meta">{dAcked} of {dSops.length} done</span>
                  )}
                </span>
                {dSops.length > 0 && (
                  <span className="cd-progress" style={{ width: '100%', height: 4 }} aria-hidden="true">
                    <span className={`cd-progress__bar${allAcked ? ' cd-progress__bar--done' : ''}`} style={{ display: 'block', width: `${Math.round((dAcked / dSops.length) * 100)}%` }} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // ── SOP list view (drill-in) ────────────────────────────────────────────────
  return (
    <div>
      <button type="button" onClick={goBack} className="cd-btn cd-btn--ghost" style={{ marginLeft: -8, marginBottom: 12 }}>
        <ChevronLeftIcon size={18} />
        SOP Library
      </button>

      <ProgressHeader
        title={selectedDept!}
        icon={<IconSquare dept={selectedDept!} size={48}><FolderIcon dept={selectedDept!} size={26} /></IconSquare>}
        acked={deptAcked}
        total={deptTotal}
        emptyText="No procedures yet"
      />

      {deptTotal === 0 ? (
        <div className="cd-card" style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <IconSquare dept={selectedDept!} size={56}><FolderIcon dept={selectedDept!} size={30} /></IconSquare>
          </div>
          <p style={{ margin: 0, color: 'var(--cd-text-muted)', fontSize: 15 }}>No SOPs in this department yet.</p>
        </div>
      ) : (
        <div className="cd-doc-list">
          {deptSops.map(sop => {
            const isAcked = acknowledgedIds.has(sop.id)
            return (
              <button key={sop.id} type="button" onClick={() => setViewingSop(sop)} className="cd-doc-row cd-doc-row--button">
                <IconSquare dept={sop.department} size={40}><SOPIcon dept={sop.department} size={22} /></IconSquare>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="cd-doc-row__title">{sop.title}</span>
                  <span className="cd-doc-row__meta" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                    {isAcked ? (
                      <span className="cd-badge cd-badge--complete" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><CheckIcon size={11} /> Done</span>
                    ) : (
                      <span className="cd-badge cd-badge--open">To read</span>
                    )}
                    <span style={{ fontFamily: 'var(--cd-font-mono)' }}>v{sop.version}</span>
                  </span>
                </span>
                <ChevronRightIcon size={18} className="cd-tile__chevron" />
              </button>
            )
          })}
        </div>
      )}

      {/* View / Acknowledge modal */}
      {viewingSop && (
        <div className="cd-modal-overlay">
          <div className="cd-modal" role="dialog" aria-modal="true" aria-labelledby="sop-modal-title" style={{ maxWidth: '44rem' }}>
            <div className="cd-modal__head" style={{ alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0, paddingTop: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 3, background: getDeptStyle(viewingSop.department).bg, color: getDeptStyle(viewingSop.department).text }}>
                    {viewingSop.department}
                  </span>
                  <span style={{ fontSize: 13, fontFamily: 'var(--cd-font-mono)', opacity: 0.75 }}>v{viewingSop.version}</span>
                  {acknowledgedIds.has(viewingSop.id) && (
                    <span className="cd-badge cd-badge--complete" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><CheckIcon size={11} /> Acknowledged</span>
                  )}
                </div>
                <h2 id="sop-modal-title" className="cd-modal__title" style={{ fontSize: 22, lineHeight: 1.2 }}>{viewingSop.title}</h2>
              </div>
              <button type="button" onClick={() => setViewingSop(null)} className="cd-modal__close" aria-label="Close">
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="cd-modal__body">
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 15, color: 'var(--cd-text)', lineHeight: 1.65 }}>
                {viewingSop.content}
              </pre>
            </div>

            <div className="cd-modal__foot" style={{ justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setViewingSop(null)} className="cd-btn cd-btn--secondary">
                Close
              </button>
              {!acknowledgedIds.has(viewingSop.id) && (
                <button
                  type="button"
                  onClick={() => { handleAcknowledge(viewingSop.id); setViewingSop(null) }}
                  disabled={acknowledging === viewingSop.id}
                  className="cd-btn cd-btn--primary"
                >
                  {acknowledging === viewingSop.id ? 'Saving...' : 'Acknowledge'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
