import { db } from '@/lib/db'
async function main() {
  const total = await db.auditLog.count()
  process.stdout.write(`Total audit entries: ${total}\n`)
  const logs = await db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 15, select: { action: true, summary: true, createdAt: true, actorName: true } })
  for (const l of logs) process.stdout.write(`${l.createdAt.toISOString()} | ${l.actorName} | ${l.action} | ${l.summary}\n`)
}
main().then(() => process.exit(0)).catch(e => { process.stderr.write(String(e)); process.exit(1) })
