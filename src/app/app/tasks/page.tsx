'use client'

import { useEffect, useState, FormEvent } from 'react'
import { useSearchParams } from 'next/navigation'
import { api, fmtDate } from '@/lib/client'
import { roleCan } from '@/lib/rbac-shared'
import { useMe } from '@/components/app-shell'
import { StatusBadge, PriorityBadge } from '@/components/status-badge'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { ListChecks, Plus, Loader2, ChevronDown, ChevronUp, Send, Pencil, Trash2 } from 'lucide-react'
import { toast } from '@/hooks/use-toast'

interface Task {
  id: string; title: string; description: string | null; status: string; priority: string; dueDate: string | null
  project: { id: string; name: string; reference: string } | null
  assignee: { id: string; name: string } | null
  _count: { comments: number }
}

const STATUSES = ['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE'] as const
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const

export default function TasksPage() {
  const searchParams = useSearchParams()
  const { me } = useMe()
  const canManage = me ? roleCan(me.role, 'tasks.manage') : false
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [team, setTeam] = useState<Array<{ id: string; name: string }>>([])
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([])
  const [error, setError] = useState<string | null>(null)
  const [mine, setMine] = useState(searchParams.get('mine') === 'true')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  const load = (mineOnly: boolean) => {
    api<{ tasks: Task[] }>(`/api/tasks?pageSize=100${mineOnly ? '&mine=true' : ''}`).then(d => setTasks(d.tasks)).catch(e => setError(e.message))
  }
  useEffect(() => {
    load(mine)
    api<{ employees: Array<{ id: string; name: string }> }>('/api/team?pageSize=100').then(d => setTeam(d.employees)).catch(() => {})
    api<{ projects: Array<{ id: string; name: string; reference: string }> }>('/api/projects?pageSize=100').then(d => setProjects(d.projects)).catch(() => {})
  }, [mine])

  async function setStatus(taskId: string, status: string) {
    try {
      await api(`/api/tasks/${taskId}`, { method: 'PATCH', body: { status } })
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    }
    load(mine)
  }

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/tasks', { method: 'POST', body: {
        title: String(fd.get('title')), description: String(fd.get('description')) || undefined,
        projectId: String(fd.get('projectId')) !== 'none' ? String(fd.get('projectId')) : undefined,
        assigneeId: String(fd.get('assigneeId')) !== 'none' ? String(fd.get('assigneeId')) : undefined,
        priority: String(fd.get('priority')),
        dueDate: fd.get('dueDate') ? new Date(String(fd.get('dueDate')) + 'T09:00').toISOString() : undefined,
      } })
      setBusy(false)
      setCreateOpen(false)
      load(mine)
    } catch (err) {
      setBusy(false)
      toast({ title: 'Could not create task', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><ListChecks className="h-6 w-6 text-primary" /> Tasks</h1>
          <p className="text-muted-foreground text-sm">Shared work across both divisions.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={mine} onCheckedChange={c => setMine(!!c)} /> Only mine
          </label>
          {canManage && (
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New task</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>New task</DialogTitle></DialogHeader>
                <form onSubmit={onCreate} className="space-y-4">
                  <div className="space-y-1.5"><Label htmlFor="tk-title">Title</Label><Input id="tk-title" name="title" required maxLength={200} /></div>
                  <div className="space-y-1.5"><Label htmlFor="tk-desc">Description</Label><Textarea id="tk-desc" name="description" rows={2} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Project</Label>
                      <Select name="projectId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="none">General</SelectItem>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
                    </div>
                    <div className="space-y-1.5"><Label>Assignee</Label>
                      <Select name="assigneeId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="none">Unassigned</SelectItem>{team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Priority</Label>
                      <Select name="priority" defaultValue="MEDIUM"><SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select>
                    </div>
                    <div className="space-y-1.5"><Label htmlFor="tk-due">Due date</Label><Input id="tk-due" name="dueDate" type="date" /></div>
                  </div>
                  <DialogFooter><Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create task</Button></DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {error && <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
      {!error && !tasks && <div className="space-y-2">{[...Array(5)].map((_, i) => <Skeleton key={i} className="h-16" />)}</div>}

      {tasks && (
        tasks.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">
            <ListChecks className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No tasks {mine ? 'assigned to you' : 'yet'}</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {tasks.map(t => (
              <Card key={t.id}>
                <CardContent className="py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.project?.name ?? 'General'} · {t.assignee?.name ?? 'Unassigned'}{t.dueDate ? ` · due ${fmtDate(t.dueDate)}` : ''}{t._count.comments ? ` · ${t._count.comments} comments` : ''}</p>
                    </div>
                    <PriorityBadge priority={t.priority} />
                    <Select value={t.status} onValueChange={s => setStatus(t.id, s)}>
                      <SelectTrigger className="w-40 h-8" aria-label="Task status"><SelectValue /></SelectTrigger>
                      <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
                    </Select>
                    {canManage && (
                      <>
                        <EditTaskDialog task={t} team={team} projects={projects} onSaved={() => load(mine)} />
                        <DeleteTaskButton task={t} onDeleted={() => load(mine)} />
                      </>
                    )}
                    <Button size="icon" variant="ghost" aria-label="Toggle details" onClick={() => setExpanded(expanded === t.id ? null : t.id)}>
                      {expanded === t.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                  </div>
                  {expanded === t.id && <TaskDetail task={t} onCommented={() => load(mine)} />}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  )
}

/* ── Edit — every task field can be changed by managers ─────────────────── */
function EditTaskDialog({ task, team, projects, onSaved }: {
  task: Task; team: Array<{ id: string; name: string }>; projects: Array<{ id: string; name: string }>; onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [projectId, setProjectId] = useState(task.project?.id ?? 'none')
  const [assigneeId, setAssigneeId] = useState(task.assignee?.id ?? 'none')
  const [priority, setPriority] = useState(task.priority)
  const [status, setStatus] = useState(task.status)
  const [dueDate, setDueDate] = useState(task.dueDate ? task.dueDate.slice(0, 10) : '')

  useEffect(() => {
    if (!open) return
    setTitle(task.title); setDescription(task.description ?? '')
    setProjectId(task.project?.id ?? 'none'); setAssigneeId(task.assignee?.id ?? 'none')
    setPriority(task.priority); setStatus(task.status)
    setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '')
    setErr(null)
  }, [open, task])

  async function save() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: {
          title, description: description || undefined,
          projectId: projectId === 'none' ? null : projectId,
          assigneeId: assigneeId === 'none' ? null : assigneeId,
          priority, status,
          dueDate: dueDate ? new Date(dueDate + 'T09:00').toISOString() : null,
        },
      })
      setOpen(false)
      onSaved()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to save changes')
    } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Edit task ${task.title}`} title="Edit task">
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit task</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label htmlFor={`et-title-${task.id}`}>Title</Label>
            <Input id={`et-title-${task.id}`} value={title} onChange={e => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`et-desc-${task.id}`}>Description</Label>
            <Textarea id={`et-desc-${task.id}`} rows={3} value={description} onChange={e => setDescription(e.target.value)} maxLength={4000} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger aria-label="Project"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">General</SelectItem>
                  {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId}>
                <SelectTrigger aria-label="Assignee"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {team.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`et-due-${task.id}`}>Due date</Label>
              <Input id={`et-due-${task.id}`} type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" onClick={save} disabled={busy || !title.trim()}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ── Delete — confirm before removing the task and its comments ─────────── */
function DeleteTaskButton({ task, onDeleted }: { task: Task; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  async function remove() {
    setBusy(true)
    try {
      await api(`/api/tasks/${task.id}`, { method: 'DELETE' })
      toast({ title: 'Task deleted', description: task.title })
      onDeleted()
    } catch (err) {
      toast({ title: 'Delete failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusy(false) }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={`Delete task ${task.title}`} title="Delete task" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this task?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{task.title}&rdquo; and its {task._count.comments} comment{task._count.comments === 1 ? '' : 's'} will be permanently removed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete task</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function TaskDetail({ task, onCommented }: { task: Task; onCommented: () => void }) {
  const [comments, setComments] = useState<Array<{ id: string; body: string; createdAt: string; author: { name: string } }>>([])
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  useEffect(() => {
    api<{ comments: typeof comments }>(`/api/tasks/${task.id}/comments`).then(d => setComments(d.comments)).catch(() => {})
  }, [task.id])

  async function submit() {
    if (!body.trim()) return
    setBusy(true)
    setSendError(null)
    try {
      // Comments are created via POST /api/tasks/[id] (the comments route is read-only)
      await api(`/api/tasks/${task.id}`, { method: 'POST', body: { body: body.trim() } })
      setBody('')
      const d = await api<{ comments: typeof comments }>(`/api/tasks/${task.id}/comments`)
      setComments(d.comments)
      onCommented()
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to add comment')
    } finally { setBusy(false) }
  }

  return (
    <div className="mt-3 border-t pt-3 space-y-2">
      {task.description && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{task.description}</p>}
      <div className="space-y-1.5 max-h-40 overflow-y-auto">
        {comments.map(c => (
          <p key={c.id} className="text-xs rounded bg-muted px-3 py-1.5"><strong>{c.author.name}</strong>: {c.body}</p>
        ))}
      </div>
      {sendError && <p className="text-xs text-destructive" role="alert">{sendError}</p>}
      <div className="flex gap-2">
        <Input value={body} onChange={e => setBody(e.target.value)} placeholder="Add a comment…" maxLength={4000}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit() } }} aria-label="Comment" />
        <Button size="sm" onClick={submit} disabled={busy || !body.trim()}><Send className="h-3.5 w-3.5" /><span className="sr-only">Add comment</span></Button>
      </div>
    </div>
  )
}
