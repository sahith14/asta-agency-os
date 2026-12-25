import { db } from '@/lib/db'
async function main() {
  const logs = await db.auditLog.findMany({
    where: { OR: [{ action: { contains: 'PORTFOLIO' } }, { entityType: 'PortfolioItem' }] },
    orderBy: { createdAt: 'desc' }, take: 20,
    select: { action: true, summary: true, createdAt: true, actorName: true },
  })
  process.stdout.write(`Portfolio audit entries: ${logs.length}\n`)
  for (const l of logs) process.stdout.write(`${l.createdAt.toISOString()} ${l.actorName}: ${l.action} — ${l.summary}\n`)
  const counts = await db.$transaction([db.client.count(), db.project.count(), db.task.count()])
  process.stdout.write(`clients=${counts[0]} projects=${counts[1]} tasks=${counts[2]}\n`)
}
main().then(() => process.exit(0)).catch(e => { process.stderr.write(String(e)); process.exit(1) })
