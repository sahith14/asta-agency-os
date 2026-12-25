'use client'

import { useEffect, useState } from 'react'
import { api, fmtDateTime } from '@/lib/client'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MessageDispatchButtons } from '@/components/message-dispatch-buttons'
import { Copy, ExternalLink, Link2, Loader2, Lock, LockOpen, Ban, RefreshCw } from 'lucide-react'

interface ShareLink {
  id: string
  versionId: string
  status: string
  expiresAt: string
  revokedAt: string | null
  allowDownload: boolean
  downloadUnlockedAt: string | null
  downloadUnlockReason: string | null
  lastAccessedAt: string | null
  createdAt: string
}

export function ReviewLinkManager({
  deliverableId,
  deliverableTitle,
  projectName,
  clientName,
  clientPhone,
  clientEmail,
  latestVersionId,
  isOwner,
}: {
  deliverableId: string
  deliverableTitle: string
  projectName: string
  clientName: string
  clientPhone?: string | null
  clientEmail?: string | null
  latestVersionId?: string | null
  isOwner: boolean
}) {
  const { toast } = useToast()
  const [links, setLinks] = useState<ShareLink[]>([])
  const [busy, setBusy] = useState(false)
  const [latestUrl, setLatestUrl] = useState<string | null>(null)
  const [unlockReason, setUnlockReason] = useState('')

  async function load() {
    try {
      const d = await api<{ links: ShareLink[] }>(`/api/review-links?deliverableId=${deliverableId}`)
      setLinks(d.links)
    } catch { /* non-manager roles won't have access */ }
  }

  useEffect(() => { load() }, [deliverableId])

  async function createLink() {
    if (!latestVersionId) return
    setBusy(true)
    try {
      const res = await api<{ url: string; versionNumber: number }>('/api/review-links', {
        method: 'POST',
        body: { deliverableId, versionId: latestVersionId, expiresInDays: 14, supersedePrevious: true },
      })
      setLatestUrl(res.url)
      toast({ title: 'Review link created', description: `Locked to v${res.versionNumber}. Copy or share it now — raw tokens are never stored.` })
      load()
    } catch (e) {
      toast({ title: 'Could not create link', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function revoke(id: string) {
    setBusy(true)
    try {
      await api(`/api/review-links/${id}`, { method: 'PATCH', body: { action: 'revoke' } })
      toast({ title: 'Review link revoked' })
      load()
    } catch (e) {
      toast({ title: 'Revoke failed', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function unlockDownload(id: string) {
    if (unlockReason.trim().length < 3) {
      toast({ title: 'Reason required', description: 'Enter an audit reason to override the payment lock.', variant: 'destructive' })
      return
    }
    setBusy(true)
    try {
      await api(`/api/review-links/${id}`, { method: 'PATCH', body: { action: 'unlockDownload', reason: unlockReason.trim() } })
      setUnlockReason('')
      toast({ title: 'Download lock overridden (audited)' })
      load()
    } catch (e) {
      toast({ title: 'Override failed', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  async function lockDownload(id: string) {
    setBusy(true)
    try {
      await api(`/api/review-links/${id}`, { method: 'PATCH', body: { action: 'lockDownload' } })
      toast({ title: 'Download lock restored' })
      load()
    } catch (e) {
      toast({ title: 'Lock failed', description: e instanceof Error ? e.message : 'Error', variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2"><Link2 className="h-4 w-4 text-primary" /> Client Review Links</CardTitle>
          <CardDescription>Generate expiring, revocable, version-specific no-login review links.</CardDescription>
        </div>
        <Button size="sm" onClick={createLink} disabled={busy || !latestVersionId}>
          {busy ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
          {links.length ? 'Regenerate Link' : 'Create Review Link'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {latestUrl && (
          <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
            <p className="text-xs font-medium">New link (shown once — save or share now):</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input readOnly value={latestUrl} className="font-mono text-xs flex-1 min-w-[200px]" />
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(latestUrl); toast({ title: 'Copied review link' }) }}>
                <Copy className="h-3.5 w-3.5 mr-1" /> Copy
              </Button>
              <Button size="sm" variant="outline" asChild>
                <a href={latestUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3.5 w-3.5 mr-1" /> Open</a>
              </Button>
            </div>
            <MessageDispatchButtons
              type="review_link"
              phone={clientPhone}
              email={clientEmail}
              context={{ clientName, projectName: `${projectName} — ${deliverableTitle}`, reviewLink: latestUrl }}
            />
          </div>
        )}

        {links.length === 0 ? (
          <p className="text-xs text-muted-foreground">No client review links created yet.</p>
        ) : (
          <div className="space-y-2">
            {links.map(l => (
              <div key={l.id} className="rounded-md border p-3 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={l.status === 'ACTIVE' ? 'default' : l.status === 'APPROVED' ? 'secondary' : 'outline'}>{l.status}</Badge>
                    <span className="text-muted-foreground">Expires {fmtDateTime(l.expiresAt)}</span>
                    {l.lastAccessedAt && <span className="text-muted-foreground">· Viewed {fmtDateTime(l.lastAccessedAt)}</span>}
                    {l.allowDownload && <Badge variant="outline">Download unlocked</Badge>}
                  </div>
                  <div className="flex items-center gap-1">
                    {isOwner && l.allowDownload && (
                      <Button size="sm" variant="ghost" className="h-7" onClick={() => lockDownload(l.id)} disabled={busy}>
                        <Lock className="h-3.5 w-3.5 mr-1" /> Re-lock
                      </Button>
                    )}
                    {l.status === 'ACTIVE' && (
                      <Button size="sm" variant="ghost" className="text-destructive h-7" onClick={() => revoke(l.id)} disabled={busy}>
                        <Ban className="h-3.5 w-3.5 mr-1" /> Revoke
                      </Button>
                    )}
                  </div>
                </div>
                {isOwner && !l.allowDownload && l.status !== 'REVOKED' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Label className="sr-only" htmlFor={`unlock-${l.id}`}>Override reason</Label>
                    <Input
                      id={`unlock-${l.id}`}
                      placeholder="Founder override reason to unlock draft download…"
                      value={unlockReason}
                      onChange={e => setUnlockReason(e.target.value)}
                      className="h-8 text-xs flex-1 min-w-[200px]"
                    />
                    <Button size="sm" variant="outline" className="h-8" onClick={() => unlockDownload(l.id)} disabled={busy}>
                      <LockOpen className="h-3.5 w-3.5 mr-1" /> Unlock download
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
