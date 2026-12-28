import { PrismaClient } from '@prisma/client'

// Fail fast on startup if DATABASE_URL is missing or is not a PostgreSQL URL.
// Runtime traffic uses DATABASE_URL (Neon pooled connection string);
// Prisma migrations use DIRECT_URL (Neon direct unpooled connection string).
// Never log connection strings, hostnames, or credentials.
const dbUrl = process.env.DATABASE_URL?.trim() ?? ''
if (!dbUrl || !/^postgres(ql)?:\/\//.test(dbUrl)) {
  throw new Error(
    'DATABASE_URL is missing or invalid. Expected a PostgreSQL connection string (postgresql://...).'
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