'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import { api, fmtDateTime } from '@/lib/client'
import { anyRoleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { CalendarDays, Plus, Loader2, Clapperboard, Users, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface Meeting { id: string; title: string; startAt: string; endAt: string; location: string | null; notes: string | null; client: { name: string } | null; project: { name: string; reference: string } | null }
interface Shoot { id: string; title: string; date: string; startTime: string; endTime: string; status: string; project: { name: string } }

const EMPTY_EDIT = { title: '', date: '', start: '10:00', end: '11:00', location: '', notes: '' }

function toDateInput(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function toTimeInput(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function CalendarPage() {
  const { me } = useMe()
  const canManage = me ? anyRoleCan(me?.roles?.length ? me.roles : [me.role], 'meetings.manage') : false
  const [meetings, setMeetings] = useState<Meeting[] | null>(null)
  const [shoots, setShoots] = useState<Shoot[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([])
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([])
  const [busyId, setBusyId] = useState<string | null>(null)

  const [editTarget, setEditTarget] = useState<Meeting | null>(null)
  const [editForm, setEditForm] = useState({ ...EMPTY_EDIT })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Meeting | null>(null)

  const load = useCallback(() => {
    const from = new Date(Date.now() - 7 * 86400000).toISOString()
    const to = new Date(Date.now() + 60 * 86400000).toISOString()
    Promise.all([
      api<{ meetings: Meeting[] }>(`/api/meetings?from=${from}&to=${to}`),
      api<{ shoots: Shoot[] }>(`/api/video/shoots?from=${from}&to=${to}`),
    ])
      .then(([m, s]) => { setMeetings(m.meetings); setShoots(s.shoots) })
      .catch(e => setError(e.message))
  }, [])

  useEffect(() => {
    load()
    api<{ clients: Array<{ id: string; name: string }> }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(() => {})
    api<{ projects: Array<{ id: string; name: string }> }>('/api/projects?pageSize=100').then(d => setProjects(d.projects)).catch(() => {})
  }, [load])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/meetings', { method: 'POST', body: {
        title: String(fd.get('title')),
        clientId: String(fd.get('clientId')) !== 'none' ? String(fd.get('clientId')) : undefined,
        projectId: String(fd.get('projectId')) !== 'none' ? String(fd.get('projectId')) : undefined,
        startAt: new Date(String(fd.get('date')) + 'T' + String(fd.get('start'))).toISOString(),
        endAt: new Date(String(fd.get('date')) + 'T' + String(fd.get('end'))).toISOString(),
        location: String(fd.get('location')) || undefined,
      } })
      setBusy(false)
      setCreateOpen(false)
      toast({ title: 'Meeting scheduled', description: String(fd.get('title')) })
      load()
    } catch (err) {
      setBusy(false)
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  function openEdit(m: Meeting) {
    setEditTarget(m)
    setEditForm({
      title: m.title,
      date: toDateInput(m.startAt),
      start: toTimeInput(m.startAt),
      end: toTimeInput(m.endAt),
      location: m.location ?? '',
      notes: m.notes ?? '',
    })
  }

  async function onEditSave(e: FormEvent) {
    e.preventDefault()
    if (!editTarget) return
    const startAt = new Date(`${editForm.date}T${editForm.start}`)
    const endAt = new Date(`${editForm.date}T${editForm.end}`)
    if (!editForm.title.trim() || !editForm.date) {
      toast({ title: 'Missing details', description: 'A title and a date are required.', variant: 'destructive' })
      return
    }
    if (endAt <= startAt) {
      toast({ title: 'Invalid times', description: 'The end time must be after the start time.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await api(`/api/meetings/${editTarget.id}`, { method: 'PATCH', body: {
        title: editForm.title.trim(),
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        location: editForm.location.trim() || undefined,
        notes: editForm.notes.trim() || undefined,
      } })
      toast({ title: 'Meeting updated', description: editForm.title.trim() })
      setEditTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setSaving(false) }
  }

  async function onDelete() {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      await api(`/api/meetings/${deleteTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Meeting deleted', description: deleteTarget.title })
      setDeleteTarget(null)
      load()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  const events = [
    ...((meetings ?? []).map(m => ({ kind: 'meeting' as const, id: m.id, title: m.title, when: m.startAt, where: m.location, sub: m.client?.name ?? m.project?.name ?? '', meeting: m }))),
    ...(shoots.map(s => ({ kind: 'shoot' as const, id: s.id, title: s.title, when: `${s.date.slice(0, 10)}T${s.startTime || '09:00'}:00`, where: null, sub: s.project.name, meeting: null as Meeting | null }))),
  ].sort((a, b) => new Date(a.when).getTime() - new Date(b.when).getTime())

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><CalendarDays className="h-6 w-6 text-primary" /> Calendar</h1>
          <p className="text-muted-foreground text-sm">Meetings and shoots in one view.</p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />Schedule meeting</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Schedule meeting</DialogTitle></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="space-y-1.5"><Label htmlFor="m-title">Title</Label><Input id="m-title" name="title" required maxLength={160} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Client</Label>
                  <Select name="clientId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">—</SelectItem>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                </div>
                <div className="space-y-1.5"><Label>Project</Label>
                  <Select name="projectId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">—</SelectItem>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5"><Label htmlFor="m-date">Date</Label><Input id="m-date" name="date" type="date" required /></div>
                <div className="space-y-1.5"><Label htmlFor="m-start">Start</Label><Input id="m-start" name="start" type="time" required defaultValue="10:00" /></div>
                <div className="space-y-1.5"><Label htmlFor="m-end">End</Label><Input id="m-end" name="end" type="time" required defaultValue="11:00" /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="m-loc">Location</Label><Input id="m-loc" name="location" placeholder="Google Meet / office…" /></div>
              <DialogFooter><Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Schedule</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !meetings && <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14" />)}</div>}

      {meetings && (
        events.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <CalendarDays className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">Nothing scheduled in the next 60 days</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {events.map(ev => (
              <Card key={`${ev.kind}-${ev.id}`}>
                <CardContent className="py-3.5 flex flex-wrap items-center gap-3">
                  {ev.kind === 'shoot' ? <Clapperboard className="h-4 w-4 text-primary shrink-0" /> : <Users className="h-4 w-4 text-muted-foreground shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{ev.title}</p>
                    <p className="text-xs text-muted-foreground">{fmtDateTime(ev.when)}{ev.where ? ` · ${ev.where}` : ''} · {ev.sub}</p>
                  </div>
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground border rounded px-1.5 py-0.5">{ev.kind}</span>
                  {ev.kind === 'meeting' && ev.meeting && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => openEdit(ev.meeting)} aria-label={`Edit meeting ${ev.title}`}>
                        <Pencil className="h-3.5 w-3.5 mr-1" />Edit
                      </Button>
                      {canManage && (
                        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busyId === ev.id} onClick={() => setDeleteTarget(ev.meeting)} aria-label={`Delete meeting ${ev.title}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}

      {/* Edit meeting dialog */}
      <Dialog open={!!editTarget} onOpenChange={open => { if (!open) setEditTarget(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit meeting</DialogTitle></DialogHeader>
          <form onSubmit={onEditSave} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="em-title">Title</Label><Input id="em-title" value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} required maxLength={160} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5"><Label htmlFor="em-date">Date</Label><Input id="em-date" type="date" value={editForm.date} onChange={e => setEditForm(f => ({ ...f, date: e.target.value }))} required /></div>
              <div className="space-y-1.5"><Label htmlFor="em-start">Start</Label><Input id="em-start" type="time" value={editForm.start} onChange={e => setEditForm(f => ({ ...f, start: e.target.value }))} required /></div>
              <div className="space-y-1.5"><Label htmlFor="em-end">End</Label><Input id="em-end" type="time" value={editForm.end} onChange={e => setEditForm(f => ({ ...f, end: e.target.value }))} required /></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="em-loc">Location</Label><Input id="em-loc" value={editForm.location} onChange={e => setEditForm(f => ({ ...f, location: e.target.value }))} placeholder="Google Meet / office…" maxLength={200} /></div>
            <div className="space-y-1.5"><Label htmlFor="em-notes">Notes</Label><Textarea id="em-notes" rows={3} value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} maxLength={2000} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete meeting confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete meeting?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; will be permanently removed from the calendar.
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
