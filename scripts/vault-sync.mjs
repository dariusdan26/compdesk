/**
 * Vault Sync — watches the SDS and TDS Vault folders on the Desktop
 * and keeps the CompDesk database + file storage in sync.
 *
 * File ADDED:    read it → Claude restructure → upload → insert document + knowledge rows
 * File CHANGED:  (saved again under the same name) upload the new copy, repoint the
 *                existing document row (keeps its id, category and manufacturer) and
 *                rewrite its knowledge text. The old stored copy is left in place.
 * File DELETED:  remove stored file + document row + knowledge row
 *
 * Scanned PDFs with no text layer are read by Claude directly from the pages.
 *
 * On startup it reconciles everything that happened while it wasn't running:
 * adds missing files, removes stale rows, and updates files whose bytes differ
 * from the stored copy.
 *
 * Usage:
 *   npm run vault-sync                 watch and sync (writes to the database in .env.local)
 *   npm run vault-sync -- --dry-run    report what reconciling would do, change nothing, exit
 *
 * Optional overrides (for testing against a copy):
 *   VAULT_SYNC_DATABASE_URL / VAULT_SYNC_DATABASE_AUTH_TOKEN, VAULT_SDS_DIR, VAULT_TDS_DIR
 */

import { createClient } from '@libsql/client'
import Anthropic from '@anthropic-ai/sdk'
import { put, del } from '@vercel/blob'
import pdfParse from 'pdf-parse/lib/pdf-parse.js'
import mammoth from 'mammoth'
import chokidar from 'chokidar'
import fs from 'fs'
import path from 'path'
import { createHash, randomUUID } from 'crypto'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

// override: true because the shell may export ANTHROPIC_API_KEY='' which would block the real key.
dotenv.config({ path: path.join(ROOT, '.env.local'), override: true, quiet: true })

const DRY_RUN = process.argv.includes('--dry-run')

// ── Config ────────────────────────────────────────────────────────────────────

const SDS_VAULT_DIR = process.env.VAULT_SDS_DIR ?? '/Users/dariusdan/Desktop/SDS Vault'
const TDS_VAULT_DIR = process.env.VAULT_TDS_DIR ?? '/Users/dariusdan/Desktop/TDS Vault'

const VAULTS = [
  { dir: SDS_VAULT_DIR, label: 'SDS Vault', table: 'SDSDocument', sub: 'sds' },
  { dir: TDS_VAULT_DIR, label: 'TDS Vault', table: 'TDSDocument', sub: 'tds' },
]

// ── DB + AI ───────────────────────────────────────────────────────────────────

const db = process.env.VAULT_SYNC_DATABASE_URL
  ? createClient({ url: process.env.VAULT_SYNC_DATABASE_URL, authToken: process.env.VAULT_SYNC_DATABASE_AUTH_TOKEN || undefined })
  : createClient({ url: process.env.DATABASE_URL ?? 'file:./dev.db', authToken: process.env.DATABASE_AUTH_TOKEN })

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const MODEL = 'claude-sonnet-4-6'

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Derive a human-readable title from a filename, matching the app's convention */
function titleFromFilename(filename) {
  const ext = path.extname(filename)
  return path.basename(filename, ext).replace(/[-_]/g, ' ').trim()
}

/** Return the vault config for a given file path, or null if not in a known vault */
function vaultForPath(filePath) {
  return VAULTS.find(v => filePath.startsWith(v.dir)) ?? null
}

function isSupportedFile(filePath) {
  const ext = path.extname(filePath).toLowerCase()
  const base = path.basename(filePath)
  return (ext === '.pdf' || ext === '.docx') && !base.startsWith('.')
}

const sha256 = buf => createHash('sha256').update(buf).digest('hex')

/** True when the file on disk is not byte-for-byte the copy CompDesk serves. */
async function differsFromStored(buffer, row) {
  if (Number(row.fileSize) !== buffer.length) return true
  if (!String(row.filePath ?? '').startsWith('https://')) return false // nothing to compare against
  const res = await fetch(row.filePath)
  if (!res.ok) throw new Error(`could not fetch stored copy (HTTP ${res.status})`)
  return sha256(Buffer.from(await res.arrayBuffer())) !== sha256(buffer)
}

// One operation at a time per file, so a quick save-then-save can't race itself.
const pending = new Map()
function serial(filePath, fn) {
  const next = (pending.get(filePath) ?? Promise.resolve()).then(fn, fn)
  pending.set(filePath, next.catch(() => {}))
  return next
}

// Order matters — most specific rules first; "General" is the fallback.
// Categories must match the curated lists in app/admin/{sds,tds}/*Admin.tsx
function inferCategory(filename) {
  const n = filename.toLowerCase()

  if (/\bthinner\b|\bacetone\b/.test(n)) return 'Solvents & Cleaners'

  if (/peel\s*ply|matline/.test(n)) return 'Process Materials'

  if (/nidaplast|nidagravel|nidajet|nord\s*core|\bncl\s*\d|pet\s*foam/.test(n)) return 'Core Materials'

  if (/polycolor/.test(n)) return 'Pigments & Colorants'

  if (/promoter|promotor|sanding\s*aid|\blpa\b|polysealer|\bsealer\b/.test(n)) return 'Additives & Promoters'

  if (/\bmma\b|methacrylate|nord\s*230|accrochage|abs\s*\d{3}/.test(n)) return 'Adhesives'

  if (/putty|transom/.test(n)) return 'Putties & Fillers'

  if (/marble|onyx|\bcbu\s*\d|\bm[5-8]\d{2}\b/.test(n)) return 'Tooling Gelcoats'

  if (/polymold|polyskin|polycore/.test(n)) return 'Tooling Resins & Cores'

  if (/primer|filler|appret|polygloss|\bgloss\b|laquer|lacquer|suncoat/.test(n)) return 'Primers & Topcoats'

  // Laminating signals: iso/CR series, two-segment series codes (e.g. "380 20 SERIES"),
  // DCPD/iso/VE-series markers, NORESTER product line.
  if (/norester|\bi\s*-?\s*\d{2,}|\bcr\s*\d{2,}|\d{3}\s*-?\s*\d{2}\s*series|series.*(?:dcpd|close\s*mold)|iso\s*series|ve\s*series|dcpd|laminating/.test(n)) return 'Laminating Resins'

  if (/gelcoat|polygel|\bgc\s?\d/.test(n)) return 'Gelcoats'

  // Known CEM gelcoat product numbers (bare 3-digit codes with no I-/CR-/M-/ABS-/PC-/ST-/GC- prefix)
  if (/^(?:cem\s+)?(?:100|200|250|490|500|550)(?:\s|$)/.test(n)) return 'Gelcoats'
  if (/^(?:cem\s+)?920(?:\s|$)/.test(n)) return 'Laminating Resins' // cultured-marble casting resin, not a gelcoat

  return 'General'
}

// ── Reading files ─────────────────────────────────────────────────────────────

const RESTRUCTURE_RULES = `Your job is to reconstruct this into a clean, accurate, well-structured markdown document.

Rules:
- Correctly associate ALL property names with their values
- Preserve every numerical value exactly as written
- Preserve all standards references, hazard codes, and notes exactly
- Organize into logical sections using ## markdown headers
- Use markdown tables for property/value data where appropriate
- Do not add any information not present in the source text
- Do not omit any information from the source text
- Remove repeated boilerplate like company address, phone numbers, and legal disclaimers`

/** Ask Claude; throws unless it finished normally with some text. */
async function claudeText(content) {
  const res = await anthropic.messages.create({ model: MODEL, max_tokens: 16000, messages: [{ role: 'user', content }] })
  if (res.stop_reason !== 'end_turn') throw new Error(`Claude stopped early (${res.stop_reason})`)
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n\n').trim()
  if (!text) throw new Error('Claude returned no text')
  return text
}

/**
 * Turn a vault file into knowledge-base text.
 * Text PDFs are restructured by Claude; if that fails, the raw text is used only when
 * allowRawFallback is set (new files), so an update never replaces good text with scrambled text.
 * Scanned PDFs (no text layer) are read by Claude straight from the pages.
 */
async function extractText(filePath, buffer, { allowRawFallback }) {
  const filename = path.basename(filePath)
  const ext = path.extname(filePath).toLowerCase()

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer })
    const text = result.value.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    if (!text) throw new Error('No readable text found in DOCX')
    return text
  }

  if (ext !== '.pdf') throw new Error(`Unsupported file type: ${ext}`)

  const parsed = await pdfParse(buffer)
  const raw = parsed.text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

  if (!raw) {
    console.log(`  … ${filename} has no text layer (scanned); reading the pages with Claude`)
    return claudeText([
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buffer.toString('base64') } },
      { type: 'text', text: `This is a scanned technical data sheet or safety data sheet with no text layer. Read it and transcribe it.\n\n${RESTRUCTURE_RULES}\n\nFilename: ${filename}` },
    ])
  }

  try {
    return await claudeText(`You are processing raw text extracted from a PDF technical data sheet or safety data sheet. PDF extraction often scrambles multi-column layouts.\n\n${RESTRUCTURE_RULES}\n\nFilename: ${filename}\n\nRaw extracted text:\n${raw}`)
  } catch (err) {
    if (!allowRawFallback) throw err
    console.warn(`  ⚠ Claude restructuring failed for ${filename}, using raw text: ${err.message}`)
    return raw
  }
}

async function uploadToStorage(vault, filename, buffer) {
  const safeBase = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  const storedFilename = `${randomUUID()}_${vault.label.replace(/ /g, '_')}_${safeBase}`
  const blob = await put(`${vault.sub}/${storedFilename}`, buffer, {
    access: 'public',
    token: process.env.BLOB_READ_WRITE_TOKEN,
  })
  return { storedFilename, url: blob.url }
}

// ── Add file ──────────────────────────────────────────────────────────────────

async function addFile(filePath) {
  const vault = vaultForPath(filePath)
  if (!vault) return

  const filename = path.basename(filePath)
  const baseTitle = titleFromFilename(filename)
  const fullTitle = `${vault.label}/${baseTitle}`

  // Already known: treat as a possible update instead.
  const existing = await db.execute({ sql: `SELECT * FROM ${vault.table} WHERE title = ?`, args: [baseTitle] })
  if (existing.rows.length > 0) return updateFile(filePath, existing.rows[0])

  console.log(`[${vault.label}] Adding: ${filename}`)
  const buffer = fs.readFileSync(filePath)

  let content
  try {
    content = await extractText(filePath, buffer, { allowRawFallback: true })
  } catch (err) {
    console.error(`  ✗ Could not read ${filename}: ${err.message}`)
    return
  }

  const { storedFilename, url } = await uploadToStorage(vault, filename, buffer)
  const category = inferCategory(filename)

  // Document title is stored WITHOUT the vault prefix (consistent with admin uploads)
  await db.execute({
    sql: `INSERT INTO ${vault.table} (title, manufacturer, category, filename, filePath, fileSize, createdAt)
          VALUES (?, NULL, ?, ?, ?, ?, datetime('now'))`,
    args: [baseTitle, category, storedFilename, url, buffer.length],
  })

  // Knowledge title is stored WITH the vault prefix to tell SDS and TDS apart
  await db.execute({
    sql: `INSERT INTO KnowledgeEntry (title, category, content, createdAt, updatedAt)
          VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
    args: [fullTitle, category, content],
  })

  console.log(`  ✓ Added: ${baseTitle}`)
}

// ── Update file (same name, new contents) ─────────────────────────────────────

async function updateFile(filePath, row) {
  const vault = vaultForPath(filePath)
  if (!vault) return

  const filename = path.basename(filePath)
  const baseTitle = titleFromFilename(filename)
  const fullTitle = `${vault.label}/${baseTitle}`
  const buffer = fs.readFileSync(filePath)

  if (!row) {
    const found = await db.execute({ sql: `SELECT * FROM ${vault.table} WHERE title = ?`, args: [baseTitle] })
    row = found.rows[0]
    if (!row) return addFile(filePath)
  }

  try {
    if (!(await differsFromStored(buffer, row))) return
  } catch (err) {
    console.error(`  ✗ Could not compare ${filename}: ${err.message}`)
    return
  }

  console.log(`[${vault.label}] Updating: ${filename}`)

  let content
  try {
    content = await extractText(filePath, buffer, { allowRawFallback: false })
  } catch (err) {
    console.error(`  ✗ Could not read ${filename}, keeping the current version: ${err.message}`)
    return
  }

  const { storedFilename, url } = await uploadToStorage(vault, filename, buffer)

  // Keep id, category, manufacturer and createdAt so admin edits survive.
  await db.execute({
    sql: `UPDATE ${vault.table} SET filename = ?, filePath = ?, fileSize = ? WHERE id = ?`,
    args: [storedFilename, url, buffer.length, row.id],
  })

  const updated = await db.execute({
    sql: `UPDATE KnowledgeEntry SET content = ?, updatedAt = datetime('now') WHERE title = ?`,
    args: [content, fullTitle],
  })
  if (updated.rowsAffected === 0) {
    await db.execute({
      sql: `INSERT INTO KnowledgeEntry (title, category, content, createdAt, updatedAt)
            VALUES (?, ?, ?, datetime('now'), datetime('now'))`,
      args: [fullTitle, row.category, content],
    })
  }

  console.log(`  ✓ Updated: ${baseTitle}`)
}

// ── Remove file ───────────────────────────────────────────────────────────────

async function removeFile(filePath) {
  const vault = vaultForPath(filePath)
  if (!vault) return

  const filename = path.basename(filePath)
  const baseTitle = titleFromFilename(filename)
  const fullTitle = `${vault.label}/${baseTitle}`

  // Replacing a file in Finder can show up as delete-then-add. Wait a moment; if the
  // file is back, treat it as an update so the document keeps its id and category.
  await new Promise(r => setTimeout(r, 4000))
  if (fs.existsSync(filePath)) return updateFile(filePath)

  console.log(`[${vault.label}] Removing: ${filename}`)

  const rows = await db.execute({
    sql: `SELECT id, filePath FROM ${vault.table} WHERE title = ?`,
    args: [baseTitle],
  })

  for (const row of rows.rows) {
    try {
      if (row.filePath && String(row.filePath).startsWith('https://')) {
        await del(String(row.filePath), { token: process.env.BLOB_READ_WRITE_TOKEN })
      }
    } catch { /* already gone or not a blob URL */ }
    await db.execute({ sql: `DELETE FROM ${vault.table} WHERE id = ?`, args: [row.id] })
  }

  await db.execute({ sql: `DELETE FROM KnowledgeEntry WHERE title = ?`, args: [fullTitle] })

  console.log(`  ✓ Removed: ${baseTitle}`)
}

// ── Reconcile on startup ──────────────────────────────────────────────────────

async function reconcile() {
  console.log(`\nReconciling vaults with database${DRY_RUN ? ' (dry run — nothing will change)' : ''}...`)
  const plan = []

  for (const vault of VAULTS) {
    const vaultFiles = fs.readdirSync(vault.dir).filter(f => isSupportedFile(f))
    const vaultBaseTitles = new Set(vaultFiles.map(f => titleFromFilename(f)))

    const { rows: dbRows } = await db.execute(`SELECT * FROM ${vault.table}`)
    const byTitle = new Map(dbRows.map(r => [r.title, r]))

    // 1. Stale rows: the file was deleted from the vault while the script was off.
    //    (filePath is the stored copy's URL; delete that too.)
    for (const row of dbRows) {
      if (vaultBaseTitles.has(row.title)) continue
      plan.push(`remove ${vault.label}/${row.title}`)
      if (DRY_RUN) continue
      console.log(`[${vault.label}] Stale: ${row.title} — removing`)
      try {
        if (row.filePath && String(row.filePath).startsWith('https://')) {
          await del(String(row.filePath), { token: process.env.BLOB_READ_WRITE_TOKEN })
        }
      } catch { /* already gone */ }
      await db.execute({ sql: `DELETE FROM ${vault.table} WHERE id = ?`, args: [row.id] })
      await db.execute({ sql: `DELETE FROM KnowledgeEntry WHERE title = ?`, args: [`${vault.label}/${row.title}`] })
    }

    // 2. New files, and files saved again with new contents.
    for (const f of vaultFiles) {
      const filePath = path.join(vault.dir, f)
      const row = byTitle.get(titleFromFilename(f))
      if (!row) {
        plan.push(`add    ${vault.label}/${titleFromFilename(f)}`)
        if (!DRY_RUN) await addFile(filePath)
        continue
      }
      let changed
      try {
        changed = await differsFromStored(fs.readFileSync(filePath), row)
      } catch (err) {
        console.error(`  ✗ Could not compare ${f}: ${err.message}`)
        continue
      }
      if (!changed) continue
      plan.push(`update ${vault.label}/${row.title}`)
      if (!DRY_RUN) await updateFile(filePath, row)
    }
  }

  console.log(plan.length ? plan.map(p => `  ${p}`).join('\n') : '  Everything already matches.')
  console.log('Reconciliation complete.\n')
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  await reconcile()
  if (DRY_RUN) return

  const watcher = chokidar.watch([SDS_VAULT_DIR, TDS_VAULT_DIR], {
    ignoreInitial: true,
    ignored: /(^|[/\\])\./,  // ignore dotfiles
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 200 },
  })

  const handle = (fn) => (filePath) => {
    if (!isSupportedFile(filePath)) return
    serial(filePath, () => fn(filePath)).catch(err => console.error(`Error syncing ${path.basename(filePath)}:`, err))
  }

  watcher
    .on('add', handle(addFile))
    .on('change', handle(fp => updateFile(fp)))
    .on('unlink', handle(removeFile))
    .on('error', err => console.error('Watcher error:', err))

  console.log('Watching:')
  console.log(`  ${SDS_VAULT_DIR}`)
  console.log(`  ${TDS_VAULT_DIR}`)
  console.log('\nReady — add, replace or delete files in the vaults and CompDesk will sync automatically.')
  console.log('Press Ctrl+C to stop.\n')
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
