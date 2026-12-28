#!/usr/bin/env node
/**
 * One-time interactive initial Founder (OWNER) account creator.
 *
 * Security guarantees:
 *  - Loads DATABASE_URL from .env.local in memory only (never modifies .env or .env.local).
 *  - Never hardcodes credentials, never writes plaintext passwords to any file.
 *  - Masked TTY password entry (zero echo to terminal); never prints password or hash.
 *  - Locked by default to the Neon staging endpoint (ep-lingering-dawn-brty5nw0).
 *  - Uses exact scrypt hashing format matching src/lib/auth.ts (16-byte random salt, 64-byte key).
 *  - Runs inside a single database transaction; aborts if any OWNER or matching email exists.
 *  - Creates ZERO portfolio items, clients, projects, or demo records.
 */
import fs from 'fs'
import path from 'path'
import readline from 'readline'
import { randomBytes, scryptSync } from 'crypto'
import { PrismaClient } from '@prisma/client'

const EXPECTED_STAGING_ENDPOINT = 'ep-lingering-dawn-brty5nw0'

function loadEnvLocalDatabaseUrl() {
  const envPath = path.join(process.cwd(), '.env.local')
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8')
    for (const line of raw.split(/\r?\n/)) {
      const t = line.trim()
      if (!t || t.startsWith('#')) continue
      const idx = t.indexOf('=')
      if (idx === -1) continue
      const key = t.slice(0, idx).trim()
      if (key !== 'DATABASE_URL') continue
      let val = t.slice(idx + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (val) return val
    }
  }
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim()
  throw new Error('DATABASE_URL not found in .env.local or environment.')
}

function validateStagingUrl(rawUrl) {
  let u
  try {
    u = new URL(rawUrl)
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.')
  }
  if (u.protocol !== 'postgresql:' && u.protocol !== 'postgres:') {
    throw new Error('DATABASE_URL must be a PostgreSQL URL (postgresql://...).')
  }
  const endpointId = u.hostname.split('.')[0].replace(/-pooler$/, '')
  if (endpointId !== EXPECTED_STAGING_ENDPOINT) {
    throw new Error(`ABORT: DATABASE_URL endpoint does not match expected staging endpoint (${EXPECTED_STAGING_ENDPOINT}).`)
  }
  if (u.pathname.replace(/^\/+/, '') !== 'neondb') {
    throw new Error('ABORT: Expected database name "neondb".')
  }
  if (u.searchParams.get('sslmode') !== 'require') {
    throw new Error('ABORT: Expected sslmode=require on DATABASE_URL.')
  }
  return { hostname: u.hostname, database: 'neondb', role: u.username }
}

/** Exact format matching src/lib/auth.ts: `${saltHex}:${scrypt64Hex}` */
function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

function promptText(label) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(resolve => {
    rl.question(label, answer => {
      rl.close()
      resolve(answer.trim())
    })
  })
}

function promptHidden(label) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Interactive TTY required for hidden password entry.'))
      return
    }
    process.stdout.write(label)
    const stdin = process.stdin
    const prevRaw = stdin.isRaw
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')

    let buf = ''
    const cleanup = () => {
      stdin.removeListener('data', onData)
      stdin.setRawMode(Boolean(prevRaw))
      stdin.pause()
      process.stdout.write('\n')
    }
    const onData = ch => {
      for (const c of ch) {
        if (c === '\r' || c === '\n') {
          cleanup()
          resolve(buf)
          return
        }
        if (c === '\u0003') {
          cleanup()
          reject(new Error('Cancelled by user.'))
          return
        }
        if (c === '\u007f' || c === '\b') {
          if (buf.length > 0) {
            buf = buf.slice(0, -1)
            process.stdout.write('\b \b')
          }
          continue
        }
        buf += c
        process.stdout.write('*')
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const dbUrl = loadEnvLocalDatabaseUrl()
  const target = validateStagingUrl(dbUrl)
  console.log(`[init-owner] Target verified: ${target.hostname} (db=${target.database}, role=${target.role})`)

  const db = new PrismaClient({ datasources: { db: { url: dbUrl } } })
  try {
    // Early pre-check before asking for password
    const existingOwners = await db.employee.count({ where: { role: 'OWNER' } })
    if (existingOwners > 0) {
      throw new Error(`ABORT: An OWNER account already exists (count=${existingOwners}). No changes made.`)
    }

    const name = await promptText('Founder display name: ')
    if (name.length < 2 || name.length > 120) {
      throw new Error('Display name must be 2–120 characters.')
    }

    const emailRaw = await promptText('Founder email: ')
    const email = emailRaw.toLowerCase().trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
      throw new Error('Please enter a valid email address.')
    }

    const password = await promptHidden('Founder password (min 10 chars, letter + number): ')
    if (password.length < 10 || password.length > 200) {
      throw new Error('Password must be 10–200 characters.')
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      throw new Error('Password must include at least one letter and one number.')
    }

    const confirm = await promptHidden('Confirm password: ')
    if (confirm !== password) {
      throw new Error('Passwords do not match. Aborting.')
    }

    const passwordHash = hashPassword(password)

    // Atomic transaction with double-checked OWNER guard
    const created = await db.$transaction(async tx => {
      const ownerCount = await tx.employee.count({ where: { role: 'OWNER' } })
      if (ownerCount > 0) {
        throw new Error(`ABORT: OWNER account already exists (count=${ownerCount}). Transaction rolled back.`)
      }
      const existingEmail = await tx.employee.findUnique({ where: { email } })
      if (existingEmail) {
        throw new Error('ABORT: An employee with this email already exists. Transaction rolled back.')
      }
      return tx.employee.create({
        data: {
          name,
          email,
          role: 'OWNER',
          department: 'Leadership & Administration',
          employmentStatus: 'ACTIVE',
          isActive: true,
          mustChangePassword: false,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          department: true,
          isActive: true,
          createdAt: true,
        },
      })
    })

    console.log('\n[init-owner] Initial Founder (OWNER) account created successfully:')
    console.log(JSON.stringify(created, null, 2))
    console.log('[init-owner] Password and hash were NOT printed or saved to disk.')
  } finally {
    await db.$disconnect()
  }
}

main().catch(err => {
  console.error(`[init-owner] ${err instanceof Error ? err.message : 'Failed'}`)
  process.exit(1)
})
