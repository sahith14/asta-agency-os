'use client'

import { useCallback, useEffect, useState, FormEvent } from 'react'
import { api, fmtDate } from '@/lib/client'
import { useMe } from '@/components/app-shell'
import { ROLE_LABELS, CORE_ROLES, DEPARTMENT_LIST, ROLE_DEPARTMENTS } from '@/lib/constants'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useToast } from '@/hooks/use-toast'
import {
  UserPlus, KeyRound, Loader2, Pencil, Trash2, RotateCcw, EyeOff, Mail, Phone,
  Briefcase, ListChecks, PenLine, Scissors, Copy, Check, Building2, Users, UserRound,
} from 'lucide-react'

const EMPLOYMENT_STATUSES = ['ACTIVE', 'ON_LEAVE', 'PROBATION', 'CONTRACT', 'INACTIVE'] as const
const EMPLOYMENT_BADGES: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ON_LEAVE: 'bg-amber-50 text-amber-800 border-amber-200',
  PROBATION: 'bg-stone-100 text-stone-700 border-stone-200',
  CONTRACT: 'bg-stone-100 text-stone-700 border-stone-200',
  INACTIVE: 'bg-zinc-100 text-zinc-500 border-zinc-200',
}

interface Workload { editing: number; writing: number; projects: number; tasks: number }

interface EmployeeRow {
  id: string; name: string; email: string; role: string; roles: string[]
  title: string | null; phone: string | null; department: string | null
  employmentStatus: string; joinedAt: string | null; avatarUrl: string | null
  teamLeadId: string | null; isActive: boolean; mustChangePassword: boolean; createdAt: string
  workload: Workload
}

/* ── One-time temporary password reveal — used by create + reset flows ───── */
function PasswordReveal({ open, onOpenChange, name, password }: { open: boolean; onOpenChange: (o: boolean) => void; name: string; password: string }) {
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
      toast({ title: 'Password copied', description: 'Share it securely — it is shown only once.' })
    } catch {
      toast({ title: 'Copy failed', description: 'Select the password text and copy it manually.', variant: 'destructive' })
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Temporary password for {name}</DialogTitle>
          <DialogDescription>Shown only once — copy it now and hand it over securely. They must change it at first sign-in.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-md border bg-neutral-50 px-3 py-2.5">
          <code className="flex-1 font-mono text-sm tracking-wide break-all select-all">{password}</code>
          <Button type="button" variant="outline" size="sm" onClick={copy} aria-label="Copy temporary password">
            {copied ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}{copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ── Workload chips — editing / writing / projects / tasks ─────────────── */
function WorkloadChips({ workload }: { workload: Workload }) {
  const items = [
    { label: 'editing', value: workload.editing, icon: Scissors },
    { label: 'writing', value: workload.writing, icon: PenLine },
    { label: 'projects', value: workload.projects, icon: Briefcase },
    { label: 'tasks', value: workload.tasks, icon: ListChecks },
  ]
  const total = workload.editing + workload.writing + workload.projects + workload.tasks
  if (total === 0) return <p className="text-xs text-muted-foreground">No open workload.</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(i => (
        <span
          key={i.label}
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs tabular-nums ${i.value > 0 ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-background text-muted-foreground border-neutral-200'}`}
          title={`${i.value} open ${i.label}`}
        >
          <i.icon className="h-3 w-3" />{i.value}
        </span>
      ))}
    </div>
  )
}

/* ── Employee card ─────────────────────────────────────────────────────── */
function EmployeeCard({
  employee, leadName, isOwner, busy, onEdit, onReset, onDeactivate, onReactivate,
}: {
  employee: EmployeeRow; leadName: string | null; isOwner: boolean; busy: boolean
  onEdit: (e: EmployeeRow) => void
  onReset: (e: EmployeeRow) => void
  onDeactivate: (e: EmployeeRow) => void
  onReactivate: (e: EmployeeRow) => void
}) {
  const extraRoles = employee.roles.filter(r => r !== employee.role)
  const initials = employee.name.split(' ').map(p => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
  return (
    <Card className={`hover:border-primary/40 transition-colors h-full ${employee.isActive ? '' : 'opacity-70'}`}>
      <CardContent className="pt-5 space-y-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-semibold text-white" aria-hidden>
            {initials || '?'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold truncate">{employee.name}</p>
              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${EMPLOYMENT_BADGES[employee.employmentStatus] ?? 'bg-stone-100 text-stone-700 border-stone-200'}`}>
                {employee.employmentStatus.replaceAll('_', ' ').toLowerCase()}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate">{employee.title ?? ROLE_LABELS[employee.role] ?? employee.role}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className="bg-neutral-900 text-white border-neutral-900 font-medium">{ROLE_LABELS[employee.role] ?? employee.role}</Badge>
          {extraRoles.map(r => <Badge key={r} variant="outline" className="text-muted-foreground">{ROLE_LABELS[r] ?? r}</Badge>)}
          {employee.mustChangePassword && <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200">temp password</Badge>}
          {!employee.isActive && <Badge variant="outline" className="bg-zinc-100 text-zinc-500 border-zinc-200">deactivated</Badge>}
        </div>

        <div className="space-y-1 text-xs text-muted-foreground">
          <p className="flex items-center gap-2 truncate"><Mail className="h-3.5 w-3.5 shrink-0" />{employee.email}</p>
          <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 shrink-0" />{employee.phone || '—'}</p>
          <p className="flex items-center gap-2"><Building2 className="h-3.5 w-3.5 shrink-0" />{employee.department ?? 'No department'}</p>
          <p className="flex items-center gap-2"><UserRound className="h-3.5 w-3.5 shrink-0" />Reports to {leadName ?? '—'}</p>
          <p className="flex items-center gap-2">Joined {employee.joinedAt ? fmtDate(employee.joinedAt) : fmtDate(employee.createdAt)}</p>
        </div>

        <div className="border-t pt-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1.5">Open workload</p>
          <WorkloadChips workload={employee.workload} />
        </div>

        {isOwner && (
          <div className="flex flex-wrap justify-end gap-1.5 border-t pt-3">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onReset(employee)} aria-label={`Reset password for ${employee.name}`}>
              <KeyRound className="h-3.5 w-3.5 mr-1" />Reset
            </Button>
            <Button size="sm" variant="outline" onClick={() => onEdit(employee)} aria-label={`Edit team member ${employee.name}`}>
              <Pencil className="h-3.5 w-3.5 mr-1" />Edit
            </Button>
            {employee.isActive ? (
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => onDeactivate(employee)} aria-label={`Deactivate ${employee.name}`}>
                <Trash2 className="h-3.5 w-3.5 mr-1" />Deactivate
              </Button>
            ) : (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => onReactivate(employee)} aria-label={`Re-activate ${employee.name}`}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" />Re-activate
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

/* ── Add employee dialog — full directory fields + one-time password ───── */
const EMPTY_FORM = {
  name: '', email: '', role: 'VIDEO_EDITOR', extraRoles: [] as string[],
  title: '', phone: '', department: '', employmentStatus: 'ACTIVE', teamLeadId: '',
}

function AddEmployeeDialog({ employees, onCreated, onReveal }: { employees: EmployeeRow[]; onCreated: () => void; onReveal: (name: string, password: string) => void }) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const [roleFilter, setRoleFilter] = useState('')
  const [saving, setSaving] = useState(false)

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) { setForm({ ...EMPTY_FORM }); setRoleFilter('') } // reset for the next use
  }

  function setRole(role: string) {
    setForm(f => ({ ...f, role, extraRoles: f.extraRoles.filter(r => r !== role), department: ROLE_DEPARTMENTS[role] ?? '' }))
  }

  function toggleExtra(role: string) {
    setForm(f => ({ ...f, extraRoles: f.extraRoles.includes(role) ? f.extraRoles.filter(r => r !== role) : [...f.extraRoles, role] }))
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (form.extraRoles.includes(form.role)) {
      toast({ title: 'Role conflict', description: 'The primary role cannot also be an extra role.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await api<{ employee: { name: string }; temporaryPassword: string }>('/api/team', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.role,
          extraRoles: form.extraRoles,
          title: form.title.trim() || undefined,
          phone: form.phone.trim() || undefined,
          department: form.department || ROLE_DEPARTMENTS[form.role] || undefined,
          employmentStatus: form.employmentStatus,
          teamLeadId: form.teamLeadId || undefined,
        },
      })
      setSaving(false)
      handleOpenChange(false)
      onCreated()
      onReveal(res.employee.name, res.temporaryPassword)
    } catch (err) {
      setSaving(false)
      toast({ title: 'Failed to create team member', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    }
  }

  const extraOptions = CORE_ROLES
    .filter(r => r !== form.role)
    .filter(r => !roleFilter || (ROLE_LABELS[r] ?? r).toLowerCase().includes(roleFilter.toLowerCase()))

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button><UserPlus className="h-4 w-4 mr-1" />Add team member</Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add team member</DialogTitle>
          <DialogDescription>A random temporary password is generated — the member must change it at first sign-in.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="t-name">Full name</Label><Input id="t-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required maxLength={120} /></div>
                <div className="space-y-1.5"><Label htmlFor="t-email">Work email</Label><Input id="t-email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required maxLength={200} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Primary role</Label>
                  <Select value={form.role} onValueChange={setRole}>
                    <SelectTrigger aria-label="Primary role"><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-64">{CORE_ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_LABELS[r] ?? r}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label htmlFor="t-title">Job title</Label><Input id="t-title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} maxLength={120} placeholder="Optional" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="t-phone">Phone</Label><Input id="t-phone" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} maxLength={60} placeholder="Optional" /></div>
                <div className="space-y-1.5">
                  <Label>Department</Label>
                  <Select value={form.department || ROLE_DEPARTMENTS[form.role] || DEPARTMENT_LIST[0]} onValueChange={v => setForm(f => ({ ...f, department: v }))}>
                    <SelectTrigger aria-label="Department"><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-64">
                      {DEPARTMENT_LIST.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">Defaults to the primary role&apos;s department.</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Employment status</Label>
                  <Select value={form.employmentStatus} onValueChange={v => setForm(f => ({ ...f, employmentStatus: v }))}>
                    <SelectTrigger aria-label="Employment status"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {EMPLOYMENT_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replaceAll('_', ' ')}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Team lead</Label>
                  <Select value={form.teamLeadId || 'none'} onValueChange={v => setForm(f => ({ ...f, teamLeadId: v === 'none' ? '' : v }))}>
                    <SelectTrigger aria-label="Team lead"><SelectValue placeholder="No lead" /></SelectTrigger>
                    <SelectContent className="max-h-64">
                      <SelectItem value="none">No lead</SelectItem>
                      {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <Label>Extra roles</Label>
                  <span className="text-xs text-muted-foreground">{form.extraRoles.length} selected</span>
                </div>
                <Input value={roleFilter} onChange={e => setRoleFilter(e.target.value)} placeholder="Filter roles…" aria-label="Filter roles" className="mb-1" />
                <div className="max-h-44 overflow-y-auto rounded-md border p-2 space-y-1">
                  {extraOptions.length === 0 && <p className="text-xs text-muted-foreground px-2 py-1.5">No roles match the filter.</p>}
                  {extraOptions.map(r => (
                    <label key={r} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-neutral-50" htmlFor={`extra-${r}`}>
                      <Checkbox id={`extra-${r}`} checked={form.extraRoles.includes(r)} onCheckedChange={() => toggleExtra(r)} aria-label={`Extra role ${ROLE_LABELS[r] ?? r}`} />
                      <span className="truncate">{ROLE_LABELS[r] ?? r}</span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Extra roles grant additional access alongside the primary role.</p>
              </div>
              <DialogFooter>
                <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create account</Button>
              </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ── Page ──────────────────────────────────────────────────────────────── */
export default function TeamPage() {
  const { me } = useMe()
  const { toast } = useToast()
  const [employees, setEmployees] = useState<EmployeeRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showInactive, setShowInactive] = useState(false)
  const [showAllRoles, setShowAllRoles] = useState(false)
  const [departmentFilter, setDepartmentFilter] = useState<string>('all')

  const [editTarget, setEditTarget] = useState<EmployeeRow | null>(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', role: 'VIDEO_EDITOR', extraRoles: [] as string[], title: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeRow | null>(null)
  const [passwordReveal, setPasswordReveal] = useState<{ name: string; password: string } | null>(null)

  const roles = me?.roles?.length ? me.roles : me?.role ? [me.role] : []
  const isAdmin = roles.includes('OWNER') || roles.includes('AGENCY_ADMIN')
  const isOwner = isAdmin

  const load = useCallback((includeInactive: boolean) => {
    const q = includeInactive ? 'includeInactive=1&pageSize=100' : 'pageSize=100'
    api<{ employees: EmployeeRow[] }>(`/api/team?${q}`).then(d => setEmployees(d.employees)).catch(e => setError(e.message))
  }, [])
  useEffect(() => { load(showInactive) }, [load, showInactive])

  async function resetPassword(employee: EmployeeRow) {
    setBusyId(employee.id)
    try {
      const res = await api<{ temporaryPassword: string }>(`/api/team/${employee.id}/reset-password`, { method: 'POST', body: {} })
      setPasswordReveal({ name: employee.name, password: res.temporaryPassword })
    } catch (err) {
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  function openEdit(s: EmployeeRow) {
    setEditTarget(s)
    setEditForm({
      name: s.name,
      email: s.email,
      role: s.role,
      extraRoles: s.roles.filter(r => r !== s.role),
      title: s.title ?? '',
      phone: s.phone ?? '',
    })
  }

  async function onEditSave(e: FormEvent) {
    e.preventDefault()
    if (!editTarget) return
    if (editForm.name.trim().length < 1 || !/^\S+@\S+\.\S+$/.test(editForm.email.trim())) {
      toast({ title: 'Missing details', description: 'A name and a valid work email are required.', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await api(`/api/team/${editTarget.id}`, { method: 'PATCH', body: {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        role: editForm.role,
        extraRoles: editForm.extraRoles.filter(r => r !== editForm.role),
        title: editForm.title.trim() || undefined,
        phone: editForm.phone.trim() || undefined,
      } })
      toast({ title: 'Team member updated', description: editForm.name.trim() })
      setEditTarget(null)
      load(showInactive)
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setSaving(false) }
  }

  async function onDeactivate() {
    if (!deactivateTarget) return
    setBusyId(deactivateTarget.id)
    try {
      await api(`/api/team/${deactivateTarget.id}`, { method: 'DELETE' })
      toast({ title: 'Team member deactivated', description: `${deactivateTarget.name} can no longer sign in (their sessions were revoked). Re-activate them anytime.` })
      setDeactivateTarget(null)
      load(showInactive)
    } catch (err) {
      toast({ title: 'Deactivate failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  async function onReactivate(s: EmployeeRow) {
    setBusyId(s.id)
    try {
      await api(`/api/team/${s.id}`, { method: 'PATCH', body: { isActive: true } })
      toast({ title: 'Team member re-activated', description: `${s.name} can sign in again.` })
      load(showInactive)
    } catch (err) {
      toast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Unknown error', variant: 'destructive' })
    } finally { setBusyId(null) }
  }

  if (error) return <Alert variant="destructive"><AlertTitle>Failed to load</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  const visibleEmployees = (() => {
    if (!employees) return null
    if (showAllRoles) return employees
    return employees.filter(e => e.roles.some(r => (CORE_ROLES as readonly string[]).includes(r)))
  })()

  // Department sections in canonical order, "Unassigned" trailing.
  const departmentSections = (() => {
    if (!visibleEmployees) return []
    const sections = DEPARTMENT_LIST
      .map(department => ({ department, members: visibleEmployees.filter(e => e.department === department) }))
      .filter(s => s.members.length > 0)
    const unassigned = visibleEmployees.filter(e => !e.department)
    if (unassigned.length > 0) sections.push({ department: 'Unassigned', members: unassigned })
    return sections
  })()

  const visibleSections = departmentFilter === 'all'
    ? departmentSections
    : departmentSections.filter(s => s.department === departmentFilter)

  const leadName = (id: string | null) => id ? employees?.find(e => e.id === id)?.name ?? null : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Team</h1>
          <p className="text-muted-foreground text-sm">The agency directory — departments, roles and live workload.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setShowAllRoles(v => !v)} aria-pressed={showAllRoles}>
            <Users className="h-4 w-4 mr-1" />{showAllRoles ? 'Core 5 roles only' : 'Show legacy roles'}
          </Button>
          {isOwner && (
            <Button variant="outline" onClick={() => setShowInactive(v => !v)} aria-pressed={showInactive}>
              <EyeOff className="h-4 w-4 mr-1" />{showInactive ? 'Hide deactivated' : 'Show deactivated'}
            </Button>
          )}
          {isAdmin && employees && (
            <AddEmployeeDialog
              employees={employees.filter(e => e.isActive)}
              onCreated={() => load(showInactive)}
              onReveal={(name, password) => setPasswordReveal({ name, password })}
            />
          )}
        </div>
      </div>

      {/* Department filter — buttons row */}
      {employees && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by department">
          <button
            onClick={() => setDepartmentFilter('all')}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${departmentFilter === 'all' ? 'bg-neutral-900 text-white border-neutral-900' : 'hover:border-neutral-400'}`}
          >
            All · {visibleEmployees?.length ?? 0}
          </button>
          {departmentSections.map(s => (
            <button
              key={s.department}
              onClick={() => setDepartmentFilter(s.department)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${departmentFilter === s.department ? 'bg-neutral-900 text-white border-neutral-900' : 'hover:border-neutral-400'}`}
              aria-pressed={departmentFilter === s.department}
            >
              {s.department} · {s.members.length}
            </button>
          ))}
        </div>
      )}

      {!employees && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-64" />)}</div>}

      {employees && visibleSections.map(section => (
        <section key={section.department} aria-labelledby={`dept-${section.department.replace(/[^a-z0-9]+/gi, '-')}`}>
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2 id={`dept-${section.department.replace(/[^a-z0-9]+/gi, '-')}`} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
              <Building2 className="h-3.5 w-3.5" />{section.department}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">{section.members.length} {section.members.length === 1 ? 'person' : 'people'}</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {section.members.map(e => (
              <EmployeeCard
                key={e.id}
                employee={e}
                leadName={leadName(e.teamLeadId)}
                isOwner={isOwner}
                busy={busyId === e.id}
                onEdit={openEdit}
                onReset={resetPassword}
                onDeactivate={setDeactivateTarget}
                onReactivate={onReactivate}
              />
            ))}
          </div>
        </section>
      ))}

      {employees && visibleSections.length === 0 && (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          <Users className="h-10 w-10 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No team members here</p>
          <p className="text-sm mt-1">{departmentFilter === 'all' ? 'Add your first team member to build the directory.' : 'Nobody in this department yet.'}</p>
          {departmentFilter === 'all' && isAdmin && <p className="text-sm mt-3">Use &ldquo;Add team member&rdquo; above to create an account.</p>}
        </CardContent></Card>
      )}

      {/* Edit team member dialog (core fields — full profile editing stays with the Founder) */}
      <Dialog open={!!editTarget} onOpenChange={open => { if (!open) setEditTarget(null) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit team member</DialogTitle></DialogHeader>
          <form onSubmit={onEditSave} className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="te-name">Full name</Label><Input id="te-name" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required maxLength={120} /></div>
            <div className="space-y-1.5"><Label htmlFor="te-email">Work email</Label><Input id="te-email" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} required maxLength={200} />
              <p className="text-xs text-muted-foreground">Changing the email revokes their active sessions — they sign in with the new address.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Primary role</Label>
                <Select value={editForm.role} onValueChange={v => setEditForm(f => ({ ...f, role: v, extraRoles: f.extraRoles.filter(r => r !== v) }))}>
                  <SelectTrigger aria-label="Role"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Array.from(new Set([...CORE_ROLES, editForm.role])).map(r => (
                      <SelectItem key={r} value={r}>{ROLE_LABELS[r] ?? r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="te-title">Job title</Label><Input id="te-title" value={editForm.title} onChange={e => setEditForm(f => ({ ...f, title: e.target.value }))} maxLength={120} /></div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <Label>Extra roles (multi-role)</Label>
                <span className="text-xs text-muted-foreground">{editForm.extraRoles.length} selected</span>
              </div>
              <div className="rounded-md border p-2 space-y-1">
                {Array.from(new Set([...CORE_ROLES, ...editForm.extraRoles]))
                  .filter(r => r !== editForm.role)
                  .map(r => (
                    <label key={r} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-neutral-50" htmlFor={`edit-extra-${r}`}>
                      <Checkbox
                        id={`edit-extra-${r}`}
                        checked={editForm.extraRoles.includes(r)}
                        onCheckedChange={() => setEditForm(f => ({
                          ...f,
                          extraRoles: f.extraRoles.includes(r)
                            ? f.extraRoles.filter(x => x !== r)
                            : [...f.extraRoles, r],
                        }))}
                      />
                      <span>{ROLE_LABELS[r] ?? r}</span>
                    </label>
                  ))}
              </div>
              <p className="text-xs text-muted-foreground">Assign multiple roles (e.g. Editor + Videographer) to the same person.</p>
            </div>
            <div className="space-y-1.5"><Label htmlFor="te-phone">Phone</Label><Input id="te-phone" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} maxLength={60} /></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation */}
      <AlertDialog open={!!deactivateTarget} onOpenChange={open => { if (!open) setDeactivateTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate team member?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deactivateTarget?.name}&rdquo; will be deactivated — their sessions are revoked and they can no longer sign in. Their account, role and history are kept and can be re-activated later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={e => { e.preventDefault(); onDeactivate() }}>
              {busyId === deactivateTarget?.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Deactivate'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset / create — one-time password reveal (keyed so copied-state resets between uses) */}
      <PasswordReveal
        key={passwordReveal?.password ?? 'none'}
        open={!!passwordReveal}
        onOpenChange={o => { if (!o) setPasswordReveal(null) }}
        name={passwordReveal?.name ?? ''}
        password={passwordReveal?.password ?? ''}
      />
    </div>
  )
}
