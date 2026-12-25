'use client'

import { useState, useEffect, useRef, FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AuthBackdrop } from '@/components/auth/auth-backdrop'
import { api, setStoredToken } from '@/lib/client'
import { Clapperboard, Loader2 } from 'lucide-react'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.94 11.94 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotBusy, setForgotBusy] = useState(false)
  const [forgotDone, setForgotDone] = useState(false)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [googleReady, setGoogleReady] = useState<boolean | null>(null)
  const [demoGroups, setDemoGroups] = useState<Array<{ group: string; items: Array<{ email: string; name: string; role: string }> }>>([])
  const [selectedDemo, setSelectedDemo] = useState('')
  const signedInRef = useRef(false)
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Deep-link return: middleware appends ?from=<path> when redirecting an
  // unauthenticated visitor; send them back there after a successful sign-in.
  const redirectToRef = useRef<string | null>(null)

  // Google sign-in: OAuth return messages (?google=…)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const g = params.get('google')
    if (g) {
      const messages: Record<string, string> = {
        not_configured: 'Google sign-in is not configured on this deployment yet.',
        no_account: 'No account exists for that Google email. Ask the agency to create your access first.',
        unverified: 'Google reports that email address as unverified.',
        disabled: 'That account exists but has been disabled. Contact the agency.',
        error: 'Google sign-in failed. Please try again or sign in with your password.',
      }
      setError(messages[g] ?? messages.error)
    }
    // Session-expired bounce (client.ts redirects here on a 401)
    if (params.get('expired')) {
      setError('Your session ended — please sign in again.')
    }
    if (params.get('changed')) {
      setNotice('Password updated. Please sign in with your new password.')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    fetch('/api/auth/google?status=1')
      .then(r => r.json())
      .then(d => { if (!cancelled) setGoogleReady(Boolean(d?.configured)) })
      .catch(() => { if (!cancelled) setGoogleReady(false) })
    fetch('/api/auth/demo-accounts')
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelled && d?.enabled && Array.isArray(d.groups)) setDemoGroups(d.groups) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const from = new URLSearchParams(window.location.search).get('from')
    if (from && from.startsWith('/') && !from.startsWith('//') && !from.toLowerCase().startsWith('/login')) {
      redirectToRef.current = from
    }
  }, [])

  // Self-heal: a visitor who already holds a valid session (e.g. their sign-in
  // succeeded server-side but the SPA router died before navigating) goes
  // straight to their workspace instead of staring at the sign-in form again.
  useEffect(() => {
    let cancelled = false
    api<{ user: { userType: string } }>('/api/auth/me')
      .then(d => {
        if (cancelled || signedInRef.current) return
        const target = redirectToRef.current ?? '/app'
        router.replace(target)
        // Same guard as sign-in: if the SPA router is in a dead state, force it
        navTimerRef.current = setTimeout(() => {
          if (window.location.pathname.startsWith('/login')) window.location.replace(target)
        }, 1200)
      })
      .catch(() => { /* not signed in — stay on the login form */ })
    return () => {
      cancelled = true
      if (navTimerRef.current) clearTimeout(navTimerRef.current)
    }
  }, [router])

  async function signIn(emailValue: string, passwordValue: string) {
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailValue, password: passwordValue }),
        credentials: 'same-origin',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Sign-in failed')
      // Store Bearer fallback for embedded contexts where Lax cookies are withheld
      if (typeof data.sessionToken === 'string') setStoredToken(data.sessionToken)
      signedInRef.current = true
      const destination = redirectToRef.current ?? '/app'
      router.push(destination)
      router.refresh()
      // Resilience: if this tab holds a client bundle from a dead previous
      // server (happens across dev-server restarts), the SPA router can fail
      // silently after a successful login. Guarantee the user actually arrives.
      if (navTimerRef.current) clearTimeout(navTimerRef.current)
      navTimerRef.current = setTimeout(() => {
        if (window.location.pathname.startsWith('/login')) window.location.assign(destination)
      }, 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed')
      setLoading(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    signIn(email, password)
  }

  async function onDemoSignIn(demoEmail: string) {
    if (!demoEmail) return
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/demo-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: demoEmail }),
        credentials: 'same-origin',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Demo sign-in failed')
      if (typeof data.sessionToken === 'string') setStoredToken(data.sessionToken)
      signedInRef.current = true
      const destination = redirectToRef.current ?? '/app'
      router.push(destination)
      router.refresh()
      if (navTimerRef.current) clearTimeout(navTimerRef.current)
      navTimerRef.current = setTimeout(() => {
        if (window.location.pathname.startsWith('/login')) window.location.assign(destination)
      }, 1200)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo sign-in failed')
      setLoading(false)
    }
  }

  async function submitForgot(e: FormEvent) {
    e.preventDefault()
    setForgotBusy(true); setForgotError(null)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail }), credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Request failed')
      setForgotDone(true)
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setForgotBusy(false)
    }
  }

  return (
    <div className="site-scope relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-12 lg:py-16">
      <AuthBackdrop />
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-2.5 text-lg font-bold tracking-tight">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_10px_25px_-12px_rgba(84,26,15,0.55)]">
            <Clapperboard className="h-4 w-4" />
          </span>
          AgencyOS
        </div>
        <Card className="border-border shadow-[0_30px_80px_-40px_rgba(61,35,22,0.4)]">
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>Employee access — accounts are created by the agency</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            {notice && (
              <Alert className="mb-4" role="status">
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive" className="mb-4" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <button type="button" onClick={() => { setForgotOpen(true); setForgotDone(false); setForgotError(null); setForgotEmail(email) }}
                    className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
                    Forgot password?
                  </button>
                </div>
                <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Sign in
              </Button>
            </form>

            {demoGroups.length > 0 && (
              <div className="mt-5 rounded-lg border border-dashed border-border bg-muted/30 p-3 space-y-2.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Local dev quick sign-in
                </p>
                <Select value={selectedDemo} onValueChange={v => { setSelectedDemo(v); setEmail(v); setError(null) }}>
                  <SelectTrigger className="w-full" aria-label="Select local dev role">
                    <SelectValue placeholder="Choose a role…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {demoGroups.map(g => (
                      <SelectGroup key={g.group}>
                        <SelectLabel>{g.group}</SelectLabel>
                        {g.items.map(i => (
                          <SelectItem key={i.email} value={i.email}>
                            {i.role.replaceAll('_', ' ')} — {i.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={loading || !selectedDemo}
                  onClick={() => onDemoSignIn(selectedDemo)}
                >
                  {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Sign in as selected role
                </Button>
              </div>
            )}

            {/* ── Google sign-in — full navigation to the OAuth start route ── */}
            <div className="mt-4 flex items-center gap-3" aria-hidden="true">
              <div className="h-px flex-1 bg-border" />
              <span className="text-[11px] uppercase tracking-wide text-muted-foreground">or</span>
              <div className="h-px flex-1 bg-border" />
            </div>
            {googleReady === false ? (
              <div className="mt-3 rounded-md border border-dashed border-border px-3 py-2.5 text-center text-xs text-muted-foreground">
                Google sign-in is not configured yet — add <code className="font-mono">GOOGLE_CLIENT_ID</code> and <code className="font-mono">GOOGLE_CLIENT_SECRET</code> to <code className="font-mono">.env</code> and restart the server.
              </div>
            ) : (
              <Button asChild variant="outline" className="mt-3 min-h-[44px] w-full">
                {/* New tab only when embedded; direct navigation otherwise so session cookie lands in the same window. */}
                <a href="/api/auth/google" aria-label="Continue with Google">
                  <span className="mr-2 inline-flex"><GoogleMark /></span>
                  Continue with Google
                </a>
              </Button>
            )}
            <p className="mt-4 text-center text-sm text-muted-foreground">
              Access is granted by the agency — accounts are created by the Founder.
            </p>
            <p className="mt-2 text-center text-sm">
              <Link href="/" className="text-muted-foreground hover:text-foreground underline underline-offset-4">← Back to home</Link>
            </p>
          </CardContent>
        </Card>

        <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
          <DialogContent className="site-scope max-w-sm shadow-[0_30px_80px_-40px_rgba(20,10,6,0.55)]">
            <DialogHeader>
              <DialogTitle>Reset your password</DialogTitle>
              <DialogDescription>
                Email delivery is not configured in this environment. Your request is recorded securely and a one-time reset is completed by the Founder (account manager) — you&apos;ll receive the new temporary password from them directly.
              </DialogDescription>
            </DialogHeader>
            {forgotDone ? (
              <Alert>
                <AlertDescription>
                  Request recorded. If an account exists for <strong>{forgotEmail}</strong>, the Founder has been notified to complete the reset — ask them for your temporary password.
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={submitForgot} className="space-y-4">
                {forgotError && <Alert variant="destructive"><AlertDescription>{forgotError}</AlertDescription></Alert>}
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email">Work email</Label>
                  <Input id="forgot-email" type="email" required maxLength={200} value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="you@company.com" />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={forgotBusy}>
                    {forgotBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Request reset
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
