#!/usr/bin/env node
/**
 * Read-only SQLite database comparator across db/custom.db and backups/*.
 * Never modifies, overwrites, or deletes any database file.
 * Uses Node.js built-in sqlite (node:sqlite) when available or Prisma fallback.
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const REPO = process.cwd()
const { PrismaClient } = require(path.join(REPO, 'node_modules', '@prisma', 'client'))

async function inspectDb(label, filePath) {
  const abs = path.resolve(REPO, filePath)
  if (!fs.existsSync(abs)) {
    return { label, path: filePath, exists: false }
  }
  const stat = fs.statSync(abs)
  const db = new PrismaClient({
    datasources: { db: { url: `file:${abs.replace(/\\/g, '/')}` } },
  })
  try {
    const safeCount = async (fn) => {
      try { return await fn() } catch { return 'n/a' }
    }
    const counts = {
      employees: await safeCount(() => db.employee.count()),
      clientUsers: await safeCount(() => db.clientUser.count()),
      clients: await safeCount(() => db.client.count()),
      projects: await safeCount(() => db.project.count()),
      videoProjects: await safeCount(() => db.videoProject.count()),
      deliverables: await safeCount(() => db.videoDeliverable.count()),
      siteEnquiries: await safeCount(() => db.siteEnquiry.count()),
      proposals: await safeCount(() => db.proposal.count()),
      invoices: await safeCount(() => db.invoice.count()),
      payments: await safeCount(() => db.payment.count()),
      expenses: await safeCount(() => db.productionExpense.count()),
      portfolioItems: await safeCount(() => db.portfolioItem.count()),
      sessions: await safeCount(() => db.session.count()),
      galaxyMessages: await safeCount(() => db.galaxyMessage.count()),
      auditLogs: await safeCount(() => db.auditLog.count()),
    }
    return { label, path: filePath, exists: true, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString(), counts }
  } finally {
    await db.$disconnect()
  }
}

async function main() {
  const targets = [['active', 'db/custom.db']]
  const backupRoot = path.join(REPO, 'backups')
  if (fs.existsSync(backupRoot)) {
    for (const dir of fs.readdirSync(backupRoot).sort()) {
      const candidate = path.join('backups', dir, 'custom.db')
      if (fs.existsSync(path.join(REPO, candidate))) {
        targets.push([dir, candidate])
      }
    }
  }

  const report = []
  for (const [label, rel] of targets) {
    report.push(await inspectDb(label, rel))
  }
  console.log(JSON.stringify(report, null, 2))
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
