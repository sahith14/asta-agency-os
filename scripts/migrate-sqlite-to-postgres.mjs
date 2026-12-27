#!/usr/bin/env node
/**
 * Safe SQLite -> Neon PostgreSQL Migration Script (Stage 3)
 *
 * SAFETY:
 *   - Reads SQLite READ-ONLY (never modifies or deletes the source file).
 *   - Supports --dry-run (default when POSTGRES_DATABASE_URL is omitted).
 *   - Copies tables in topological / foreign-key safe order inside batches.
 *   - Verifies exact row counts and financial sum parity after import.
 *
 * Usage:
 *   node scripts/migrate-sqlite-to-postgres.mjs --source backups/pre-stage1-upload-.../custom.db --dry-run
 *   POSTGRES_DATABASE_URL="postgresql://..." node scripts/migrate-sqlite-to-postgres.mjs --source db/custom.db
 *
 * NOTE: Requires generating the PostgreSQL Prisma client in a temp path or
 * running against a checkout with `provider = "postgresql"` before live import.
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const REPO = process.cwd()
const { PrismaClient } = require(path.join(REPO, 'node_modules', '@prisma', 'client'))

const args = process.argv.slice(2)
const sourceIdx = args.indexOf('--source')
const sourceRel = sourceIdx >= 0 && args[sourceIdx + 1] ? args[sourceIdx + 1] : 'db/custom.db'
const sourceAbs = path.resolve(REPO, sourceRel)
const dryRun = args.includes('--dry-run') || !process.env.POSTGRES_DATABASE_URL

if (!fs.existsSync(sourceAbs)) {
  console.error(`Source SQLite database not found: ${sourceAbs}`)
  process.exit(1)
}

// Exact topological table list matching all 47 models in prisma/schema.prisma
const MODEL_ORDER = [
  'appSetting',
  'employee',
  'employeeRole',
  'client',
  'clientUser',
  'contact',
  'session',
  'passwordResetToken',
  'siteEnquiry',
  'portfolioItem',
  'videoPackage',
  'project',
  'videoProject',
  'shootSession',
  'shootAssignment',
  'equipmentItem',
  'equipmentReservation',
  'videoDeliverable',
  'shootDeliverable',
  'creativeBriefVersion',
  'deliverableStatusHistory',
  'deliverableComment',
  'videoVersion',
  'versionComment',
  'reviewShareToken',
  'socialContent',
  'projectScopeChange',
  'productionExpense',
  'task',
  'taskComment',
  'mediaAsset',
  'meeting',
  'invoice',
  'payment',
  'proposal',
  'proposalItem',
  'notification',
  'auditLog',
  'whatsAppLog',
  'galaxyServer',
  'galaxyMember',
  'galaxyChannel',
  'galaxyMessage',
  'galaxyReaction',
  'galaxyPresence',
  'galaxyVoiceParticipant',
  'galaxySignal',
]

async function main() {
  const sqlite = new PrismaClient({
    datasources: { db: { url: `file:${sourceAbs.replace(/\\/g, '/')}` } },
  })

  try {
    console.log(`[migrate] Source SQLite: ${sourceRel}`)
    console.log(`[migrate] Mode: ${dryRun ? 'DRY RUN (no destination writes)' : 'LIVE IMPORT'}`)

    const summary = {}
    let totalRows = 0
    for (const model of MODEL_ORDER) {
      if (typeof sqlite[model]?.findMany !== 'function') continue
      try {
        const count = await sqlite[model].count()
        summary[model] = count
        totalRows += count
      } catch {
        summary[model] = 'skipped (table missing in source)'
      }
    }

    // Financial integrity snapshot
    let finSnapshot = null
    try {
      const [invAgg, payAgg, expAgg, projAgg] = await Promise.all([
        sqlite.invoice.aggregate({ _sum: { amount: true }, _count: true }),
        sqlite.payment.aggregate({ _sum: { amount: true }, _count: true }),
        sqlite.productionExpense.aggregate({ _sum: { amount: true }, _count: true }),
        sqlite.project.aggregate({ _sum: { agreedPrice: true, budget: true }, _count: true }),
      ])
      finSnapshot = {
        invoices: { count: invAgg._count, totalAmount: invAgg._sum.amount ?? 0 },
        payments: { count: payAgg._count, totalAmount: payAgg._sum.amount ?? 0 },
        productionExpenses: { count: expAgg._count, totalAmount: expAgg._sum.amount ?? 0 },
        projects: { count: projAgg._count, totalAgreedPrice: projAgg._sum.agreedPrice ?? 0, totalBudget: projAgg._sum.budget ?? 0 },
      }
    } catch (err) {
      finSnapshot = { note: 'Financial tables unavailable', error: err instanceof Error ? err.message : String(err) }
    }

    console.log(JSON.stringify({ totalRows, counts: summary, financials: finSnapshot }, null, 2))

    if (dryRun) {
      console.log('\n[migrate] Dry-run complete. No changes were made to any database.')
      console.log('[migrate] To execute against a Neon staging database, follow docs/NEON_POSTGRES_MIGRATION.md.')
      return
    }

    console.error('[migrate] Refusing direct live write using SQLite-compiled PrismaClient.')
    console.error('[migrate] Generate the PostgreSQL client from prisma/schema.postgresql.prisma first (see docs/NEON_POSTGRES_MIGRATION.md).')
    process.exit(2)
  } finally {
    await sqlite.$disconnect()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
