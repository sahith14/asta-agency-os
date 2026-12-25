import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { anyGlobalReader, can } from '@/lib/rbac'
import { DEFAULT_SLA_SETTINGS, SLA_SETTING_KEY, slaSettingsSchema, type SlaSettings } from '@/lib/sla-settings'

async function getSlaSettings(): Promise<SlaSettings> {
  try {
    const row = await db.appSetting.findUnique({ where: { key: SLA_SETTING_KEY } })
    if (row?.value) {
      const parsed = slaSettingsSchema.safeParse(JSON.parse(row.value))
      if (parsed.success) return parsed.data
    }
  } catch { /* defaults */ }
  return DEFAULT_SLA_SETTINGS
}

/**
 * GET /api/sla/radar — role-scoped "Needs Attention" SLA radar.
 * Uses real DeliverableStatusHistory transition timestamps (never generic updatedAt)
 * and real Payment aggregations for partially paid invoices.
 */
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error

  const settings = await getSlaSettings()
  const now = new Date()
  const nowMs = now.getTime()

  const globalReader = anyGlobalReader(user.roles)
  const isFinance = can(user, 'finance.read') || user.roles.some(r => ['OWNER', 'AGENCY_ADMIN', 'FINANCE_MANAGER', 'SUPPORT_FINANCE', 'ACCOUNTANT'].includes(r))
  const isEditingRole = globalReader || user.roles.some(r => ['POST_SUPERVISOR', 'LEAD_VIDEO_EDITOR', 'VIDEO_EDITOR', 'ASSISTANT_VIDEO_EDITOR', 'MOTION_GRAPHICS_ARTIST', 'COLOUR_GRADING_ARTIST', 'SOUND_DESIGNER', 'QC_REVIEWER'].includes(r))
  const isShootRole = globalReader || user.roles.some(r => ['DOP', 'PHOTOGRAPHER', 'VIDEOGRAPHER', 'CAMERA_OPERATOR', 'ASSISTANT_CAMERA', 'LIGHTING_TECHNICIAN', 'PRODUCTION_ASSISTANT', 'PRODUCTION_COORDINATOR'].includes(r))
  const isClientReviewRole = globalReader || user.roles.some(r => ['PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CLIENT_SUCCESS_MANAGER', 'SOCIAL_MEDIA_MANAGER'].includes(r))

  // ── A. Upcoming shoots within shootAlertHours missing equipment or call-sheet confirmation
  const shootAlerts: Array<{
    id: string; reference: string; title: string; date: string; startTime: string; endTime: string
    projectName: string; clientName: string; clientPhone: string | null; clientEmail: string | null
    managerName: string | null; crewNames: string[]
    missingEquipment: boolean; missingCallSheet: boolean; href: string
  }> = []

  if (settings.enableShoots && isShootRole) {
    const windowEnd = new Date(nowMs + settings.shootAlertHours * 3600_000)
    const shoots = await db.shootSession.findMany({
      where: {
        status: { in: ['PLANNED', 'SCHEDULED'] },
        date: { gte: new Date(nowMs - 24 * 3600_000), lte: windowEnd },
        ...(globalReader ? {} : {
          OR: [
            { managerId: user.userId },
            { assignments: { some: { employeeId: user.userId } } },
          ],
        }),
      },
      include: {
        project: { select: { name: true, client: { select: { name: true, contactPhone: true, contactEmail: true } } } },
        manager: { select: { name: true } },
        assignments: { include: { employee: { select: { name: true } } } },
        _count: { select: { equipmentReservations: true } },
      },
      orderBy: { date: 'asc' },
      take: 25,
    })

    for (const s of shoots) {
      const missingEquipment = s._count.equipmentReservations === 0
      const missingCallSheet = !s.address?.trim() || (!s.callSheetNotes?.trim() && !s.clientContact?.trim())
      if (!missingEquipment && !missingCallSheet) continue
      shootAlerts.push({
        id: s.id,
        reference: s.reference,
        title: s.title,
        date: s.date.toISOString(),
        startTime: s.startTime,
        endTime: s.endTime,
        projectName: s.project.name,
        clientName: s.project.client.name,
        clientPhone: s.project.client.contactPhone,
        clientEmail: s.project.client.contactEmail,
        managerName: s.manager?.name ?? null,
        crewNames: s.assignments.map(a => a.employee.name),
        missingEquipment,
        missingCallSheet,
        href: `/app/video/shoots/${s.id}`,
      })
    }
  }

  // ── B & C. Editing delays + Client review delays using DeliverableStatusHistory
  const editingAlerts: Array<{
    id: string; reference: string; title: string; status: string; projectName: string; clientName: string
    editorName: string | null; hoursInStage: number; enteredAt: string; enteredBy: string; href: string
  }> = []

  const clientReviewAlerts: Array<{
    id: string; reference: string; title: string; projectName: string; clientName: string
    clientPhone: string | null; clientEmail: string | null; pmName: string | null
    daysWaiting: number; sentAt: string; href: string
  }> = []

  const wantStages: Array<'EDITING_QUEUE' | 'INTERNAL_REVIEW' | 'CLIENT_REVIEW'> = []
  if (settings.enableEditing && isEditingRole) wantStages.push('EDITING_QUEUE', 'INTERNAL_REVIEW')
  if (settings.enableClientReview && isClientReviewRole) wantStages.push('CLIENT_REVIEW')

  if (wantStages.length > 0) {
    const deliverables = await db.videoDeliverable.findMany({
      where: {
        status: { in: wantStages },
        ...(globalReader ? {} : {
          OR: [
            { editorId: user.userId }, { videographerId: user.userId }, { writerId: user.userId },
            { dopId: user.userId }, { photographerId: user.userId }, { qcReviewerId: user.userId },
            { socialManagerId: user.userId }, { project: { managerId: user.userId } },
          ],
        }),
      },
      include: {
        project: {
          select: {
            name: true,
            manager: { select: { name: true } },
            client: { select: { name: true, contactPhone: true, contactEmail: true } },
          },
        },
        editor: { select: { name: true } },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
      take: 100,
    })

    for (const d of deliverables) {
      // Exact genuine transition timestamp into the CURRENT status (never updatedAt!)
      const match = d.statusHistory.find(h => h.toStatus === d.status)
      const enteredAt = match?.createdAt ?? d.createdAt
      const elapsedHours = (nowMs - enteredAt.getTime()) / 3600_000

      if (d.status === 'EDITING_QUEUE' && elapsedHours >= settings.editingDelayHours) {
        editingAlerts.push({
          id: d.id,
          reference: d.reference,
          title: d.title,
          status: d.status,
          projectName: d.project.name,
          clientName: d.project.client.name,
          editorName: d.editor?.name ?? null,
          hoursInStage: Math.round(elapsedHours),
          enteredAt: enteredAt.toISOString(),
          enteredBy: match?.changedByName ?? 'System',
          href: `/app/video/deliverables/${d.id}`,
        })
      } else if (d.status === 'INTERNAL_REVIEW' && elapsedHours >= settings.internalReviewHours) {
        editingAlerts.push({
          id: d.id,
          reference: d.reference,
          title: d.title,
          status: d.status,
          projectName: d.project.name,
          clientName: d.project.client.name,
          editorName: d.editor?.name ?? null,
          hoursInStage: Math.round(elapsedHours),
          enteredAt: enteredAt.toISOString(),
          enteredBy: match?.changedByName ?? 'System',
          href: `/app/video/deliverables/${d.id}`,
        })
      } else if (d.status === 'CLIENT_REVIEW' && elapsedHours >= settings.clientReviewDays * 24) {
        clientReviewAlerts.push({
          id: d.id,
          reference: d.reference,
          title: d.title,
          projectName: d.project.name,
          clientName: d.project.client.name,
          clientPhone: d.project.client.contactPhone,
          clientEmail: d.project.client.contactEmail,
          pmName: d.project.manager?.name ?? null,
          daysWaiting: Math.floor(elapsedHours / 24),
          sentAt: enteredAt.toISOString(),
          href: `/app/video/deliverables/${d.id}`,
        })
      }
    }
  }

  // ── D. Invoice reminders (due soon, due today, overdue, partially paid)
  const invoiceAlerts: Array<{
    id: string; number: string; clientName: string; clientPhone: string | null; clientEmail: string | null
    projectName: string | null; status: string; bucket: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'PARTIAL'
    amount: number; paidAmount: number; outstandingAmount: number; dueDate: string | null; href: string
  }> = []

  if (settings.enableInvoices && isFinance) {
    const startOfToday = new Date(now)
    startOfToday.setHours(0, 0, 0, 0)
    const endOfToday = new Date(now)
    endOfToday.setHours(23, 59, 59, 999)
    const upcomingEnd = new Date(endOfToday.getTime() + settings.invoiceUpcomingDays * 86400_000)

    const invoices = await db.invoice.findMany({
      where: { status: { in: ['SENT', 'OVERDUE'] } },
      include: {
        client: { select: { name: true, contactPhone: true, contactEmail: true } },
        project: { select: { name: true } },
        payments: { select: { amount: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 50,
    })

    for (const inv of invoices) {
      const paidAmount = Math.round(inv.payments.reduce((s, p) => s + p.amount, 0) * 100) / 100
      const outstandingAmount = Math.max(0, Math.round((inv.amount - paidAmount) * 100) / 100)
      if (outstandingAmount <= 0.005) continue

      let bucket: 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'PARTIAL' | null = null
      if (inv.dueDate && inv.dueDate < new Date(startOfToday.getTime() - settings.invoiceOverdueGraceDays * 86400_000)) {
        bucket = 'OVERDUE'
      } else if (inv.status === 'OVERDUE') {
        bucket = 'OVERDUE'
      } else if (inv.dueDate && inv.dueDate >= startOfToday && inv.dueDate <= endOfToday) {
        bucket = 'DUE_TODAY'
      } else if (inv.dueDate && inv.dueDate > endOfToday && inv.dueDate <= upcomingEnd) {
        bucket = 'UPCOMING'
      } else if (paidAmount > 0) {
        bucket = 'PARTIAL'
      }

      if (!bucket) continue
      invoiceAlerts.push({
        id: inv.id,
        number: inv.number,
        clientName: inv.client.name,
        clientPhone: inv.client.contactPhone,
        clientEmail: inv.client.contactEmail,
        projectName: inv.project?.name ?? null,
        status: inv.status,
        bucket,
        amount: inv.amount,
        paidAmount,
        outstandingAmount,
        dueDate: inv.dueDate?.toISOString() ?? null,
        href: '/app/finance',
      })
    }
  }

  const totalAlerts =
    shootAlerts.length + editingAlerts.length + clientReviewAlerts.length + invoiceAlerts.length

  return json({
    generatedAt: now.toISOString(),
    settings,
    totalAlerts,
    shoots: shootAlerts,
    editing: editingAlerts,
    clientReviews: clientReviewAlerts,
    invoices: invoiceAlerts,
  })
}
