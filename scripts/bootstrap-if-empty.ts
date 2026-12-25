/**
 * Dev bootstrap — guarantees the app always boots into a usable state.
 *
 * Wired into `bun run dev` (package.json). Production-real behaviour — NO demo data:
 *   1. Ensures the database schema exists (runs `prisma db push` only when the
 *      Employee table is unreachable — never touches a healthy database).
 *   2. If there are ZERO employee accounts, creates exactly ONE owner account
 *      (founder@astas.local) with a random password, written to .seed-credentials
 *      (gitignored). No staff, no clients, no sample content — ever.
 *   3. Healthy database → fast no-op.
 *
 * Security properties:
 *   - Never reads or writes .env.
 *   - Never seeds demo/sample data.
 *   - Only writes .seed-credentials (gitignored) when it creates an account.
 *   - Safe to run on every startup; it never mutates existing data.
 *
 * Usage: bun scripts/bootstrap-if-empty.ts  (invoked automatically by `bun run dev`)
 */
import { PrismaClient } from '@prisma/client'
import { randomBytes, scryptSync } from 'crypto'
import { writeFileSync } from 'fs'
import { spawnSync } from 'child_process'

const db = new PrismaClient()

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
}

async function main(): Promise<void> {
  console.log('[bootstrap] Checking database…')

  const tryCount = async (): Promise<number | null> => {
    try {
      return await db.employee.count()
    } catch {
      return null
    }
  }

  let count = await tryCount()

  if (count === null) {
    console.log('[bootstrap] Database schema missing — running prisma db push…')
    const push = spawnSync(process.execPath, ['x', 'prisma', 'db', 'push'], { stdio: 'inherit' })
    if (push.status !== 0) {
      console.error('[bootstrap] prisma db push failed')
      process.exit(push.status ?? 1)
    }
    count = await tryCount()
    if (count === null) {
      console.error('[bootstrap] Database still unreachable after db push')
      process.exit(1)
    }
  }

  if (count === 0) {
    console.log('[bootstrap] No user accounts — creating the owner account…')
    const password = randomBytes(12).toString('base64url') + 'aA1!'
    await db.employee.create({
      data: {
        email: 'founder@astas.local',
        name: 'Founder',
        role: 'OWNER',
        passwordHash: hashPassword(password),
        mustChangePassword: false,
      },
    })
    writeFileSync(
      '.seed-credentials',
      'ASTA AGENCY — owner account\n' +
        `Email: founder@astas.local\n` +
        `Password: ${password}\n` +
        `(created ${new Date().toISOString()} — this file is gitignored; note the password then delete it)\n`,
    )
    console.log('[bootstrap] Owner account created — credentials written to .seed-credentials')
  } else {
    console.log(`[bootstrap] Database ready (${count} account${count === 1 ? '' : 's'}).`)
  }

  await db.$disconnect()
}

main().catch((e) => {
  console.error('[bootstrap] Unexpected failure:', e)
  process.exit(1)
})
