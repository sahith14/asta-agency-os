'use client'

import { useState, useEffect, FormEvent } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoginBackground } from '@/components/auth/login-background'
import { DarkThemeSync } from '@/components/auth/dark-theme-sync'
import { Loader2, KeyRound, CheckCircle2 } from 'lucide-react'

/**
 * Consume a one-time password-reset token (from the forgot-password flow).
 * On success every session for the account is revoked, so the user signs in
 * again with their new password.
 */
export default function ResetPasswordPage() {
  const [token, setToken] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  // Read the token on mount (window-based — avoids the useSearchParams CSR
  // bailout for this otherwise-static page, same pattern as /login's ?from=)
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token')
    setToken(t && /^[a-f0-9]{64}$/i.test(t) ? t : '')
  }, [])

  function validate(): string | null {
    if (password.length < 10) return 'New password must be at least 10 characters long.'
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return 'Password must include at least one letter and one number.'
    }
    if (password !== confirm) return 'Passwords do not match.'
    return null
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Reset failed')
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="asta-dark dark relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080808] px-4 py-12 lg:py-16 text-white">
      <DarkThemeSync />
      <LoginBackground />
      <div className="relative z-10 w-full max-w-md space-y-4">
        <div className="text-center space-y-3">
          <img src="/images/site/asta-logo-white.png" alt="ASTA" className="mx-auto h-12 w-auto object-contain" />
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#292929] bg-[#181818] text-white">
            {done ? <CheckCircle2 className="h-5 w-5 text-emerald-400" /> : <KeyRound className="h-5 w-5" />}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {done ? 'Password updated' : 'Set a new password'}
          </h1>
        </div>
        <Card className="border-[#292929] bg-[#121212]/95 text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]">
          {done ? (
            <CardContent className="space-y-4 pt-6">
              <Alert role="status">
                <AlertDescription>
                  Your password has been changed and all active sessions were signed out
                  for security. Sign in with your new password to continue.
                </AlertDescription>
              </Alert>
              <Button asChild className="w-full">
                <Link href="/login">Go to sign in</Link>
              </Button>
            </CardContent>
          ) : token === '' ? (
            <CardContent className="space-y-4 pt-6">
              <Alert variant="destructive" role="alert">
                <AlertDescription>
                  This reset link is missing or invalid. Please request a fresh reset link.
                </AlertDescription>
              </Alert>
              <Button asChild className="w-full">
                <Link href="/forgot-password">Request a reset link</Link>
              </Button>
            </CardContent>
          ) : (
            <form onSubmit={onSubmit}>
              <CardHeader>
                <CardTitle className="text-base">Choose your new password</CardTitle>
                <CardDescription>The link works once and expires 1 hour after it is issued.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 pt-2">
                {error && (
                  <Alert variant="destructive" role="alert">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="password">New password</Label>
                  <Input id="password" type="password" autoComplete="new-password" required maxLength={200} value={password} onChange={e => setPassword(e.target.value)} />
                  <p className="text-xs text-muted-foreground">At least 10 characters, with letters and numbers.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm">Confirm new password</Label>
                  <Input id="confirm" type="password" autoComplete="new-password" required maxLength={200} value={confirm} onChange={e => setConfirm(e.target.value)} />
                </div>
              </CardContent>
              <CardFooter className="flex-col gap-3 pt-2">
                <Button type="submit" className="w-full" disabled={loading || !token}>
                  {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Save new password
                </Button>
                <Link href="/login" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">
                  Back to sign in
                </Link>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </main>
  )
}
