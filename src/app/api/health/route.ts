import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

/**
 * Lightweight public health endpoint used by the background scheduler's HTTP
 * check (and any external uptime monitor). Deliberately exposes no internals:
 * just status + timestamp + database connectivity.
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`
    return NextResponse.json({ status: 'ok', database: 'up', time: new Date().toISOString() })
  } catch {
    return NextResponse.json({ status: 'error', database: 'down', time: new Date().toISOString() }, { status: 500 })
  }
}
