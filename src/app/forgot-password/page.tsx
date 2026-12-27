'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoginBackground } from '@/components/auth/login-background'
import { DarkThemeSync } from '@/components/auth/dark-theme-sync'
import { Loader2, KeyRound } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage(null)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await res.json()
      setMessage(data.message ?? data.error ?? 'Request submitted')
    } catch {
      setMessage('Network error — please try again')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="asta-dark dark relative flex min-h-screen flex-1 items-center justify-center overflow-hidden bg-[#080808] px-4 py-12 lg:py-16 text-white">
      <DarkThemeSync />
      <LoginBackground />
      <div className="relative z-10 w-full max-w-md space-y-4">
        <div className="text-center space-y-3">
          <img src="/images/site/asta-logo-white.png" alt="ASTA" className="mx-auto h-12 w-auto object-contain" />
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#292929] bg-[#181818] text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Reset your password</h1>
        </div>
        <Card className="border-[#292929] bg-[#121212]/95 text-white shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)]">
          <form onSubmit={onSubmit}>
            <CardContent className="space-y-4 pt-6">
              {message && (
                <Alert>
                  <AlertDescription>{message}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Account email</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </CardContent>
            <CardFooter className="flex-col gap-3 pt-2">
              <Button type="submit" className="slab w-full" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Request reset
              </Button>
              <Link href="/login" className="text-sm underline underline-offset-2 text-muted-foreground">
                Back to sign in
              </Link>
            </CardFooter>
          </form>
        </Card>
      </div>
    </main>
  )
}
