'use client'

import { useState, useEffect, useRef, FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Manrope, Playfair_Display } from 'next/font/google'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LoginBackground } from '@/components/auth/login-background'
import { DarkThemeSync } from '@/components/auth/dark-theme-sync'
import styles from '@/components/auth/login-design.module.css'
import { api, setStoredToken } from '@/lib/client'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Users } from 'lucide-react'

const playfair = Playfair_Display({
  subsets: ['latin'],
  weight: ['600', '700'],
  display: 'swap',
})

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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

  // Self-heal: a visitor who already holds a valid session goes straight to
  // their workspace instead of staring at the sign-in form again.
  useEffect(() => {
    let cancelled = false
    api<{ user: { userType: string } }>('/api/auth/me')
      .then(d => {
        if (cancelled || signedInRef.current) return
        const target = d.user?.userType === 'CLIENT_USER' ? '/portal' : (redirectToRef.current ?? '/app')
        router.replace(target)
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
    <div className={`${manrope.className} asta-dark dark ${styles.page}`}>
      <DarkThemeSync />
      <LoginBackground />

      <div className="relative z-10 flex w-full flex-col items-center">
        {/* Standalone white ASTA A monogram above the card */}
        <div className={styles.brand}>
          <img
            src="/images/site/asta-logo-white.png"
            alt="ASTA"
            className={styles.brandImg}
          />
        </div>

        {/* Minimal monochrome dark login card */}
        <main className={styles.card}>
          <header className="mb-7 text-center">
            <h1 className={`${playfair.className} text-[2.2rem] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[2.45rem]`}>
              Sign In
            </h1>
            <p className="mt-1.5 text-[0.875rem] text-[#A3A3A3]">
              Employee access — accounts are created by the agency.
            </p>
          </header>

          {notice && (
            <Alert className="mb-4 border-[#292929] bg-[#181818] text-white" role="status">
              <AlertDescription className="text-[#A3A3A3]">{notice}</AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive" className="mb-4 border-rose-500/35 bg-rose-500/10 text-rose-200" role="alert">
              <AlertDescription className="text-rose-200">{error}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[0.82rem] font-semibold text-white">
                Email
              </Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className={`${styles.fieldInput} h-12 w-full rounded-[10px] border border-[#292929] bg-[#111111] pl-10 pr-3.5 text-[0.9rem] text-white placeholder:text-[#737373]`}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="password" className="text-[0.82rem] font-semibold text-white">
                  Password
                </Label>
                <button
                  type="button"
                  onClick={() => { setForgotOpen(true); setForgotDone(false); setForgotError(null); setForgotEmail(email) }}
                  className="text-[0.8rem] font-medium text-[#A3A3A3] underline underline-offset-4 transition-colors hover:text-white"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373]"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className={`${styles.fieldInput} h-12 w-full rounded-[10px] border border-[#292929] bg-[#111111] pl-10 pr-11 text-[0.9rem] text-white placeholder:text-[#737373]`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  data-testid="toggle-password-visibility"
                  className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#737373] transition-colors hover:bg-[#202020] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              data-testid="login-submit"
              className={`${styles.submitBtn} inline-flex items-center justify-center gap-2 text-[0.78rem] font-semibold uppercase tracking-[0.14em] disabled:cursor-not-allowed disabled:opacity-65`}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className={`${styles.submitArrow} h-4 w-4`} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {demoGroups.length > 0 && (
            <div className="mt-7 border-t border-[#292929] pt-6 space-y-3">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-[#A3A3A3]">
                Quick Sign-In
              </p>
              <Select value={selectedDemo} onValueChange={v => { setSelectedDemo(v); setEmail(v); setError(null) }}>
                <SelectTrigger
                  className="h-12 w-full rounded-[10px] border-[#292929] bg-[#111111] px-3.5 text-[0.875rem] text-white focus:border-[#737373] focus:ring-white/10"
                  aria-label="Select role for quick sign-in"
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Users className="h-4 w-4 shrink-0 text-[#A3A3A3]" aria-hidden="true" />
                    <SelectValue placeholder="Choose a role…" />
                  </span>
                </SelectTrigger>
                <SelectContent className="max-h-72 border-[#292929] bg-[#181818] text-white">
                  {demoGroups.map(g => (
                    <SelectGroup key={g.group}>
                      <SelectLabel className="text-[0.68rem] uppercase tracking-[0.12em] text-[#737373]">{g.group}</SelectLabel>
                      {g.items.map(i => (
                        <SelectItem key={i.email} value={i.email} className="focus:bg-[#202020] focus:text-white">
                          {i.role} — {i.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <button
                type="button"
                disabled={loading || !selectedDemo}
                data-testid="quick-signin-btn"
                onClick={() => onDemoSignIn(selectedDemo)}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[10px] border border-[#292929] bg-[#1A1A1A] text-[0.76rem] font-semibold uppercase tracking-[0.1em] text-white transition-colors hover:bg-[#242424] disabled:cursor-not-allowed disabled:bg-[#181818] disabled:text-[#737373]"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>Sign In As Selected Role</span>
              </button>
            </div>
          )}

          <footer className="mt-6 space-y-2.5 text-center">
            <p className="text-[0.8rem] text-[#737373]">
              Team &amp; client access — accounts are created by the Founder.
            </p>
            <p>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-[0.8rem] font-medium text-[#A3A3A3] underline underline-offset-4 transition-colors hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to home
              </Link>
            </p>
          </footer>
        </main>

        <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
          <DialogContent className={`${manrope.className} max-w-sm rounded-2xl border-[#292929] bg-[#181818] text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.85)]`}>
            <DialogHeader>
              <DialogTitle className={`${playfair.className} text-xl font-semibold text-white`}>Reset your password</DialogTitle>
              <DialogDescription className="text-[#A3A3A3]">
                Enter your account email to request a password reset.
              </DialogDescription>
            </DialogHeader>
            {forgotDone ? (
              <Alert className="border-[#292929] bg-[#121212] text-white">
                <AlertDescription className="text-[#A3A3A3]">
                  Request recorded. If an account exists for <strong className="text-white">{forgotEmail}</strong>, the administrator has been notified.
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={submitForgot} className="space-y-4">
                {forgotError && <Alert variant="destructive" className="border-rose-500/35 bg-rose-500/10 text-rose-200"><AlertDescription className="text-rose-200">{forgotError}</AlertDescription></Alert>}
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email" className="text-white">Work email</Label>
                  <Input id="forgot-email" type="email" required maxLength={200} value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="you@company.com" className="border-[#292929] bg-[#111111] text-white placeholder:text-[#737373]" />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setForgotOpen(false)} className="border-[#292929] bg-[#1A1A1A] text-white hover:bg-[#242424]">Cancel</Button>
                  <Button type="submit" disabled={forgotBusy} className="bg-white text-black hover:bg-[#e5e5e5]">
                    {forgotBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Request reset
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
