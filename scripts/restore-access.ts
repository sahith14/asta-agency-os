import { db } from '@/lib/db'
import { hashPassword } from '@/lib/auth'

async function main() {
  // 1 — restore the known demo password on the founder account
  const founder = await db.employee.findUnique({ where: { email: 'founder@astas.local' } })
  if (!founder) throw new Error('founder missing')
  await db.employee.update({
    where: { id: founder.id },
    data: { passwordHash: hashPassword('AstaAdmin!2026'), mustChangePassword: false },
  })
  process.stdout.write(`founder@astas.local → password reset to AstaAdmin!2026\n`)

  // 2 — re-create the Google sign-in OWNER account (wiped with the DB reset)
  const email = 'sahithreddy601@gmail.com'
  const existing = await db.employee.findUnique({ where: { email } })
  if (!existing) {
    await db.employee.create({
      data: {
        name: 'Sahith Reddy', email, role: 'OWNER', title: 'Founder',
        passwordHash: hashPassword('google-only-random-unguessable'),
        mustChangePassword: false, isActive: true,
      },
    })
    process.stdout.write(`${email} → OWNER account re-created for Google sign-in\n`)
  } else {
    process.stdout.write(`${email} → already exists\n`)
  }
}
main().then(() => process.exit(0)).catch(e => { process.stderr.write(String(e)); process.exit(1) })
