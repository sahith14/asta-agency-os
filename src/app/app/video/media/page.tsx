'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import Link from 'next/link'
import { api, fmtDateTime } from '@/lib/client'
import { StatusBadge } from '@/components/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Film, Info, Pencil, Trash2, Loader2 } from 'lucide-react'
import { useMe } from '@/components/app-shell'
import { toast } from '@/hooks/use-toast'

interface Asset {
  id: string; kind: string; title: string; fileName: string | null; externalUrl: string | null
  notes: string | null; status: string; accessScope: string; createdAt: string
  project: { id: string; name: string; reference: string }
  deliverable: { id: string; title: string } | null
}

const MEDIA_ROLES = ['OWNER', 'CLIENT_MANAGER', 'VIDEOGRAPHER', 'VIDEO_EDITOR', 'CREATIVE_DIRECTOR']

/* ── Delete — removes the asset registration ─────────────────────────── */
function DeleteAssetButton({ asset, onDeleted }: { asset: Asset; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/media/${asset.id}`, { method: 'DELETE' })
      toast({ title: 'Media asset deleted', description: asset.title })
      onDeleted()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete'
      setErr(msg)
      toast({ title: 'Delete failed', description: msg, variant: 'destructive' })
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Delete asset ${asset.title}`} title="Delete asset">
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this media asset?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{asset.title}&rdquo; ({asset.kind.replaceAll('_', ' ').toLowerCase()} on {asset.project.name}) will be removed from the registry. This deletes the metadata record, not any external file.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete'}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Edit — title, notes, access scope and external reference ─────────── */
function EditAssetButton({ asset, onSaved }: { asset: Asset; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const externalUrl = String(fd.get('externalUrl') ?? '').trim()
    setErr(null); setBusy(true)
    try {
      await api(`/api/media/${asset.id}`, { method: 'PATCH', body: {
        title: String(fd.get('title') ?? ''),
        notes: String(fd.get('notes') ?? ''),
        accessScope: String(fd.get('accessScope') ?? asset.accessScope),
        externalUrl: externalUrl || null,
      } })
      toast({ title: 'Media asset updated', description: String(fd.get('title') ?? asset.title) })
      setOpen(false); onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update asset')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" aria-label={`Edit asset ${asset.title}`} title="Edit asset">
          <Pencil className="h-3.5 w-3.5" />Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit media asset</DialogTitle>
          <DialogDescription>{asset.kind.replaceAll('_', ' ')} · {asset.project.name}{asset.deliverable ? ` · ${asset.deliverable.title}` : ''}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5"><Label htmlFor="ma-title">Title</Label><Input id="ma-title" name="title" required maxLength={160} defaultValue={asset.title} /></div>
          <div className="space-y-1.5">
            <Label>Access scope</Label>
            <Select name="accessScope" defaultValue={asset.accessScope}>
              <SelectTrigger aria-label="Access scope"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="INTERNAL">Internal only</SelectItem>
                <SelectItem value="CLIENT">Client visible</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Client-facing assets are shared externally by the account team.</p>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ma-url">External reference URL</Label><Input id="ma-url" name="externalUrl" type="url" maxLength={1000} defaultValue={asset.externalUrl ?? ''} placeholder="https://… (signed URL from your storage provider)" /></div>
          <div className="space-y-1.5"><Label htmlFor="ma-notes">Notes</Label><Textarea id="ma-notes" name="notes" rows={3} maxLength={2000} defaultValue={asset.notes ?? ''} placeholder="Tags, licence details, where the original lives" /></div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function MediaLibraryPage() {
  const { me } = useMe()
  const canManage = me ? MEDIA_ROLES.includes(me.role) : false
  const [assets, setAssets] = useState<Asset[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api<{ assets: Asset[] }>('/api/media').then(d => setAssets(d.assets)).catch(e => setError(e.message))
  }, [])
  useEffect(() => { load() }, [load])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Film className="h-6 w-6 text-primary" /> Media library</h1>
        <p className="text-muted-foreground text-sm">Metadata & external references for footage, music, exports and client materials.</p>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Storage provider not configured</AlertTitle>
        <AlertDescription>
          Binary video upload is intentionally not available in this environment — no fake uploads. Register assets with an external reference
          (e.g. signed URLs from your storage provider) on any <Link href="/app/video/projects" className="underline">video project</Link>.
        </AlertDescription>
      </Alert>

      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !assets && <div className="grid gap-4 md:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-24" />)}</div>}

      {assets && (
        assets.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground"><Film className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No assets registered yet</p></CardContent></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {assets.map(a => (
              <Card key={a.id}>
                <CardContent className="pt-5">
                  <p className="font-semibold truncate">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.kind.replaceAll('_', ' ')} · {a.project.name}</p>
                  {a.deliverable && <p className="text-xs text-muted-foreground">→ {a.deliverable.title}</p>}
                  {a.notes && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{a.notes}</p>}
                  <div className="mt-2 flex items-center gap-2">
                    <StatusBadge status={a.status} />
                    {a.accessScope === 'CLIENT' && <span className="text-[10px] uppercase font-semibold border rounded px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-200">Client-visible</span>}
                  </div>
                  {a.externalUrl && (
                    <a href={a.externalUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline underline-offset-2 mt-2 block truncate">Open external reference ↗</a>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-2">{fmtDateTime(a.createdAt)}</p>
                  {canManage && (
                    <div className="flex items-center gap-1.5 border-t pt-3 mt-3">
                      <EditAssetButton asset={a} onSaved={load} />
                      <DeleteAssetButton asset={a} onDeleted={load} />
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  )
}
