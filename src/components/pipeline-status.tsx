'use client'

/**
 * Shared pipeline status display — used by planner cards, deliverable lists,
 * QC queue, social workspace, dashboards and the client portal progress.
 * Single source of truth for stage labels + badge styling.
 */
import { cn } from '@/lib/utils'

export const STAGE_LABELS: Record<string, string> = {
  IDEA: 'Content Idea',
  WRITING: 'Writing',
  CONTENT_REVIEW: 'Content Review',
  CONTENT_APPROVED: 'Content Approved',
  READY_PRODUCTION: 'Ready for Production',
  SHOOT_SCHEDULED: 'Shoot Scheduled',
  SHOOTING: 'Shooting',
  FOOTAGE_UPLOADING: 'Footage Uploading',
  FOOTAGE_READY: 'Footage Ready',
  EDITING_QUEUE: 'Editing Queue',
  EDITING: 'Editing',
  INTERNAL_REVIEW: 'Internal Review',
  EDITING_CORRECTIONS: 'Corrections',
  QC_APPROVED: 'QC Approved',
  SOCIAL_PREP: 'Social Prep',
  CLIENT_REVIEW: 'Client Review',
  CLIENT_REVISION: 'Client Revision',
  CLIENT_APPROVED: 'Client Approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  DELIVERED: 'Delivered',
  ARCHIVED: 'Archived',
  CANCELLED: 'Cancelled',
}

export const STAGE_ORDER = [
  'IDEA', 'WRITING', 'CONTENT_REVIEW', 'CONTENT_APPROVED', 'READY_PRODUCTION',
  'SHOOT_SCHEDULED', 'SHOOTING', 'FOOTAGE_UPLOADING', 'FOOTAGE_READY',
  'EDITING_QUEUE', 'EDITING', 'INTERNAL_REVIEW', 'EDITING_CORRECTIONS',
  'QC_APPROVED', 'SOCIAL_PREP', 'CLIENT_REVIEW', 'CLIENT_REVISION',
  'CLIENT_APPROVED', 'SCHEDULED', 'PUBLISHED', 'DELIVERED', 'ARCHIVED',
] as const

const STAGE_STYLES: Record<string, string> = {
  IDEA: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  WRITING: 'bg-amber-50 text-amber-800 border-amber-200',
  CONTENT_REVIEW: 'bg-amber-100 text-amber-900 border-amber-300',
  CONTENT_APPROVED: 'bg-lime-50 text-lime-800 border-lime-200',
  READY_PRODUCTION: 'bg-orange-50 text-orange-800 border-orange-200',
  SHOOT_SCHEDULED: 'bg-orange-100 text-orange-900 border-orange-300',
  SHOOTING: 'bg-orange-200 text-orange-900 border-orange-400',
  FOOTAGE_UPLOADING: 'bg-yellow-50 text-yellow-800 border-yellow-200',
  FOOTAGE_READY: 'bg-teal-50 text-teal-800 border-teal-200',
  EDITING_QUEUE: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  EDITING: 'bg-cyan-100 text-cyan-900 border-cyan-300',
  INTERNAL_REVIEW: 'bg-violet-50 text-violet-800 border-violet-200',
  EDITING_CORRECTIONS: 'bg-rose-50 text-rose-800 border-rose-200',
  QC_APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  SOCIAL_PREP: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200',
  CLIENT_REVIEW: 'bg-blue-50 text-blue-800 border-blue-200',
  CLIENT_REVISION: 'bg-rose-100 text-rose-900 border-rose-300',
  CLIENT_APPROVED: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  SCHEDULED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  PUBLISHED: 'bg-green-100 text-green-900 border-green-300',
  DELIVERED: 'bg-neutral-800 text-white border-neutral-800',
  ARCHIVED: 'bg-neutral-50 text-neutral-500 border-neutral-200',
  CANCELLED: 'bg-rose-100 text-rose-700 border-rose-200 line-through',
}

export function StageBadge({ status, className, compact }: { status: string; className?: string; compact?: boolean }) {
  const label = STAGE_LABELS[status] ?? status
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        STAGE_STYLES[status] ?? 'bg-neutral-100 text-neutral-600 border-neutral-200',
        className,
      )}
      title={label}
    >
      {compact ? label.slice(0, 12) + (label.length > 12 ? '…' : '') : label}
    </span>
  )
}

/** Progress fraction of the 21 live stages (CANCELLED excluded). */
export function stageProgress(status: string): number {
  const idx = STAGE_ORDER.indexOf(status as (typeof STAGE_ORDER)[number])
  if (idx === -1) return 0
  return Math.round(((idx + 1) / STAGE_ORDER.length) * 100)
}

export const SOCIAL_STATUS_LABELS: Record<string, string> = {
  AWAITING_COPY: 'Awaiting social copy',
  COPY_IN_PROGRESS: 'Copy in progress',
  READY_CLIENT_REVIEW: 'Ready for client review',
  CLIENT_APPROVED: 'Client approved',
  SCHEDULED: 'Scheduled',
  PUBLISHED: 'Published',
  PUBLISHING_ISSUE: 'Publishing issue',
}

export const REVIEW_STATUS_LABELS: Record<string, string> = {
  PENDING_INTERNAL: 'Pending internal review',
  INTERNAL_REJECTED: 'Rejected internally',
  PENDING_CLIENT: 'Pending client review',
  CLIENT_REJECTED: 'Rejected by client',
  APPROVED: 'Approved',
  SUPERSEDED: 'Superseded',
}
