// Ranks knowledge entries by how well they match a staff question.
//
// Two kinds of matching are combined:
// 1. Ordinary words ("gel time", "vinyl ester"), matched as whole words.
// 2. Product codes, compared with spaces, dashes and case removed, so
//    "CEM I200", "cem i-200" and "CEMI 200" all find "CEM I 200 TDS", while
//    "CEM 200" still prefers "CEM 200 TDS". Longer code matches score higher,
//    so the specific product beats everything that merely contains "200".

export interface SearchableEntry {
  title: string
  category: string
  content: string
}

const STOPWORDS = new Set(['a', 'an', 'the', 'is', 'it', 'in', 'on', 'of', 'to', 'for', 'and', 'or', 'what', 'how', 'does', 'do', 'can', 'be', 'are', 'was', 'with', 'my', 'i', 'me', 'we', 'our', 'this', 'that', 'at', 'by', 'as'])

const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Runs of 1–3 neighbouring tokens glued together, kept only when they look like
// a product code (contain a digit) and are at least 3 characters long.
function codeGrams(question: string): string[] {
  const tokens = question.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const grams = new Set<string>()
  for (let i = 0; i < tokens.length; i++) {
    let gram = ''
    for (let j = i; j < Math.min(i + 3, tokens.length); j++) {
      gram += tokens[j]
      if (gram.length >= 3 && /\d/.test(gram)) grams.add(gram)
    }
  }
  return [...grams]
}

export function rankEntries<T extends SearchableEntry>(question: string, entries: T[]): T[] {
  const keywords = question.toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w))
  const grams = codeGrams(question)
  if (keywords.length === 0 && grams.length === 0) return entries

  const cleanQuestion = question.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim()
  const wordRes = keywords.map(kw => new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'gi'))

  const scored = entries.map(entry => {
    const titleLower = entry.title.toLowerCase()
    const hay = `${entry.category} ${titleLower} ${entry.content}`.toLowerCase()

    // Whole words
    let score = wordRes.reduce((n, wb) => n + (titleLower.match(wb) ?? []).length * 5 + (hay.match(wb) ?? []).length, 0)
    for (let i = 0; i < keywords.length - 1; i++) {
      const phrase = keywords[i] + ' ' + keywords[i + 1]
      if (titleLower.includes(phrase)) score += 30
      else if (hay.includes(phrase)) score += 10
    }
    if (cleanQuestion && titleLower.includes(cleanQuestion)) score += 50

    // Product codes, ignoring spaces, dashes and case
    if (grams.length) {
      const titleCompact = compact(entry.title.replace(/^.*\//, '')) // drop the "TDS Vault/" folder prefix
      const bodyCompact = compact(entry.content)
      for (const g of grams) {
        if (titleCompact.includes(g)) score += 15 * g.length
        else if (bodyCompact.includes(g)) score += 2 * g.length
      }
    }

    return { entry, score }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored.map(s => s.entry)
}
