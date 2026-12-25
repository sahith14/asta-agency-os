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
  const [demoGroups, setDemoGroups] = useState<Array<{ group: string; items: Array<{ email: string; name: string; role: string }> }>>([])
  const [selectedDemo, setSelectedDemo] = useState('')
  const signedInRef = useRef(false)
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Deep-link return: middleware appends ?from=<path> when redirecting an
  // unauthenticated visitor; send them back there after a successful sign-in.
  const redirectToRef = useRef<string | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('expired')) {
      setError('Your session ended — please sign in again.')
    }
    if (params.get('changed')) {
      setNotice('Password updated. Please sign in with your new password.')
    }
  }, [])

  useEffect(() => {
    let cancelled = false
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
        const target = d.user?.userType === 'CLIENT_USER' ? '/portal' : (redirectToRef.current ?? '/app')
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
      const destination = data.user?.userType === 'CLIENT_USER' ? '/portal' : (redirectToRef.current ?? '/app')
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
      const destination = data.user?.userType === 'CLIENT_USER' ? '/portal' : (redirectToRef.current ?? '/app')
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
                            {i.role} — {i.name}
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

            <p className="mt-4 text-center text-sm text-muted-foreground">
              Team &amp; client access — accounts are created by the Founder.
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
