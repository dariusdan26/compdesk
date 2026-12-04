'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { BrandMark } from '@/app/components/ui/BrandMark'

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const result = await signIn('credentials', {
      username,
      password,
      redirect: false,
    })

    setLoading(false)

    if (result?.error) {
      setError('Invalid username or password.')
    } else {
      router.push('/dashboard')
    }
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem', background: 'var(--cd-navy)', borderTop: '4px solid var(--cd-blue)', position: 'relative', overflow: 'hidden' }}>
      {/* Faint hex grid, echoing the CEM logo */}
      <svg aria-hidden="true" width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.07, pointerEvents: 'none' }}>
        <defs>
          <pattern id="cd-hex" width="56" height="97" patternUnits="userSpaceOnUse" patternTransform="scale(1.2)">
            <path d="M28 2 52 16v28L28 58 4 44V16zM28 50.5 52 64.5v28M28 50.5 4 64.5v28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cd-hex)" />
      </svg>

      <div style={{ width: '100%', maxWidth: '26rem', position: 'relative' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <BrandMark size={52} />
            <span style={{ fontFamily: 'var(--cd-font-display)', fontWeight: 700, fontSize: 44, lineHeight: 1, color: '#FFFFFF', letterSpacing: '0.01em' }}>CompDesk</span>
          </div>
          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#8FA9C9' }}>CEM operations</p>
        </div>

        <form onSubmit={handleSubmit} style={{ background: 'var(--cd-surface)', borderRadius: 8, borderTop: '4px solid var(--cd-blue)', padding: '28px 28px 24px', boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <h1 style={{ margin: 0, fontWeight: 700, fontSize: 26, color: 'var(--cd-navy)' }}>Sign in</h1>

          <div>
            <label htmlFor="username" className="cd-label">Username</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              autoCapitalize="none"
              className="cd-input"
              style={{ minHeight: 48 }}
            />
          </div>

          <div>
            <label htmlFor="password" className="cd-label">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="cd-input"
              style={{ minHeight: 48 }}
            />
          </div>

          {error && (
            <p role="alert" style={{ margin: 0, padding: '10px 12px', borderRadius: 'var(--cd-radius-sm)', fontSize: 14, fontWeight: 500, background: '#FEF2F2', border: '1px solid #F1B5B5', color: 'var(--cd-danger)' }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={loading} className="cd-btn cd-btn--primary" style={{ width: '100%', minHeight: 50, fontSize: 16 }}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p style={{ textAlign: 'center', margin: '20px 0 0', color: '#8FA9C9', fontSize: 14 }}>
          Contact your administrator if you need access.
        </p>
      </div>
    </div>
  )
}
