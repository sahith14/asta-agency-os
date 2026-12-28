import { PrismaClient } from '@prisma/client'

// Fail fast on startup if DATABASE_URL is missing or mismatched with the
// currently generated Prisma client provider (currently SQLite).
// For Neon PostgreSQL cutover, follow docs/NEON_POSTGRES_MIGRATION.md to
// regenerate Prisma against prisma/schema.postgresql.prisma before switching.
const dbUrl = process.env.DATABASE_URL?.trim() ?? ''
if (!dbUrl || !/^(file:|postgres(ql)?:\/\/)/.test(dbUrl)) {
  throw new Error(
    'DATABASE_URL is missing or invalid. Expected a Prisma "file:" (SQLite) or "postgresql://" (Neon) connection string.'
  )
}
if (/^postgres(ql)?:\/\//.test(dbUrl)) {
  // Guard against accidentally pointing an SQLite-generated Prisma client at PostgreSQL.
  // After cutover (provider = "postgresql" in prisma/schema.prisma), remove this check.
  console.warn(
    '[db] DATABASE_URL uses PostgreSQL — ensure Prisma client was generated with prisma/schema.postgresql.prisma (see docs/NEON_POSTGRES_MIGRATION.md).'
  )
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient(
    // Verbose query logging is a development aid only — in production it
    // bloats stdout logs, leaks query data into logs and adds memory churn.
    process.env.NODE_ENV === 'production' ? { log: [] } : { log: ['query'] }
  )

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db