import { db } from '@/lib/db'
import { hashPassword, generateToken } from '@/lib/auth'

async function main() {
  const email = 'sahithreddy601@gmail.com'
  const existing = await db.employee.findUnique({ where: { email } })
  if (existing) {
    console.log('Already exists:', existing.email, existing.role)
    return
  }
  // Random password nobody is told — this account signs in with Google only.
  const passwordHash = hashPassword(generateToken())
  const employee = await db.employee.create({
    data: {
      name: 'Sahith Reddy',
      email,
      role: 'OWNER',
      title: 'Founder',
      passwordHash,
      mustChangePassword: false,
      isActive: true,
    },
  })
  console.log('Created OWNER account:', employee.email, employee.id)
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
