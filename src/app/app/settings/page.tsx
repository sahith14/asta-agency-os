'use client'

import { useEffect, useState, FormEvent } from 'react'
import { api } from '@/lib/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import { Settings, Loader2 } from 'lucide-react'

export default function SettingsPage() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<Record<string, string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = () => {
    api<{ settings: Record<string, string> }>('/api/settings').then(d => setSettings(d.settings)).catch(e => setError(e.message))
  }
  useEffect(() => { load() }, [])

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/settings', { method: 'PUT', body: {
        agencyName: String(fd.get('agencyName')) || undefined,
        supportEmail: String(fd.get('supportEmail')) || undefined,
        internalQcChecklist: String(fd.get('qc')) || undefined,
      } })
      setBusy(false); load()
      toast({ title: 'Settings saved' })
    } catch (err) {
      setBusy(false)
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Settings className="h-6 w-6 text-primary" /> Settings</h1>
        <p className="text-muted-foreground text-sm">Founder-only configuration. Employee accounts, roles and permissions are managed under Team. Security-sensitive settings are not exposed here by design.</p>
      </div>

      {!settings ? <Skeleton className="h-64" /> : (
        <Card>
          <CardHeader><CardTitle className="text-base">Agency settings</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={onSave} className="space-y-4 max-w-xl">
              <div className="space-y-1.5"><Label htmlFor="s-name">Agency name</Label><Input id="s-name" name="agencyName" defaultValue={settings.agencyName ?? ''} maxLength={120} /></div>
              <div className="space-y-1.5"><Label htmlFor="s-email">Support email</Label><Input id="s-email" name="supportEmail" type="email" defaultValue={settings.supportEmail ?? ''} /></div>
              <div className="space-y-1.5"><Label htmlFor="s-qc">Internal QC checklist (one item per line)</Label>
                <Textarea id="s-qc" name="qc" rows={6} defaultValue={settings.internalQcChecklist ?? ''} /></div>
              <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save settings</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
