import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireRole, audit, hashPassword, generateToken, json, jsonError } from '@/lib/auth'
import { parseBody } from '@/lib/rbac'
import { EMPLOYEE_ROLES, ROLE_DEPARTMENTS } from '@/lib/constants'

/**
 * Employee administration — Founder / authorised Super Admin only.
 * Role assignment is centralised: the only place an employee's primary role or
 * extra roles can change. No manager endpoint can grant or alter roles.
 */
const ADMIN_ROLES = ['OWNER', 'AGENCY_ADMIN'] as const

const updateSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().max(200).optional(),
  role: z.enum(EMPLOYEE_ROLES as unknown as [string, ...string[]]).optional(),
  extraRoles: z.array(z.enum(EMPLOYEE_ROLES as unknown as [string, ...string[]])).optional(),
  title: z.string().max(120).optional(),
  phone: z.string().max(60).optional(),
  department: z.string().max(80).optional(),
  employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'PROBATION', 'CONTRACT', 'INACTIVE']).optional(),
  teamLeadId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
})

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ADMIN_ROLES)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, updateSchema)
  if (vErr) return vErr

  const employee = await db.employee.findUnique({ where: { id }, include: { extraRoles: { select: { role: true } } } })
  if (!employee) return jsonError('Team member not found', 404)

  const callerIsOwner = user.roles.includes('OWNER')
  const targetIsOwner = employee.role === 'OWNER' || employee.extraRoles.some(er => er.role === 'OWNER')
  const targetIsAgencyAdmin = employee.role === 'AGENCY_ADMIN' || employee.extraRoles.some(er => er.role === 'AGENCY_ADMIN')

  // Privilege escalation protection: non-OWNER admins cannot modify OWNER accounts,
  // grant OWNER / AGENCY_ADMIN roles, or demote/deactivate AGENCY_ADMIN peers.
  if (!callerIsOwner) {
    if (targetIsOwner) return jsonError('Only an Owner can modify an Owner account', 403)
    if (data.role === 'OWNER' || data.extraRoles?.includes('OWNER')) {
      return jsonError('Only an Owner can grant the Owner role', 403)
    }
    if (data.role === 'AGENCY_ADMIN' || data.extraRoles?.includes('AGENCY_ADMIN')) {
      return jsonError('Only an Owner can grant the Agency Admin role', 403)
    }
    if (targetIsAgencyAdmin && ((data.role && data.role !== employee.role) || data.isActive === false)) {
      return jsonError('Only an Owner can change or deactivate an Agency Admin account', 403)
    }
  }

  // Safety: cannot demote or deactivate the last active OWNER
  if ((data.role && data.role !== 'OWNER' && employee.role === 'OWNER') || (data.isActive === false && employee.role === 'OWNER')) {
    const ownerCount = await db.employee.count({ where: { role: 'OWNER', isActive: true } })
    if (ownerCount <= 1) return jsonError('Cannot demote or deactivate the last active Owner', 400)
  }
  // Guard: AGENCY_ADMIN may not be the last holder when demoted — keep at least one Super Admin apart from the Founder? Not enforced: the Founder is always a Super Admin.

  // Email is an identity change: unique across employees, sessions revoked
  const { email, extraRoles, ...rest } = data
  const updateData: Record<string, unknown> = { ...rest }
  if (email !== undefined) {
    const newEmail = email.trim().toLowerCase()
    if (newEmail !== employee.email) {
      const clashStaff = await db.employee.findFirst({ where: { email: newEmail, NOT: { id } } })
      if (clashStaff) return jsonError('Another team member already uses that email', 409)
      updateData.email = newEmail
    }
  }
  if (data.role && data.role !== employee.role) {
    updateData.department = data.department ?? ROLE_DEPARTMENTS[data.role] ?? employee.department
  }

  const updated = await db.employee.update({ where: { id }, data: updateData })

  // Centralised extra-role assignment (join table, primary excluded)
  if (extraRoles) {
    const target = [...new Set(extraRoles)].filter(r => r !== (updateData.role as string ?? updated.role))
    const current = await db.employeeRole.findMany({ where: { employeeId: id }, select: { role: true } })
    const currentSet = new Set(current.map(c => c.role as string))
    const toAdd = target.filter(r => !currentSet.has(r))
    const toRemove = [...currentSet].filter(r => !target.includes(r))
    if (toAdd.length) await db.employeeRole.createMany({ data: toAdd.map(r => ({ employeeId: id, role: r as 'OWNER' })) })
    for (const r of toRemove) await db.employeeRole.deleteMany({ where: { employeeId: id, role: r as 'OWNER' } })
  }

  if (updateData.email !== undefined) {
    await db.session.deleteMany({ where: { userType: 'EMPLOYEE', userId: id } })
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_EMAIL_CHANGED', 'Employee', id, `Team member email changed ${employee.email} → ${updated.email}. Sessions revoked — they must sign in with the new email.`)
  }
  if (updateData.role !== undefined || extraRoles !== undefined) {
    const roleSummary = extraRoles
      ? `${String(updateData.role ?? updated.role)}${extraRoles.filter(r => r !== (updateData.role ?? updated.role)).length ? ` + extras: ${extraRoles.filter(r => r !== (updateData.role ?? updated.role)).join(', ')}` : ''}`
      : String(updateData.role)
    await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_ROLE_CHANGED', 'Employee', id, `Role assignment changed for ${updated.name} → ${roleSummary}`)
  }
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_UPDATED', 'Employee', id, `Updated team member ${updated.name}`)
  const extras = await db.employeeRole.findMany({ where: { employeeId: id }, select: { role: true } })
  return json({ employee: { id: updated.id, name: updated.name, email: updated.email, role: updated.role, roles: [updated.role, ...extras.map(e => e.role as string)], title: updated.title, phone: updated.phone, department: updated.department, isActive: updated.isActive } })
}

const resetSchema = z.object({ newPassword: z.string().min(10, 'Password must be at least 10 characters').max(200).optional() })

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ADMIN_ROLES)
  if (error) return error
  const { id } = await ctx.params
  const { data, error: vErr } = await parseBody(req, resetSchema)
  if (vErr) return vErr

  const employee = await db.employee.findUnique({ where: { id }, include: { extraRoles: { select: { role: true } } } })
  if (!employee) return jsonError('Team member not found', 404)
  if ((employee.role === 'OWNER' || employee.extraRoles.some(er => er.role === 'OWNER')) && !user.roles.includes('OWNER')) {
    return jsonError('Only an Owner can reset an Owner password', 403)
  }

  const newPassword = data.newPassword ?? generateToken().slice(0, 16)
  await db.employee.update({
    where: { id },
    data: { passwordHash: hashPassword(newPassword), mustChangePassword: true },
  })
  await db.session.deleteMany({ where: { userType: 'EMPLOYEE', userId: id } })
  await db.passwordResetToken.deleteMany({ where: { userType: 'EMPLOYEE', userId: id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_PASSWORD_RESET', 'Employee', id, `Reset password for ${employee.name} (all sessions revoked)`)

  return json({ ok: true, temporaryPassword: newPassword })
}

/** DELETE — soft delete: deactivate the account and revoke every session.
 *  The record is kept (re-activatable via PATCH { isActive: true }) so history
 *  and assignments stay intact. The last active Owner can never be deactivated. */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireRole(req, ADMIN_ROLES)
  if (error) return error
  const { id } = await ctx.params
  const employee = await db.employee.findUnique({ where: { id }, include: { extraRoles: { select: { role: true } } } })
  if (!employee) return jsonError('Team member not found', 404)

  const targetIsOwner = employee.role === 'OWNER' || employee.extraRoles.some(er => er.role === 'OWNER')
  if (targetIsOwner && !user.roles.includes('OWNER')) {
    return jsonError('Only an Owner can deactivate an Owner account', 403)
  }
  if (employee.role === 'OWNER' && employee.isActive) {
    const ownerCount = await db.employee.count({ where: { role: 'OWNER', isActive: true } })
    if (ownerCount <= 1) return jsonError('Cannot deactivate the last active Owner — promote another team member to Owner first', 403)
  }

  await db.employee.update({ where: { id }, data: { isActive: false } })
  await db.session.deleteMany({ where: { userType: 'EMPLOYEE', userId: id } })
  await db.passwordResetToken.deleteMany({ where: { userType: 'EMPLOYEE', userId: id } })
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_DEACTIVATED', 'Employee', id, `Deactivated team member ${employee.name} (all sessions revoked)`)
  return json({ ok: true })
}
