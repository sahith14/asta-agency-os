import { NextRequest } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { requireStaff, audit, hashPassword, generateToken, notify, json, jsonError } from '@/lib/auth'
import { can, parseBody, getPagination } from '@/lib/rbac'
import { EMPLOYEE_ROLES, ROLE_DEPARTMENTS, DEPARTMENT_LIST } from '@/lib/constants'

// GET /api/team — the agency directory (all staff, name/role/department only,
// no credentials). Includes multi-role assignments + current workload counts.
// Available to anyone who assigns work (tasks.manage) or administers accounts
// (team.manage) — delivery crew never needs the full directory.
export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'tasks.manage') && !can(user, 'team.manage')) {
    return jsonError('You do not have access to the team directory', 403)
  }
  const url = new URL(req.url)
  const { skip, take } = getPagination(url)
  const department = url.searchParams.get('department')
  const search = url.searchParams.get('q')?.trim()
  const includeInactive = url.searchParams.get('includeInactive') === '1' && can(user, 'team.manage')

  const where = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(department ? { department } : {}),
    ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' as const } }, { email: { contains: search, mode: 'insensitive' as const } }] } : {}),
  }

  const [total, employees] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where, skip, take,
      select: {
        id: true, name: true, email: true, role: true, title: true, phone: true,
        department: true, employmentStatus: true, joinedAt: true, avatarUrl: true,
        teamLeadId: true, isActive: true, mustChangePassword: true, createdAt: true,
        extraRoles: { select: { role: true } },
        _count: {
          select: {
            deliverablesEditing: { where: { status: { in: ['EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS'] } } },
            videosWriting: { where: { status: { in: ['IDEA', 'WRITING', 'CONTENT_REVIEW'] } } },
            projectManaging: { where: { isArchived: false } },
            tasksAssigned: { where: { status: { in: ['TODO', 'IN_PROGRESS', 'BLOCKED'] } } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ])
  return json({
    total,
    departments: DEPARTMENT_LIST,
    employees: employees.map(e => ({
      ...e,
      roles: [e.role, ...e.extraRoles.map(r => r.role as string)],
      extraRoles: undefined,
      workload: {
        editing: e._count.deliverablesEditing,
        writing: e._count.videosWriting,
        projects: e._count.projectManaging,
        tasks: e._count.tasksAssigned,
      },
      _count: undefined,
    })),
  })
}

const createSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(200),
  role: z.enum(EMPLOYEE_ROLES as unknown as [string, ...string[]]),
  extraRoles: z.array(z.enum(EMPLOYEE_ROLES as unknown as [string, ...string[]])).default([]),
  title: z.string().max(120).optional(),
  phone: z.string().max(60).optional(),
  department: z.enum(DEPARTMENT_LIST as unknown as [string, ...string[]]).optional(),
  employmentStatus: z.enum(['ACTIVE', 'ON_LEAVE', 'PROBATION', 'CONTRACT', 'INACTIVE']).default('ACTIVE'),
  joinedAt: z.string().datetime().optional(),
  teamLeadId: z.string().optional(),
})

export async function POST(req: NextRequest) {
  // Strictly Founder (OWNER) only can create accounts and assign roles
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!user.roles.includes('OWNER')) return jsonError('Only the Founder can add team members and assign roles', 403)
  const { data, error: vErr } = await parseBody(req, createSchema)
  if (vErr) return vErr

  const callerIsOwner = user.roles.includes('OWNER')
  if ((data.role === 'OWNER' || data.extraRoles.includes('OWNER')) && !callerIsOwner) {
    return jsonError('Only an Owner can create or assign the Owner role', 403)
  }
  if ((data.role === 'AGENCY_ADMIN' || data.extraRoles.includes('AGENCY_ADMIN')) && !callerIsOwner) {
    return jsonError('Only an Owner can grant the Agency Admin role', 403)
  }

  const email = data.email.toLowerCase().trim()
  const existing = await db.employee.findUnique({ where: { email } })
  if (existing) return jsonError('A team member with this email already exists', 409)

  const tempPassword = generateToken().slice(0, 16)
  const employee = await db.employee.create({
    data: {
      name: data.name, email, role: data.role as 'OWNER', title: data.title, phone: data.phone,
      department: data.department ?? ROLE_DEPARTMENTS[data.role] ?? null,
      employmentStatus: data.employmentStatus,
      joinedAt: data.joinedAt ? new Date(data.joinedAt) : new Date(),
      teamLeadId: data.teamLeadId ?? null,
      passwordHash: hashPassword(tempPassword), mustChangePassword: true,
    },
  })
  // Multi-role assignments (excluding the primary, kept in the join table only)
  const extras = [...new Set(data.extraRoles)].filter(r => r !== data.role)
  if (extras.length > 0) {
    await db.employeeRole.createMany({ data: extras.map(r => ({ employeeId: employee.id, role: r as 'OWNER' })) })
  }
  await audit({ userType: 'EMPLOYEE', userId: user.userId, name: user.name }, 'TEAM_CREATED', 'Employee', employee.id, `Created team member ${employee.name} (${employee.role}${extras.length ? ` + ${extras.join(', ')}` : ''})`)
  await notify('EMPLOYEE', employee.id, 'TEAM_WELCOME', 'Welcome to AgencyOS', 'Your account has been created. Please ask the Founder for your temporary password and change it on first sign-in.', '/login')

  return json({ employee: { id: employee.id, name: employee.name, email: employee.email, role: employee.role, roles: [employee.role, ...extras] }, temporaryPassword: tempPassword }, 201)
}
