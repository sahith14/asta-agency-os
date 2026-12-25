import { randomBytes, createHash } from 'crypto'
import { db } from '@/lib/db'

/** Cryptographically secure 256-bit URL-safe share token. */
export function generateShareToken(): string {
  return randomBytes(32).toString('base64url')
}

/** SHA-256 hex digest — ONLY the hash is ever persisted in the database. */
export function hashShareToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

export function formatTimecodeMs(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

/**
 * Determine whether raw draft download is allowed for a deliverable's project.
 * Policy: downloads stay LOCKED until ALL non-void invoices on the project
 * (or at least one final invoice with zero outstanding balance across the
 * project) are fully settled via actual Payment records — OR an explicit
 * Founder override is recorded on the ReviewShareToken.
 */
export async function checkDownloadEligibility(
  projectId: string,
  token: { allowDownload: boolean; downloadUnlockedAt: Date | null },
): Promise<{ allowed: boolean; reason: string }> {
  if (token.allowDownload && token.downloadUnlockedAt) {
    return { allowed: true, reason: 'Explicitly unlocked by Founder override' }
  }

  const invoices = await db.invoice.findMany({
    where: { projectId, status: { not: 'VOID' } },
    select: { id: true, amount: true, status: true, payments: { select: { amount: true } } },
  })

  if (invoices.length === 0) {
    return { allowed: false, reason: 'Downloads are locked until the final invoice is issued and fully paid.' }
  }

  let totalInvoiced = 0
  let totalPaid = 0
  for (const inv of invoices) {
    totalInvoiced += inv.amount
    const paidSum = inv.payments.reduce((s, p) => s + p.amount, 0)
    totalPaid += inv.status === 'PAID' ? Math.max(inv.amount, paidSum) : paidSum
  }

  const outstanding = Math.round((totalInvoiced - totalPaid) * 100) / 100
  if (totalInvoiced > 0 && outstanding <= 0.005) {
    return { allowed: true, reason: 'All project invoices are settled in full.' }
  }

  return {
    allowed: false,
    reason: `Downloads remain locked until the outstanding balance (${outstanding.toFixed(2)}) is paid in full.`,
  }
}

export const REVIEW_MANAGER_ROLES = [
  'OWNER', 'AGENCY_ADMIN', 'OPERATIONS_MANAGER',
  'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'CLIENT_MANAGER', 'CLIENT_SUCCESS_MANAGER',
] as const
