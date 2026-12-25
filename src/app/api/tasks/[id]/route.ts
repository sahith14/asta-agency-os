import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, notify, json, jsonError } from '@/lib/auth'
import { can, parseBody } from '@/lib/rbac'

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(4000).optional(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  projectId: z.string().nullable().optional(),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const task = await db.task.findUnique({ where: { id } })
  if (!task) return jsonError('Task not found', 404)
  if (!can(user, 'tasks.manage') && task.assigneeId !== user.userId && task.createdById !== user.userId) {
    return jsonError('You do not have access to comment on this task', 403)
  }
  if (data.projectId) {
    const project = await db.project.findUnique({ where: { id: data.projectId } })
    if (!project) return jsonError('Selected project not found', 404)
  }
  // Managers can fully edit; assignee can work their own task (status/notes only)
  const isManagerial = can(user, 'tasks.manage')
  const isAssignee = task.assigneeId === user.userId
  if (!isManagerial && !isAssignee) return jsonError('You do not have permission to update this task', 403)

  const updateData: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(data)) {
    if (!isManagerial && !['status', 'description'].includes(k)) continue
    if (k === 'dueDate') {
      updateData.dueDate = v === undefined ? undefined : v ? new Date(v as string) : null
    } else {
      updateData[k] = v
    }
  }
  const updated = await db.task.update({
    where: { id },
    data: updateData,
  })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TASK_UPDATED', 'Task', id, `Updated task "${updated.title}" (${updated.status})`)
  return json({ task: updated })
}

const commentSchema = z.object({ body: z.string().min(1).max(4000) })

// DELETE /api/tasks/[id] — managers only; comments cascade with the task
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'tasks.manage')) return jsonError('You do not have permission to delete tasks', 403)
  const { id } = await ctx.params
  const task = await db.task.findUnique({ where: { id } })
  if (!task) return jsonError('Task not found', 404)
  await db.task.delete({ where: { id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TASK_DELETED', 'Task', id, `Deleted task "${task.title}"`)
  return json({ deleted: true })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, commentSchema)
  if (vErr) return vErr
  const task = await db.task.findUnique({ where: { id } })
  if (!task) return jsonError('Task not found', 404)
  if (!can(user, 'tasks.manage') && task.assigneeId !== user.userId && task.createdById !== user.userId) {
    return jsonError('You do not have access to comment on this task', 403)
  }
  const comment = await db.taskComment.create({ data: { taskId: id, authorId: user.userId, body: data.body } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TASK_COMMENT', 'Task', id, `Commented on task "${task.title}"`)
  if (task.assigneeId && task.assigneeId !== user.userId) {
    await notify('EMPLOYEE', task.assigneeId, 'TASK_COMMENT', `New comment on task: ${task.title}`, data.body.slice(0, 120), task.projectId ? `/app/projects/${task.projectId}` : '/app/tasks')
  }
  return json({ comment }, 201)
}
