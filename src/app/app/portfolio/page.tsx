'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import Image from 'next/image'
import { api, uploadFileDirect } from '@/lib/client'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { Images, Plus, Pencil, Trash2, Loader2, Eye, EyeOff, Star, ImageIcon, Upload, Video, MonitorPlay, MonitorOff, X, ArrowUp, ArrowDown } from 'lucide-react'
import { toast } from '@/hooks/use-toast'
import { categoryLabel, PORTFOLIO_CATEGORIES } from '@/lib/site-content'

interface PortfolioItem {
  id: string
  title: string
  category: string
  division: 'WEB' | 'VIDEO'
  summary: string
  description: string | null
  thumbnailUrl: string | null
  mediaUrl: string | null
  projectUrl: string | null
  embeddable: boolean
  featured: boolean
  published: boolean
  isDemo: boolean
  sortOrder: number
}

// Sample imagery available under /public/images/site for one-click thumbnails
const SAMPLE_IMAGES = [
  '/images/site/work-website.jpg',
  '/images/site/work-restaurant-reel.jpg',
  '/images/site/work-realestate.jpg',
  '/images/site/work-product.jpg',
  '/images/site/hero-studio.jpg',
  '/images/site/service-web.jpg',
  '/images/site/service-video.jpg',
  '/images/site/about-studio.jpg',
]

const EMPTY_FORM = {
  title: '', category: 'WEBSITE', division: 'WEB' as 'WEB' | 'VIDEO', summary: '', description: '',
  thumbnailUrl: '', mediaUrl: '', projectUrl: '', embeddable: true, featured: false, published: false, isDemo: false, sortOrder: 1,
}

function fmtMB(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function Thumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-muted" aria-hidden="true">
        <ImageIcon className="h-6 w-6 text-muted-foreground/40" />
      </div>
    )
  }
  return (
    <Image src={src} alt={alt} fill sizes="200px" className="object-cover" onError={() => setFailed(true)} unoptimized />
  )
}

export default function PortfolioManagerPage() {
  const [items, setItems] = useState<PortfolioItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PortfolioItem | null>(null)
  const [uploadingVideo, setUploadingVideo] = useState(false)
  const [uploadingThumb, setUploadingThumb] = useState(false)
  const [videoProgress, setVideoProgress] = useState(0)
  const [thumbProgress, setThumbProgress] = useState(0)
  const [uploadedVideo, setUploadedVideo] = useState<{ name: string; size: number } | null>(null)
  const [uploadedThumb, setUploadedThumb] = useState<{ name: string; size: number } | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const d = await api<{ items: PortfolioItem[] }>('/api/portfolio')
      setItems(d.items)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load portfolio items')
      setItems([])
    }
  }, [])

  useEffect(() => { load() }, [load])

  function openCreate() {
    setEditingId(null)
    setUploadedVideo(null)
    setUploadedThumb(null)
    setUploadingVideo(false)
    setUploadingThumb(false)
    setVideoProgress(0)
    setThumbProgress(0)
    setForm({ ...EMPTY_FORM, sortOrder: (items?.length ?? 0) + 1 })
    setDialogOpen(true)
  }

  function openEdit(item: PortfolioItem) {
    setEditingId(item.id)
    setUploadedVideo(item.mediaUrl ? { name: item.mediaUrl.split('/').pop() ?? 'video', size: 0 } : null)
    setUploadedThumb(null)
    setUploadingVideo(false)
    setUploadingThumb(false)
    setVideoProgress(0)
    setThumbProgress(0)
    setForm({
      title: item.title,
      category: item.category,
      division: item.division,
      summary: item.summary,
      description: item.description ?? '',
      thumbnailUrl: item.thumbnailUrl ?? '',
      mediaUrl: item.mediaUrl ?? '',
      projectUrl: item.projectUrl ?? '',
      embeddable: item.embeddable,
      featured: item.featured,
      published: item.published,
      isDemo: item.isDemo,
      sortOrder: item.sortOrder,
    })
    setDialogOpen(true)
  }

  /* Upload handlers — real binary upload with live progress → set the URL field. */
  async function onVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setUploadingVideo(true)
    setVideoProgress(0)
    try {
      const r = await uploadFileDirect('portfolio', f, pct => setVideoProgress(pct))
      setForm(fm => ({ ...fm, mediaUrl: r.url, division: 'VIDEO' }))
      setUploadedVideo({ name: r.originalName, size: r.sizeBytes })
      toast({ title: 'Video uploaded', description: `${r.originalName} (${fmtMB(r.sizeBytes)}) — will loop on the public site.` })
    } catch (err) {
      toast({ title: 'Video upload failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setUploadingVideo(false)
      setVideoProgress(0)
    }
  }

  async function onThumbFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setUploadingThumb(true)
    setThumbProgress(0)
    try {
      const r = await uploadFileDirect('portfolio', f, pct => setThumbProgress(pct))
      setForm(fm => ({ ...fm, thumbnailUrl: r.url }))
      setUploadedThumb({ name: r.originalName, size: r.sizeBytes })
      toast({ title: 'Thumbnail uploaded', description: `${r.originalName} (${fmtMB(r.sizeBytes)})` })
    } catch (err) {
      toast({ title: 'Thumbnail upload failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setUploadingThumb(false)
      setThumbProgress(0)
    }
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (form.title.trim().length < 2 || form.summary.trim().length < 10) {
      toast({ title: 'Missing details', description: 'Title (2+ chars) and summary (10+ chars) are required.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const body = {
        ...form,
        title: form.title.trim(),
        summary: form.summary.trim(),
        description: form.description.trim() || (editingId ? null : undefined),
        thumbnailUrl: form.thumbnailUrl.trim() || (editingId ? null : undefined),
        mediaUrl: form.mediaUrl.trim() || (editingId ? null : undefined),
        projectUrl: form.projectUrl.trim() || (editingId ? null : undefined),
      }
      if (editingId) {
        const res = await api<{ item: PortfolioItem }>(`/api/portfolio/${editingId}`, { method: 'PATCH', body })
        setItems(prev => prev ? prev.map(i => (i.id === editingId ? res.item : i)) : [res.item])
        toast({ title: 'Portfolio item updated', description: res.item.title })
      } else {
        const res = await api<{ item: PortfolioItem }>('/api/portfolio', { method: 'POST', body })
        setItems(prev => prev ? [res.item, ...prev] : [res.item])
        toast({ title: 'Portfolio item created', description: res.item.title })
      }
      setDialogOpen(false)
      await load()
    } catch (err) {
      toast({ title: 'Save failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function toggle(item: PortfolioItem, patch: Partial<Pick<PortfolioItem, 'published' | 'featured'>>) {
    setBusyId(item.id)
    try {
      await api(`/api/portfolio/${item.id}`, { method: 'PATCH', body: patch })
      await load()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  async function moveOrder(item: PortfolioItem, delta: -1 | 1) {
    if (!items) return
    const nextPos = Math.max(1, Math.min(items.length, item.sortOrder + delta))
    if (nextPos === item.sortOrder) return
    setBusyId(item.id)
    try {
      await api(`/api/portfolio/${item.id}`, { method: 'PATCH', body: { sortOrder: nextPos } })
      await load()
    } catch (err) {
      toast({ title: 'Reorder failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  async function onDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await api(`/api/portfolio/${deleteTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Portfolio item deleted', description: deleteTarget.title })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Images className="h-6 w-6 text-primary" /> Site Portfolio</h1>
          <p className="text-sm text-muted-foreground">Manage the work shown on the public website portfolio. Only real, published client work appears on the public site.</p>
        </div>
        <Button onClick={openCreate}><Plus className="h-4 w-4 mr-1.5" /> New portfolio item</Button>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !items && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-64" />)}</div>}

      {items && items.length === 0 && (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          <Images className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No portfolio items yet</p>
          <p className="mt-1 text-sm">Create one and publish it to show it on the public site.</p>
        </CardContent></Card>
      )}

      {items && items.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => (
            <Card key={item.id} className="overflow-hidden">
              <div className="relative aspect-[16/10]">
                <Thumb src={item.thumbnailUrl} alt={item.title} />
                <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                  <Badge variant="secondary" className="font-mono">#{item.sortOrder || idx + 1}</Badge>
                  {item.published ? <Badge className="border-transparent bg-emerald-600 text-white">Published</Badge> : <Badge variant="secondary">Draft</Badge>}
                  {item.featured && <Badge className="border-transparent bg-amber-500 text-white"><Star className="mr-0.5 h-3 w-3" />Featured</Badge>}
                </div>
              </div>
              <CardContent className="space-y-2 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{categoryLabel(item.category)} · {item.division === 'VIDEO' ? 'Video' : 'Web'}</p>
                <h3 className="font-semibold leading-snug">{item.title}</h3>
                <p className="line-clamp-2 text-sm text-muted-foreground">{item.summary}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.mediaUrl && (
                    <Badge variant="secondary" className="gap-1"><Video className="h-3 w-3" /> Loops on site</Badge>
                  )}
                  {item.projectUrl && (
                    <Badge variant="secondary" className="gap-1">
                      {item.embeddable ? <><MonitorPlay className="h-3 w-3" /> Previewable</> : <><MonitorOff className="h-3 w-3" /> Preview blocked</>}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(item)}><Pencil className="h-3.5 w-3.5 mr-1" /> Edit</Button>
                  <Button size="sm" variant={item.published ? 'secondary' : 'default'} disabled={busyId === item.id} onClick={() => toggle(item, { published: !item.published })}>
                    {busyId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : item.published ? <><EyeOff className="h-3.5 w-3.5 mr-1" /> Unpublish</> : <><Eye className="h-3.5 w-3.5 mr-1" /> Publish</>}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busyId === item.id} onClick={() => toggle(item, { featured: !item.featured })} aria-label={item.featured ? 'Remove featured status' : 'Mark as featured'}>
                    <Star className={`h-3.5 w-3.5 ${item.featured ? 'fill-amber-400 text-amber-500' : ''}`} />
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busyId === item.id || item.sortOrder <= 1} onClick={() => moveOrder(item, -1)} aria-label={`Move ${item.title} earlier`}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busyId === item.id || item.sortOrder >= items.length} onClick={() => moveOrder(item, 1)} aria-label={`Move ${item.title} later`}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(item)} aria-label={`Delete ${item.title}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit portfolio item' : 'New portfolio item'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={onSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-title">Title *</Label>
                <Input id="pf-title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required maxLength={120} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-cat">Category *</Label>
                <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                  <SelectTrigger id="pf-cat"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[...PORTFOLIO_CATEGORIES, { value: 'OTHER', label: 'Other work' }].map(c => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="pf-div">Division</Label>
                <Select value={form.division} onValueChange={v => setForm(f => ({ ...f, division: v as 'WEB' | 'VIDEO' }))}>
                  <SelectTrigger id="pf-div"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WEB">Web</SelectItem>
                    <SelectItem value="VIDEO">Video</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pf-sort">
                  Sort order <span className="text-muted-foreground">(1–{Math.max(1, (items?.length ?? 0) + (editingId ? 0 : 1))})</span>
                </Label>
                <Input
                  id="pf-sort"
                  type="number"
                  min={1}
                  max={Math.max(1, (items?.length ?? 0) + (editingId ? 0 : 1))}
                  value={form.sortOrder}
                  onChange={e => {
                    const max = Math.max(1, (items?.length ?? 0) + (editingId ? 0 : 1))
                    const raw = Number.parseInt(e.target.value, 10)
                    const next = Number.isFinite(raw) ? Math.max(1, Math.min(max, raw)) : max
                    setForm(f => ({ ...f, sortOrder: next }))
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-summary">Summary * <span className="text-muted-foreground">(shown on cards, 10–300 chars)</span></Label>
              <Textarea id="pf-summary" value={form.summary} onChange={e => setForm(f => ({ ...f, summary: e.target.value }))} required rows={2} maxLength={300} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-desc">Longer description <span className="text-muted-foreground">(optional)</span></Label>
              <Textarea id="pf-desc" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} maxLength={4000} />
            </div>

            {/* ── video upload — the piece that loops on the public site ── */}
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5"><Video className="h-3.5 w-3.5" /> Video file</Label>
                {form.mediaUrl && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => { setForm(f => ({ ...f, mediaUrl: '' })); setUploadedVideo(null) }} aria-label="Remove video">
                    <X className="h-3.5 w-3.5" /> Remove
                  </Button>
                )}
              </div>
              <input id="pf-video-file" type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={onVideoFile} />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={uploadingVideo} onClick={() => document.getElementById('pf-video-file')?.click()}>
                  {uploadingVideo ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
                  {uploadingVideo ? (videoProgress > 0 ? `Uploading… ${videoProgress}%` : 'Uploading…') : 'Upload video'}
                </Button>
                {uploadingVideo && videoProgress > 0 && (
                  <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={videoProgress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                    <div className="h-full bg-primary transition-all duration-200" style={{ width: `${videoProgress}%` }} />
                  </div>
                )}
                {uploadedVideo && (
                  <p className="text-xs text-muted-foreground">
                    {uploadedVideo.name}{uploadedVideo.size > 0 && ` · ${fmtMB(uploadedVideo.size)}`} — loops automatically on the site
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="pf-media" className="text-xs text-muted-foreground">…or paste a video URL — YouTube / Instagram / Vimeo links work too</Label>
                <Input id="pf-media" value={form.mediaUrl} onChange={e => { setForm(f => ({ ...f, mediaUrl: e.target.value })); setUploadedVideo(null) }} placeholder="https://… or /uploads/portfolio/…" maxLength={300} />
              </div>
              <p className="text-xs text-muted-foreground">MP4 / WebM / MOV up to 64 MB — or a YouTube / Instagram / Vimeo link, which plays as an official embed on the public site.</p>
            </div>

            {/* ── thumbnail upload — real screenshot/cover ── */}
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1.5"><ImageIcon className="h-3.5 w-3.5" /> Thumbnail</Label>
                {form.thumbnailUrl && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => { setForm(f => ({ ...f, thumbnailUrl: '' })); setUploadedThumb(null) }} aria-label="Remove thumbnail">
                    <X className="h-3.5 w-3.5" /> Remove
                  </Button>
                )}
              </div>
              <input id="pf-thumb-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={onThumbFile} />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={uploadingThumb} onClick={() => document.getElementById('pf-thumb-file')?.click()}>
                  {uploadingThumb ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Upload className="h-3.5 w-3.5 mr-1" />}
                  {uploadingThumb ? (thumbProgress > 0 ? `Uploading… ${thumbProgress}%` : 'Uploading…') : 'Upload image'}
                </Button>
                {uploadingThumb && thumbProgress > 0 && (
                  <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={thumbProgress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                    <div className="h-full bg-primary transition-all duration-200" style={{ width: `${thumbProgress}%` }} />
                  </div>
                )}
                {uploadedThumb && (
                  <p className="text-xs text-muted-foreground">{uploadedThumb.name} · {fmtMB(uploadedThumb.size)}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="pf-thumb" className="text-xs text-muted-foreground">…or pick a sample / paste a path</Label>
                <Input id="pf-thumb" list="pf-sample-images" value={form.thumbnailUrl} onChange={e => { setForm(f => ({ ...f, thumbnailUrl: e.target.value })); setUploadedThumb(null) }} placeholder="/uploads/portfolio/… or /images/site/…" maxLength={300} />
                <datalist id="pf-sample-images">
                  {SAMPLE_IMAGES.map(p => <option key={p} value={p} />)}
                </datalist>
              </div>
              <p className="text-xs text-muted-foreground">JPG / PNG / WebP / GIF up to 8 MB.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pf-url">Project link <span className="text-muted-foreground">(live website URL — previewable in-site)</span></Label>
              <Input id="pf-url" value={form.projectUrl} onChange={e => setForm(f => ({ ...f, projectUrl: e.target.value }))} placeholder="https://client-site.example/ — or a YouTube / Instagram / Vimeo video link" maxLength={300} />
              <p className="text-xs text-muted-foreground">Website pieces open a live in-site preview from the WORK section. YouTube, Instagram and Vimeo links are auto-converted to their embeddable player so they always live-preview.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <Checkbox id="pf-pub" checked={form.published} onCheckedChange={v => setForm(f => ({ ...f, published: v === true }))} />
                <Label htmlFor="pf-pub" className="text-sm font-normal">Published (public)</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="pf-feat" checked={form.featured} onCheckedChange={v => setForm(f => ({ ...f, featured: v === true }))} />
                <Label htmlFor="pf-feat" className="text-sm font-normal">Featured</Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox id="pf-embed" checked={form.embeddable} onCheckedChange={v => setForm(f => ({ ...f, embeddable: v === true }))} />
                <Label htmlFor="pf-embed" className="text-sm font-normal">Live preview allowed</Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingId ? 'Save changes' : 'Create item'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete portfolio item?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; will be removed permanently. If it is published, it disappears from the public site immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={e => { e.preventDefault(); onDelete() }}>
              {busyId === deleteTarget?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
