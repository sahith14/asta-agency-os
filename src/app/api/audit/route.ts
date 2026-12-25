import { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { requireStaff, json } from '@/lib/auth'
import { can } from '@/lib/rbac'
import { getPagination } from '@/lib/rbac'

export async function GET(req: NextRequest) {
  const { user, error } = await requireStaff(req)
  if (error) return error
  if (!can(user, 'audit.read')) return json({ error: 'You do not have permission to view the audit log' }, 403)
  const url = new URL(req.url)
  const { skip, take } = getPagination(url)
  const entityType = url.searchParams.get('entityType')
  const where = entityType ? { entityType } : {}
  const [total, logs] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take }),
  ])
  return json({ total, logs })
}
