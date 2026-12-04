'use client'

import { useState, useRef, useEffect } from 'react'
import { PageHeader } from '@/app/components/PageHeader'
import { AnswerText } from '@/app/components/ui/AnswerText'
import { ChevronRightIcon } from '@/app/components/ui/icons'

interface Message {
  role: 'user' | 'assistant'
  text: string
}

const STARTERS = [
  'What is CEM 200?',
  'Gel time for vinyl ester?',
  'Fiberglass weight specs?',
  'Mix ratio for epoxy resin?',
]

function HexIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9z" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Clipboard can be blocked (e.g. insecure context); nothing else to do.
    }
  }
  return (
    <button type="button" onClick={copy} className="cd-btn cd-btn--ghost cd-btn--sm" style={{ marginLeft: -8, color: copied ? 'var(--cd-success)' : 'var(--cd-text-faint)', fontWeight: 500 }}>
      {copied ? (
        <svg width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
      ) : (
        <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 012-2h9" /></svg>
      )}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

export default function KnowledgePage() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const lastAnswerRef = useRef<HTMLDivElement>(null)

  // A new answer scrolls to its first line so long answers read from the top;
  // otherwise (a question just sent, or loading) keep the bottom in view.
  useEffect(() => {
    const last = messages[messages.length - 1]
    if (last?.role === 'assistant' && !loading) {
      lastAnswerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [messages, loading])

  async function ask(raw: string) {
    const question = raw.trim()
    if (!question || loading) return

    setInput('')
    setMessages(prev => [...prev, { role: 'user', text: question }])
    setLoading(true)

    try {
      const res = await fetch('/api/knowledge/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      })
      const data = await res.json()
      setMessages(prev => [...prev, { role: 'assistant', text: data.answer ?? 'No response received.' }])
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', text: 'Something went wrong. Check your connection and try again.' }])
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    ask(input)
  }

  const isEmpty = messages.length === 0

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--cd-bg)' }}>
      <PageHeader title="Knowledge Base" />

      {isEmpty ? (
        <>
          {/* ── Start: navy band with the search, then one-tap starter questions ── */}
          <section className="cd-hero">
            <svg aria-hidden="true" width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.07, pointerEvents: 'none' }}>
              <defs>
                <pattern id="cd-hex-kb" width="56" height="97" patternUnits="userSpaceOnUse" patternTransform="scale(1.2)">
                  <path d="M28 2 52 16v28L28 58 4 44V16zM28 50.5 52 64.5v28M28 50.5 4 64.5v28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#cd-hex-kb)" />
            </svg>
            <div style={{ position: 'relative', maxWidth: '46rem', margin: '0 auto' }}>
              <p className="cd-hero__eyebrow">Knowledge base</p>
              <h1 className="cd-hero__title">What do you need to know?</h1>
              <p className="cd-hero__sub">Ask about resin types, mix ratios, fiberglass specs, foam grades, panel types, or any process or product question.</p>
              <form onSubmit={handleSubmit} className="cd-hero__search">
                <span className="cd-hero__search-icon"><SearchIcon /></span>
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Ask about a product or spec"
                  aria-label="Your question"
                  enterKeyHint="send"
                />
                <button type="submit" disabled={!input.trim()} className="cd-send" aria-label="Ask">
                  <SendIcon />
                </button>
              </form>
            </div>
          </section>

          <main style={{ width: '100%', maxWidth: '46rem', margin: '0 auto', padding: '24px 16px 48px' }}>
            <p className="cd-label" style={{ marginBottom: 10 }}>Try one</p>
            <div className="cd-doc-list">
              {STARTERS.map(q => (
                <button key={q} type="button" onClick={() => ask(q)} className="cd-doc-row cd-doc-row--button" style={{ minHeight: 56 }}>
                  <span style={{ flex: 'none', width: 32, height: 32, borderRadius: 'var(--cd-radius-sm)', background: 'var(--cd-knowledge-tint)', color: 'var(--cd-knowledge)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <HexIcon size={16} />
                  </span>
                  <span style={{ flex: 1, fontSize: 16, fontWeight: 500, color: 'var(--cd-navy)' }}>{q}</span>
                  <ChevronRightIcon size={18} className="cd-tile__chevron" />
                </button>
              ))}
            </div>
          </main>
        </>
      ) : (
        <>
          {/* ── Chat: messages, with the composer pinned to the bottom ── */}
          <main style={{ flex: 1, width: '100%', maxWidth: '46rem', margin: '0 auto', padding: '20px 16px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            {messages.map((msg, i) => (
              msg.role === 'user' ? (
                <div key={i} className="cd-bubble cd-bubble--user">{msg.text}</div>
              ) : (
                <div key={i} ref={i === messages.length - 1 ? lastAnswerRef : undefined} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', scrollMarginTop: 76 }}>
                  <span className="cd-avatar"><HexIcon /></span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="cd-bubble cd-bubble--answer">
                      <AnswerText text={msg.text} />
                    </div>
                    <CopyButton text={msg.text} />
                  </div>
                </div>
              )
            ))}

            {loading && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }} role="status" aria-label="Finding an answer">
                <span className="cd-avatar"><HexIcon /></span>
                <span className="cd-typing" aria-hidden="true"><span /><span /><span /></span>
                <span style={{ fontSize: 14, color: 'var(--cd-text-faint)' }}>Checking the knowledge base…</span>
              </div>
            )}

            <div ref={bottomRef} />
          </main>

          <div className="cd-composer">
            <form onSubmit={handleSubmit} style={{ maxWidth: '46rem', margin: '0 auto', display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Ask a follow-up question"
                aria-label="Your question"
                disabled={loading}
                enterKeyHint="send"
                className="cd-composer__input"
              />
              <button type="submit" disabled={loading || !input.trim()} className="cd-send" aria-label="Ask">
                <SendIcon />
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  )
}
