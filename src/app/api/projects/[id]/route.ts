import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, notify, json, jsonError } from '@/lib/auth'
import { can, anyGlobalReader, parseBody } from '@/lib/rbac'

async function loadProjectForUser(id: string, user: { userId: string; role: string; roles: string[] }) {
  const project = await db.project.findUnique({
    where: { id },
    include: {
      client: { select: { id: true, name: true, businessCategory: true, contactName: true, contactEmail: true } },
      manager: { select: { id: true, name: true } },
      videoProject: { include: { package: { select: { id: true, name: true, videoCount: true, revisionRounds: true } }, scopeChanges: { orderBy: { createdAt: 'desc' } } } },
      deliverables: { orderBy: { createdAt: 'asc' }, include: { videographer: { select: { id: true, name: true } }, editor: { select: { id: true, name: true } } } },
      shoots: { orderBy: { date: 'asc' } },
      tasks: { include: { assignee: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
      expenses: { orderBy: { incurredAt: 'desc' } },
      invoices: { orderBy: { createdAt: 'desc' } },
      mediaAssets: { orderBy: { createdAt: 'desc' } },
    },
  })
  if (!project) return { project: null, forbidden: false }
  if (anyGlobalReader(user.roles)) return { project, forbidden: false }
  // Assigned-only scope
  const shootAssigned = await db.shootAssignment.findFirst({ where: { employeeId: user.userId, session: { projectId: id } } })
  const assigned =
    project.managerId === user.userId ||
    project.deliverables.some(d =>
      [d.editorId, d.videographerId, d.writerId, d.dopId, d.photographerId, d.qcReviewerId, d.socialManagerId].includes(user.userId),
    ) ||
    project.tasks.some(t => t.assigneeId === user.userId) ||
    !!shootAssigned
  if (assigned) return { project, forbidden: false }
  return { project: null, forbidden: true }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { project, forbidden } = await loadProjectForUser(id, user)
  if (forbidden) return jsonError('You do not have access to this project', 403)
  if (!project) return jsonError('Project not found', 404)
  // MONEY VISIBILITY — budget/agreed price, expenses, invoices and scope-change
  // price impacts are the founder's eyes only. Other roles get the operational
  // project (deliverables, shoots, tasks, media) without any money fields.
  if (!can(user, 'finance.read')) {
    const sanitized = {
      ...project,
      agreedPrice: null,
      budget: null,
      expenses: [],
      invoices: [],
      videoProject: project.videoProject
        ? { ...project.videoProject, scopeChanges: project.videoProject.scopeChanges.map(sc => ({ ...sc, priceImpact: null })) }
        : project.videoProject,
    }
    return json({ project: sanitized })
  }
  return json({ project })
}

const updateSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  clientId: z.string().optional(),
  status: z.enum(['DISCOVERY', 'IN_PROGRESS', 'REVIEW', 'COMPLETED', 'ON_HOLD', 'CANCELLED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  managerId: z.string().nullable().optional(),
  brief: z.string().max(8000).optional(),
  notes: z.string().max(4000).optional(),
  startDate: z.string().datetime().nullable().optional(),
  targetDate: z.string().datetime().nullable().optional(),
  agreedPrice: z.number().min(0).max(10_000_000).nullable().optional(),
  budget: z.number().min(0).max(10_000_000).nullable().optional(),
  isArchived: z.boolean().optional(),
  video: z.object({
    businessCategory: z.string().max(80).optional(),
    campaignObjective: z.string().max(2000).optional(),
    targetAudience: z.string().max(2000).optional(),
    distributionPlatforms: z.string().max(500).optional(),
    targetFormats: z.string().max(500).optional(),
    shootLocations: z.string().max(1000).optional(),
    creativeDirection: z.string().max(4000).optional(),
    contractNotes: z.string().max(4000).optional(),
    clientVisibleNotes: z.string().max(4000).optional(),
    revisionAllowance: z.number().int().min(0).max(20).optional(),
  }).optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'projects.manage')) return jsonError('You do not have permission to update projects', 403)
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const existing = await db.project.findUnique({ where: { id }, include: { videoProject: true } })
  if (!existing) return jsonError('Project not found', 404)

  if (data.managerId) {
    const manager = await db.employee.findUnique({ where: { id: data.managerId } })
    if (!manager || !manager.isActive) return jsonError('Selected project manager not found', 404)
  }
  if (data.clientId) {
    const client = await db.client.findUnique({ where: { id: data.clientId } })
    if (!client) return jsonError('Selected client not found', 404)
  }

  const { video, ...projectData } = data
  // Money writes are founder-only — non-founders cannot move prices/budgets.
  if (!can(user, 'finance.manage')) { delete projectData.agreedPrice; delete projectData.budget }
  const project = await db.project.update({ where: { id }, data: {
    ...projectData,
    startDate: projectData.startDate === undefined ? undefined : projectData.startDate ? new Date(projectData.startDate) : null,
    targetDate: projectData.targetDate === undefined ? undefined : projectData.targetDate ? new Date(projectData.targetDate) : null,
  } })

  if (video && existing.videoProject) {
    await db.videoProject.update({ where: { id: existing.videoProject.id }, data: video })
  }

  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PROJECT_UPDATED', 'Project', id, `Updated project ${project.name}`)
  if (data.clientId && data.clientId !== existing.clientId) {
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PROJECT_UPDATED', 'Project', id, `Reassigned project ${project.name} (${project.reference}) to a different client`)
  }
  if (data.managerId && data.managerId !== existing.managerId && data.managerId !== user.userId) {
    await notify('EMPLOYEE', data.managerId, 'PROJECT_ASSIGNED', `You are now the project manager for ${project.name}`, undefined, `/app/projects/${project.id}`)
  }
  // Strip money from the response for non-founders (same policy as GET).
  const moneyVisible = can(user, 'finance.read')
  return json({ project: moneyVisible ? project : { ...project, agreedPrice: null, budget: null } })
}

/* ── DELETE — removes the project together with its working records ────────
 * Order matters: child rows without onDelete: Cascade must be cleared or
 * deleted before the project itself. Financial records are preserved —
 * invoices are detached (projectId → null) so billing history survives;
 * meetings/tickets are detached, everything operational is deleted. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'projects.manage')) return jsonError('You do not have permission to delete projects', 403)
  const { id } = await ctx.params

  const project = await db.project.findUnique({
    where: { id },
    include: {
      tasks: { select: { id: true } },
      deliverables: { select: { id: true, replacesId: true } },
      shoots: { select: { id: true } },
      videoProject: { select: { id: true } },
    },
  })
  if (!project) return jsonError('Project not found', 404)
  const expenseCount = await db.productionExpense.count({ where: { projectId: id } })
  if (expenseCount > 0 && !can(user, 'finance.manage')) {
    return jsonError('This project has recorded expenses. Only finance leadership can delete it — archive it instead.', 403)
  }

  await db.$transaction(async tx => {
    // Keep financial + cross-referenced records, but detach them
    await tx.invoice.updateMany({ where: { projectId: id }, data: { projectId: null } })
    await tx.meeting.updateMany({ where: { projectId: id }, data: { projectId: null } })

    // Working records are deleted with the project
    await tx.taskComment.deleteMany({ where: { task: { projectId: id } } })
    await tx.task.deleteMany({ where: { projectId: id } })
    await tx.productionExpense.deleteMany({ where: { projectId: id } })
    await tx.mediaAsset.deleteMany({ where: { projectId: id } })

    // Replacement self-links between this project's deliverables go first
    await tx.videoDeliverable.updateMany({ where: { projectId: id, replacesId: { not: null } }, data: { replacesId: null } })
    await tx.versionComment.deleteMany({ where: { version: { deliverable: { projectId: id } } } })
    await tx.videoVersion.deleteMany({ where: { deliverable: { projectId: id } } })
    await tx.creativeBriefVersion.deleteMany({ where: { deliverable: { projectId: id } } })
    await tx.shootDeliverable.deleteMany({ where: { OR: [{ deliverable: { projectId: id } }, { session: { projectId: id } }] } })
    await tx.videoDeliverable.deleteMany({ where: { projectId: id } })

    await tx.equipmentReservation.deleteMany({ where: { session: { projectId: id } } })
    await tx.shootAssignment.deleteMany({ where: { session: { projectId: id } } })
    await tx.shootSession.deleteMany({ where: { projectId: id } })

    await tx.projectScopeChange.deleteMany({ where: { videoProject: { projectId: id } } })
    await tx.videoProject.deleteMany({ where: { projectId: id } })
    await tx.project.delete({ where: { id } })
  })

  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'PROJECT_DELETED', 'Project', id, `Deleted project ${project.name} (${project.reference})`)
  return json({ deleted: true })
}
