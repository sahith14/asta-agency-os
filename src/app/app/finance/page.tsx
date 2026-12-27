'use client'

import { useEffect, useState, FormEvent } from 'react'
import { api, fmtDate, fmtMoney } from '@/lib/client'
import { currencySymbol } from '@/lib/currency'
import { StatusBadge } from '@/components/status-badge'
import { MessageDispatchButtons } from '@/components/message-dispatch-buttons'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Wallet, Plus, Loader2, Send, CheckCircle2, Ban, Pencil, Trash2, Receipt, Lock } from 'lucide-react'
import { useToast, toast } from '@/hooks/use-toast'
import { useMe } from '@/components/app-shell'

interface Invoice { id: string; number: string; amount: number; status: string; issuedAt: string | null; dueDate: string | null; notes: string | null; client: { name: string; contactEmail?: string | null; contactPhone?: string | null }; project: { name: string; reference: string } | null }
interface Expense { id: string; category: string; description: string; amount: number; incurredAt: string; project: { id: string; name: string; reference: string; client: { name: string } } }
interface Payment { id: string; amount: number; method: string; reference: string | null; notes: string | null; receivedAt: string; client: { id: string; name: string }; invoice: { id: string; number: string; status: string; amount: number } | null }
interface Summary { projects: Array<{ id: string; name: string; serviceType: string; client: string; budget: number; actual: number; contribution: number; marginPct: number | null; invoiced: number; collected: number; outstanding: number }>; totals: { budget: number; actual: number; invoiced: number; collected: number; outstanding: number; contribution: number } }

const EXPENSE_CATEGORIES = ['VIDEOGRAPHER', 'EDITOR_FREELANCER', 'TRAVEL_FUEL', 'EQUIPMENT_RENTAL', 'LOCATION_FEE', 'MUSIC_LICENCE', 'OTHER']

function day(v: string | null): string {
  return v ? new Date(v).toISOString().slice(0, 10) : ''
}

/* ── Invoice edit — drafts only (amount, due date, notes) ─────────────── */
function InvoiceEditButton({ invoice, onSaved }: { invoice: Invoice; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const dueDate = String(fd.get('dueDate') ?? '')
    setErr(null); setBusy(true)
    try {
      await api(`/api/invoices/${invoice.id}`, { method: 'PATCH', body: {
        amount: parseFloat(String(fd.get('amount') ?? '0')),
        dueDate: dueDate ? new Date(dueDate + 'T09:00:00').toISOString() : null,
        notes: String(fd.get('notes') ?? ''),
      } })
      toast({ title: 'Invoice updated', description: `${invoice.number} — ${fmtMoney(parseFloat(String(fd.get('amount') ?? '0')))}` })
      setOpen(false); onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update invoice')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Edit invoice ${invoice.number}`} title="Edit draft invoice">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit draft invoice</DialogTitle>
          <DialogDescription>{invoice.number} · {invoice.client.name} — correct it before sending. Sent invoices are accounting history and can no longer be edited.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ie-amount">Amount ({currencySymbol()})</Label><Input id="ie-amount" name="amount" type="number" min={0.01} step="0.01" required defaultValue={invoice.amount} /></div>
            <div className="space-y-1.5"><Label htmlFor="ie-due">Due date</Label><Input id="ie-due" name="dueDate" type="date" defaultValue={day(invoice.dueDate)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ie-notes">Notes</Label><Textarea id="ie-notes" name="notes" rows={3} maxLength={2000} defaultValue={invoice.notes ?? ''} /></div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ── Invoice delete — draft or voided only ───────────────────────────── */
function InvoiceDeleteButton({ invoice, onDeleted }: { invoice: Invoice; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/invoices/${invoice.id}`, { method: 'DELETE' })
      toast({ title: 'Invoice deleted', description: `${invoice.number} (${invoice.status.toLowerCase()})` })
      onDeleted()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete invoice'
      setErr(msg)
      toast({ title: 'Delete failed', description: msg, variant: 'destructive' })
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Delete invoice ${invoice.number}`} title={`Delete ${invoice.status.toLowerCase()} invoice`} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this invoice?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{invoice.number}&rdquo; ({invoice.status.toLowerCase()}, {fmtMoney(invoice.amount)} for {invoice.client.name}) will be removed permanently. Sent and paid invoices are accounting records and cannot be deleted — void those instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/* ── Expense edit — category, description, amount, date ───────────────── */
function ExpenseEditButton({ expense, onSaved }: { expense: Expense; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function onSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const incurredAt = String(fd.get('incurredAt') ?? '')
    setErr(null); setBusy(true)
    try {
      await api(`/api/expenses/${expense.id}`, { method: 'PATCH', body: {
        category: String(fd.get('category') ?? expense.category),
        description: String(fd.get('description') ?? ''),
        amount: parseFloat(String(fd.get('amount') ?? '0')),
        incurredAt: new Date(incurredAt + 'T09:00:00').toISOString(),
      } })
      toast({ title: 'Expense updated', description: `${String(fd.get('description') ?? '')} — ${fmtMoney(parseFloat(String(fd.get('amount') ?? '0')))}` })
      setOpen(false); onSaved()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Failed to update expense')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" aria-label={`Edit expense ${expense.description}`} title="Edit expense">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit expense</DialogTitle>
          <DialogDescription>{expense.project.name} ({expense.project.reference}) · recorded on the project&apos;s production cost.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4">
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select name="category" defaultValue={expense.category}>
              <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
              <SelectContent>{EXPENSE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ex-desc">Description</Label><Input id="ex-desc" name="description" required maxLength={500} defaultValue={expense.description} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="ex-amount">Amount ({currencySymbol()})</Label><Input id="ex-amount" name="amount" type="number" min={0.01} step="0.01" required defaultValue={expense.amount} /></div>
            <div className="space-y-1.5"><Label htmlFor="ex-date">Incurred on</Label><Input id="ex-date" name="incurredAt" type="date" required defaultValue={day(expense.incurredAt)} /></div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/* ── Expense delete ─────────────────────────────────────────────────── */
function ExpenseDeleteButton({ expense, onDeleted }: { expense: Expense; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function remove() {
    setBusy(true); setErr(null)
    try {
      await api(`/api/expenses/${expense.id}`, { method: 'DELETE' })
      toast({ title: 'Expense deleted', description: `${expense.description} — ${fmtMoney(expense.amount)}` })
      onDeleted()
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to delete expense'
      setErr(msg)
      toast({ title: 'Delete failed', description: msg, variant: 'destructive' })
      setBusy(false)
    }
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Delete expense ${expense.description}`} title="Delete expense" disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
          <AlertDialogDescription>
            &ldquo;{expense.description}&rdquo; ({fmtMoney(expense.amount)} on {expense.project.name}) will be removed from the project&apos;s production costs.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={remove} className="bg-destructive text-white hover:bg-destructive/90">Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default function FinancePage() {
  const { toast } = useToast()
  const { me } = useMe()
  // FINANCE MODULE — invoices, payments and expenses are managed by the
  // finance team (and leadership). Revenue/profit summaries stay
  // founder/super-admin only (the profitability tab is leadership-only).
  const roles = me?.roles && me.roles.length ? me.roles : (me ? [me.role] : [])
  const isLeadership = roles.includes('OWNER') || roles.includes('AGENCY_ADMIN')
  const inFinanceModule = isLeadership || ['FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT'].some(r => roles.includes(r))
  const canManageFinance = isLeadership || roles.includes('FINANCE_MANAGER') || roles.includes('SUPPORT_FINANCE') || roles.includes('ACCOUNTANT')
  const canRecordPayments = canManageFinance
  const [invoices, setInvoices] = useState<Invoice[] | null>(null)
  const [expenses, setExpenses] = useState<Expense[] | null>(null)
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([])
  const [projects, setProjects] = useState<Array<{ id: string; name: string }>>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [expenseBusy, setExpenseBusy] = useState(false)
  const [expenseErr, setExpenseErr] = useState<string | null>(null)
  const [payBusy, setPayBusy] = useState(false)
  const [payErr, setPayErr] = useState<string | null>(null)

  const load = () => {
    api<{ invoices: Invoice[] }>('/api/invoices?pageSize=100').then(d => { setInvoices(d.invoices) }).catch(e => setError(e.message))
    api<{ expenses: Expense[] }>('/api/expenses').then(d => setExpenses(d.expenses)).catch(() => setExpenses([]))
    api<{ payments: Payment[] }>('/api/payments?pageSize=100').then(d => setPayments(d.payments)).catch(() => setPayments([]))
    if (isLeadership) api<Summary>('/api/finance/summary').then(setSummary).catch(() => {})
  }
  useEffect(() => {
    load()
    api<{ clients: Array<{ id: string; name: string }> }>('/api/clients?pageSize=100').then(d => setClients(d.clients)).catch(() => {})
    api<{ projects: Array<{ id: string; name: string }> }>('/api/projects?pageSize=100').then(d => setProjects(d.projects)).catch(() => {})
  }, [])
  useEffect(() => {
    if (!isLeadership) return
    api<Summary>('/api/finance/summary').then(setSummary).catch(() => {})
  }, [isLeadership])

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setBusy(true)
    try {
      await api('/api/invoices', { method: 'POST', body: {
        clientId: String(fd.get('clientId')),
        projectId: String(fd.get('projectId')) !== 'none' ? String(fd.get('projectId')) : undefined,
        amount: parseFloat(String(fd.get('amount'))),
        dueDate: fd.get('dueDate') ? new Date(String(fd.get('dueDate')) + 'T09:00').toISOString() : undefined,
        notes: String(fd.get('notes')) || undefined,
      } })
      setBusy(false); load()
    } catch (err) {
      setBusy(false)
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  async function onCreateExpense(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const incurredAt = String(fd.get('incurredAt') ?? '')
    setExpenseErr(null); setExpenseBusy(true)
    try {
      await api('/api/expenses', { method: 'POST', body: {
        projectId: String(fd.get('projectId')),
        category: String(fd.get('category')),
        description: String(fd.get('description')),
        amount: parseFloat(String(fd.get('amount'))),
        incurredAt: incurredAt ? new Date(incurredAt + 'T09:00:00').toISOString() : undefined,
      } })
      toast({ title: 'Expense recorded', description: `${String(fd.get('description'))} — ${fmtMoney(parseFloat(String(fd.get('amount'))))}` })
      setExpenseBusy(false); load()
    } catch (err) {
      setExpenseErr(err instanceof Error ? err.message : 'Error')
      setExpenseBusy(false)
    }
  }

  async function onCreatePayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const invoiceId = String(fd.get('invoiceId'))
    setPayErr(null); setPayBusy(true)
    try {
      await api('/api/payments', { method: 'POST', body: {
        clientId: String(fd.get('clientId')),
        invoiceId: invoiceId !== 'none' ? invoiceId : undefined,
        amount: parseFloat(String(fd.get('amount'))),
        method: String(fd.get('method') ?? 'BANK_TRANSFER'),
        reference: String(fd.get('reference')) || undefined,
        notes: String(fd.get('notes')) || undefined,
      } })
      toast({ title: 'Payment recorded', description: `${fmtMoney(parseFloat(String(fd.get('amount'))))} from ${clients.find(c => c.id === String(fd.get('clientId')))?.name ?? 'client'}` })
      setPayBusy(false); load()
    } catch (err) {
      setPayErr(err instanceof Error ? err.message : 'Failed to record payment')
      setPayBusy(false)
    }
  }

  async function transition(invoiceId: string, action: 'send' | 'markPaid' | 'void') {
    try {
      await api(`/api/invoices/${invoiceId}`, { method: 'POST', body: { action } })
      load()
    } catch (err) {
      toast({ title: 'Failed', description: err instanceof Error ? err.message : 'Error', variant: 'destructive' })
    }
  }

  if (!inFinanceModule) {
    return (
      <Alert>
        <AlertTitle className="flex items-center gap-2"><Lock className="h-4 w-4" /> Finance is restricted</AlertTitle>
        <AlertDescription>
          Invoices, payments and expenses are managed by the finance team and agency leadership. Revenue and profitability figures remain with the Founder and authorised Super Admin.
        </AlertDescription>
      </Alert>
    )
  }
  if (error) return <Alert variant="destructive"><AlertTitle>Access denied</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Wallet className="h-6 w-6 text-primary" /> Finance</h1>
          <p className="text-muted-foreground text-sm">Invoices, production expenses and project profitability across both divisions.</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-1" />New invoice</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>New invoice</DialogTitle>
              <DialogDescription>Invoices are created as drafts — sending and payment are explicit, audited actions.</DialogDescription></DialogHeader>
            <form onSubmit={onCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Client</Label>
                  <Select name="clientId" required><SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                    <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                </div>
                <div className="space-y-1.5"><Label>Project</Label>
                  <Select name="projectId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">—</SelectItem>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="inv-amount">Amount ({currencySymbol()})</Label><Input id="inv-amount" name="amount" type="number" min={0.01} step="0.01" required /></div>
                <div className="space-y-1.5"><Label htmlFor="inv-due">Due date</Label><Input id="inv-due" name="dueDate" type="date" /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="inv-notes">Notes</Label><Input id="inv-notes" name="notes" /></div>
              <DialogFooter><Button type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create draft</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Tabs defaultValue="invoices">
        <TabsList><TabsTrigger value="invoices">Invoices</TabsTrigger><TabsTrigger value="expenses">Expenses</TabsTrigger><TabsTrigger value="payments">Payments</TabsTrigger>{isLeadership && <TabsTrigger value="profitability">Project profitability</TabsTrigger>}</TabsList>

        <TabsContent value="invoices" className="mt-4">
          {!invoices ? <Skeleton className="h-64" /> : invoices.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground"><Wallet className="h-10 w-10 mx-auto mb-3 opacity-30" /><p className="font-medium">No invoices yet</p></CardContent></Card>
          ) : (
            <Card><CardContent className="pt-6">
              <Table>
                <TableHeader><TableRow><TableHead>Number</TableHead><TableHead>Client</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Issued</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {invoices.map(inv => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-medium">{inv.number}{inv.notes ? <span className="block text-xs text-muted-foreground truncate max-w-48">{inv.notes}</span> : null}</TableCell>
                      <TableCell>{inv.client.name}{inv.project ? <span className="block text-xs text-muted-foreground">{inv.project.name}</span> : null}</TableCell>
                      <TableCell className="text-right font-medium">{fmtMoney(inv.amount)}</TableCell>
                      <TableCell>{fmtDate(inv.issuedAt)}</TableCell>
                      <TableCell>{fmtDate(inv.dueDate)}</TableCell>
                      <TableCell><StatusBadge status={inv.status} /></TableCell>
                      <TableCell>
                        <div className="flex gap-1.5">
                          {inv.status === 'DRAFT' && <Button size="sm" variant="outline" onClick={() => transition(inv.id, 'send')}><Send className="h-3.5 w-3.5 mr-1" />Send</Button>}
                          {['SENT', 'OVERDUE'].includes(inv.status) && <Button size="sm" variant="outline" onClick={() => transition(inv.id, 'markPaid')}><CheckCircle2 className="h-3.5 w-3.5 mr-1" />Mark paid</Button>}
                          {['SENT', 'OVERDUE'].includes(inv.status) && (
                            <MessageDispatchButtons
                              type="invoice_reminder"
                              phone={inv.client.contactPhone}
                              email={inv.client.contactEmail}
                              context={{
                                clientName: inv.client.name,
                                invoiceReference: inv.number,
                                amountLabel: fmtMoney(inv.amount),
                                dueDateLabel: inv.dueDate ? fmtDate(inv.dueDate) : null,
                                projectName: inv.project?.name ?? null,
                              }}
                            />
                          )}
                          {['DRAFT', 'SENT', 'OVERDUE'].includes(inv.status) && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => transition(inv.id, 'void')}><Ban className="h-3.5 w-3.5" /></Button>}
                          {canManageFinance && inv.status === 'DRAFT' && <InvoiceEditButton invoice={inv} onSaved={load} />}
                          {canManageFinance && ['DRAFT', 'VOID'].includes(inv.status) && <InvoiceDeleteButton invoice={inv} onDeleted={load} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="expenses" className="mt-4">
          {!expenses ? <Skeleton className="h-64" /> : (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-base">Production expenses <span className="text-muted-foreground font-normal text-sm">({fmtMoney(expenses.reduce((s, e) => s + e.amount, 0))} total)</span></CardTitle>
                {canManageFinance && (
                  <Dialog>
                    <DialogTrigger asChild><Button size="sm" variant="outline"><Plus className="h-4 w-4 mr-1" />Record expense</Button></DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Record production expense</DialogTitle>
                        <DialogDescription>Expenses feed directly into project profitability — no invoice is issued from here.</DialogDescription></DialogHeader>
                      <form onSubmit={onCreateExpense} className="space-y-4">
                        {expenseErr && <Alert variant="destructive"><AlertDescription>{expenseErr}</AlertDescription></Alert>}
                        <div className="space-y-1.5">
                          <Label>Project</Label>
                          <Select name="projectId" required>
                            <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                            <SelectContent>{projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label>Category</Label>
                            <Select name="category" defaultValue="OTHER">
                              <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                              <SelectContent>{EXPENSE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replaceAll('_', ' ')}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5"><Label htmlFor="nx-amount">Amount ({currencySymbol()})</Label><Input id="nx-amount" name="amount" type="number" min={0.01} step="0.01" required /></div>
                        </div>
                        <div className="space-y-1.5"><Label htmlFor="nx-desc">Description</Label><Input id="nx-desc" name="description" required maxLength={500} /></div>
                        <div className="space-y-1.5"><Label htmlFor="nx-date">Incurred on</Label><Input id="nx-date" name="incurredAt" type="date" /></div>
                        <DialogFooter><Button type="submit" disabled={expenseBusy}>{expenseBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Record expense</Button></DialogFooter>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </CardHeader>
              <CardContent>
                {expenses.length === 0 ? (
                  <div className="py-12 text-center text-muted-foreground">
                    <Receipt className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No expenses recorded yet</p>
                    <p className="text-sm mt-1">Production costs appear here and on each project&apos;s finance tab.</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Project</TableHead><TableHead>Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Date</TableHead>{canManageFinance && <TableHead></TableHead>}</TableRow></TableHeader>
                    <TableBody>
                      {expenses.map(ex => (
                        <TableRow key={ex.id}>
                          <TableCell><span className="font-medium">{ex.project.name}</span><span className="block text-xs text-muted-foreground">{ex.project.client.name}</span></TableCell>
                          <TableCell><StatusBadge status={ex.category} /></TableCell>
                          <TableCell className="max-w-64"><span className="block truncate">{ex.description}</span></TableCell>
                          <TableCell className="text-right font-medium">{fmtMoney(ex.amount)}</TableCell>
                          <TableCell>{fmtDate(ex.incurredAt)}</TableCell>
                          {canManageFinance && (
                            <TableCell>
                              <div className="flex justify-end gap-1.5">
                                <ExpenseEditButton expense={ex} onSaved={load} />
                                <ExpenseDeleteButton expense={ex} onDeleted={load} />
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Payments received from clients — against invoices or as advances. An invoice moves to <span className="font-medium">paid</span> automatically once fully covered.</p>
            {canRecordPayments && (
              <Dialog>
                <DialogTrigger asChild><Button variant="outline"><Receipt className="h-4 w-4 mr-1" />Record payment</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Record a payment</DialogTitle>
                    <DialogDescription>Money received from a client. Link it to an invoice to clear the outstanding balance.</DialogDescription></DialogHeader>
                  <form onSubmit={onCreatePayment} className="space-y-4">
                    {payErr && <Alert variant="destructive"><AlertDescription>{payErr}</AlertDescription></Alert>}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label>Client</Label>
                        <Select name="clientId" required><SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
                          <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
                      </div>
                      <div className="space-y-1.5"><Label>Invoice (optional)</Label>
                        <Select name="invoiceId" defaultValue="none"><SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="none">—</SelectItem>{invoices?.filter(i => i.client && ['DRAFT', 'SENT', 'OVERDUE'].includes(i.status)).map(i => <SelectItem key={i.id} value={i.id}>{i.number} · {fmtMoney(i.amount)}</SelectItem>)}</SelectContent></Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label htmlFor="pay-amount">Amount ({currencySymbol()})</Label><Input id="pay-amount" name="amount" type="number" min={0.01} step="0.01" required /></div>
                      <div className="space-y-1.5"><Label>Method</Label>
                        <Select name="method" defaultValue="BANK_TRANSFER"><SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{['BANK_TRANSFER', 'CARD_ONLINE', 'CASH', 'UPI', 'OTHER'].map(m => <SelectItem key={m} value={m}>{m.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label htmlFor="pay-ref">Reference</Label><Input id="pay-ref" name="reference" placeholder="NEFT / UPI id" /></div>
                      <div className="space-y-1.5"><Label htmlFor="pay-notes">Notes</Label><Input id="pay-notes" name="notes" /></div>
                    </div>
                    <DialogFooter><Button type="submit" disabled={payBusy}>{payBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Record</Button></DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
          <Card className="mt-4">
            <CardHeader><CardTitle className="text-base">Payment history</CardTitle></CardHeader>
            <CardContent>
              {!payments ? <Skeleton className="h-40" /> : payments.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No payments recorded yet.</p>
              ) : (
                <Table>
                  <TableHeader><TableRow><TableHead>Client</TableHead><TableHead>Invoice</TableHead><TableHead>Amount</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead>Received</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {payments.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.client.name}</TableCell>
                        <TableCell>{p.invoice?.number ?? '—'}</TableCell>
                        <TableCell className="font-medium">{fmtMoney(p.amount)}</TableCell>
                        <TableCell className="text-xs uppercase tracking-wide text-muted-foreground">{p.method.replaceAll('_', ' ')}</TableCell>
                        <TableCell>{p.reference ?? p.notes ?? '—'}</TableCell>
                        <TableCell className="text-muted-foreground">{fmtDate(p.receivedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="profitability" className="mt-4">
          {!isLeadership ? <Alert><AlertDescription>Revenue and profitability figures are visible to the Founder and authorised Super Admin only.</AlertDescription></Alert> : !summary ? <Skeleton className="h-64" /> : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-4">
                {[
                  { label: 'Budget', value: summary.totals.budget },
                  { label: 'Actual cost', value: summary.totals.actual },
                  { label: 'Invoiced', value: summary.totals.invoiced },
                  { label: 'Collected', value: summary.totals.collected },
                  { label: 'Outstanding', value: summary.totals.outstanding },
                ].map(c => (
                  <Card key={c.label}><CardContent className="pt-5"><p className="text-xs text-muted-foreground">{c.label}</p><p className="text-lg font-bold mt-0.5">{fmtMoney(c.value)}</p></CardContent></Card>
                ))}
              </div>
              <Card><CardContent className="pt-6">
                <Table>
                  <TableHeader><TableRow><TableHead>Project</TableHead><TableHead>Client</TableHead><TableHead className="text-right">Budget</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Contribution</TableHead><TableHead className="text-right">Margin</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {summary.projects.map(p => (
                      <TableRow key={p.id}>
                        <TableCell><p className="font-medium">{p.name}</p><p className="text-xs text-muted-foreground">{p.serviceType === 'VIDEO_PRODUCTION' ? 'Video' : 'Website'}</p></TableCell>
                        <TableCell>{p.client}</TableCell>
                        <TableCell className="text-right">{fmtMoney(p.budget)}</TableCell>
                        <TableCell className="text-right">{fmtMoney(p.actual)}</TableCell>
                        <TableCell className={`text-right font-medium ${p.contribution < 0 ? 'text-rose-400' : ''}`}>{fmtMoney(p.contribution)}</TableCell>
                        <TableCell className="text-right">{p.marginPct !== null ? `${p.marginPct}%` : '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent></Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
