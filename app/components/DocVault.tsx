'use client'

import { useState } from 'react'
import { PageHeader } from '@/app/components/PageHeader'
import { DocViewer } from '@/app/components/DocViewer'
import { downloadFilesAsZip } from '@/app/components/downloadFilesAsZip'
import { ChevronRightIcon } from '@/app/components/ui/icons'

// Shared layout for the SDS and TDS vaults: search, category filter, grouped
// document rows with multi-select, ZIP download, and the in-app viewer.

export interface VaultDocument {
  id: number
  title: string
  manufacturer: string | null
  category: string
  filename: string
  filePath: string
  fileSize: number
  createdAt: string
}

export type CategoryColors = Record<string, { bg: string; icon: string; border: string }>

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function extOfFilename(filename: string): string {
  const m = filename.match(/\.[^.]+$/)
  return m ? m[0].toLowerCase() : '.pdf'
}

function DocIcon({ color, size = 18, lines = true }: { color: string; size?: number; lines?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      {lines && <><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></>}
    </svg>
  )
}

export function DocVault({
  initialDocs,
  title,
  apiBase,
  zipPrefix,
  categoryColors,
  emptyTitle,
  emptyText,
}: {
  initialDocs: VaultDocument[]
  title: string
  apiBase: string // e.g. /api/sds
  zipPrefix: string // e.g. sds-vault
  categoryColors: CategoryColors
  emptyTitle: string
  emptyText: string
}) {
  const [search, setSearch] = useState('')
  const [filterCategory, setFilterCategory] = useState('All')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [activeDoc, setActiveDoc] = useState<VaultDocument | null>(null)

  // Phones and tablets can't show a PDF properly inside the page (they render a
  // zoomed-in first page), so on touch screens the file opens in the device's
  // own viewer. It opens from its storage address, not a CompDesk one: in the
  // installed iPhone app a CompDesk address would load inside the app with no
  // way back, while an outside address opens in iOS's viewer sheet, whose Done
  // button returns to the vault. Computers keep the in-page viewer.
  function openDoc(doc: VaultDocument) {
    if (!window.matchMedia('(pointer: coarse)').matches) {
      setActiveDoc(doc)
      return
    }
    let url = `${apiBase}/${doc.id}/file`
    if (/^https:\/\//.test(doc.filePath)) {
      const ext = extOfFilename(doc.filename)
      url = ext === '.docx' || ext === '.doc'
        ? `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(doc.filePath)}`
        : doc.filePath
    }
    window.open(url, '_blank', 'noopener')
  }


  const categoryStyle = (cat: string) => categoryColors[cat] ?? categoryColors['General']

  function toggleSelect(id: number) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleDownloadSelected() {
    if (selected.size === 0 || downloading) return
    setDownloading(true)
    setDownloadError(null)
    try {
      const files = initialDocs
        .filter(d => selected.has(d.id))
        .map(d => ({ url: d.filePath, name: `${d.title}${extOfFilename(d.filename)}` }))
      const stamp = new Date().toISOString().slice(0, 10)
      await downloadFilesAsZip(files, `${zipPrefix}-${stamp}.zip`)
      setSelected(new Set())
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed')
    } finally {
      setDownloading(false)
    }
  }

  const categories = ['All', ...Array.from(new Set(initialDocs.map(d => d.category))).sort()]

  const filtered = initialDocs.filter(doc => {
    const matchCat = filterCategory === 'All' || doc.category === filterCategory
    const q = search.toLowerCase()
    const matchSearch = !q ||
      doc.title.toLowerCase().includes(q) ||
      (doc.manufacturer ?? '').toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q)
    return matchCat && matchSearch
  })

  const grouped: Record<string, VaultDocument[]> = {}
  for (const doc of filtered) {
    if (!grouped[doc.category]) grouped[doc.category] = []
    grouped[doc.category].push(doc)
  }

  const allVisibleSelected = filtered.length > 0 && filtered.every(d => selected.has(d.id))

  function toggleSelectAllVisible() {
    setSelected(prev => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        for (const d of filtered) next.delete(d.id)
      } else {
        for (const d of filtered) next.add(d.id)
      }
      return next
    })
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cd-bg)' }}>
      <PageHeader title={title} />

      <main style={{ maxWidth: '64rem', margin: '0 auto', padding: '2rem 1rem 6rem' }}>
        <div style={{ marginBottom: 20 }}>
          <h1 className="cd-page-title">{title}</h1>
          <p className="cd-page-sub">
            {initialDocs.length === 0
              ? emptyTitle
              : `${initialDocs.length} document${initialDocs.length === 1 ? '' : 's'} · Tap any sheet to open it`}
          </p>
        </div>

        {/* Search + filter bar */}
        {initialDocs.length > 0 && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
            <div className="cd-search" style={{ flex: '1 1 260px' }}>
              <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="search"
                className="cd-input"
                placeholder="Search by name or manufacturer…"
                aria-label="Search documents"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              className="cd-input"
              aria-label="Filter by category"
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              style={{ flex: '1 1 180px', width: 'auto', maxWidth: '100%' }}
            >
              {categories.map(c => <option key={c}>{c}</option>)}
            </select>
            {(search || filterCategory !== 'All') && (
              <button type="button" className="cd-btn cd-btn--secondary" onClick={() => { setSearch(''); setFilterCategory('All') }}>
                Clear
              </button>
            )}
            {filtered.length > 0 && (
              <button type="button" className="cd-btn cd-btn--secondary" onClick={toggleSelectAllVisible}>
                {allVisibleSelected ? 'Deselect All' : 'Select All'}
              </button>
            )}
          </div>
        )}

        {/* Empty state */}
        {initialDocs.length === 0 && (
          <div className="cd-card" style={{ textAlign: 'center', padding: '4rem 1rem' }}>
            <div style={{ width: 56, height: 56, borderRadius: 'var(--cd-radius)', background: 'var(--cd-divider)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <DocIcon color="var(--cd-charcoal)" size={26} />
            </div>
            <p style={{ margin: '0 0 6px', color: 'var(--cd-text)', fontSize: 16, fontWeight: 600 }}>{emptyTitle}</p>
            <p style={{ margin: 0, color: 'var(--cd-text-faint)', fontSize: 14 }}>{emptyText}</p>
          </div>
        )}

        {/* No results */}
        {initialDocs.length > 0 && filtered.length === 0 && (
          <div className="cd-card" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <p style={{ margin: 0, color: 'var(--cd-text-muted)', fontSize: 15 }}>No documents match your search.</p>
          </div>
        )}

        {/* Grouped document list */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([category, docs]) => {
            const cs = categoryStyle(category)
            return (
              <section key={category}>
                <h2 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--cd-text-muted)' }}>
                  <span aria-hidden="true" style={{ flex: 'none', width: 10, height: 10, borderRadius: 2, background: cs.icon }} />
                  {category}
                  <span style={{ fontFamily: 'var(--cd-font-mono)', fontWeight: 500, letterSpacing: 0, color: 'var(--cd-text-faint)' }}>{docs.length}</span>
                  <span aria-hidden="true" className="cd-hide-mobile" style={{ flex: 1, height: 1, background: 'var(--cd-border)' }} />
                </h2>

                <div className="cd-doc-list">
                  {docs.map(doc => {
                    const isSelected = selected.has(doc.id)
                    return (
                      <div key={doc.id} className={`cd-doc-row${isSelected ? ' cd-doc-row--selected' : ''}`}>
                        <input
                          type="checkbox"
                          className="cd-doc-row__check"
                          checked={isSelected}
                          onChange={() => toggleSelect(doc.id)}
                          aria-label={`Select ${doc.title}`}
                        />
                        <button
                          type="button"
                          className="cd-doc-row__open"
                          onClick={() => openDoc(doc)}
                          aria-label={`Open ${doc.title}`}
                        >
                          <span style={{ flex: 'none', width: 40, height: 40, borderRadius: 'var(--cd-radius-sm)', background: cs.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <DocIcon color={cs.icon} />
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span className="cd-doc-row__title">{doc.title}</span>
                            <span className="cd-doc-row__meta" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 3 }}>
                              <span className="cd-doc-ext">{extOfFilename(doc.filename).slice(1).toUpperCase()}</span>
                              {doc.manufacturer && <span>{doc.manufacturer}</span>}
                              <span style={{ fontFamily: 'var(--cd-font-mono)', fontSize: 12 }}>{formatFileSize(doc.fileSize)}</span>
                            </span>
                          </span>
                          <ChevronRightIcon size={18} className="cd-tile__chevron" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      </main>

      {selected.size > 0 && (
        <div className="cd-selection-bar" role="region" aria-label="Selected documents">
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            <span style={{ fontFamily: 'var(--cd-font-mono)' }}>{selected.size}</span> selected
          </span>
          {downloadError && (
            <span style={{ fontSize: 13, color: '#FCA5A5' }}>{downloadError}</span>
          )}
          <button
            type="button"
            className="cd-btn cd-btn--sm"
            onClick={() => { setSelected(new Set()); setDownloadError(null) }}
            disabled={downloading}
            style={{ background: 'transparent', color: '#C9DAF0', border: '1px solid transparent' }}
          >
            Clear
          </button>
          <button
            type="button"
            className="cd-btn cd-btn--sm"
            onClick={handleDownloadSelected}
            disabled={downloading}
            style={{ background: '#FFFFFF', color: 'var(--cd-navy)', border: '1px solid #FFFFFF', cursor: downloading ? 'wait' : 'pointer' }}
          >
            {downloading ? (
              <>Preparing…</>
            ) : (
              <>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                {selected.size === 1 ? 'Download' : 'Download ZIP'}
              </>
            )}
          </button>
        </div>
      )}

      {activeDoc && (
        <DocViewer
          doc={activeDoc}
          fileUrl={`${apiBase}/${activeDoc.id}/file`}
          onClose={() => setActiveDoc(null)}
        />
      )}
    </div>
  )
}
