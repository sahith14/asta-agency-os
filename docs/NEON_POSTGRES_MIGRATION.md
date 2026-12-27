# Neon PostgreSQL Migration Runbook (Stage 3)

ASTA Agency OS currently runs on **SQLite** (`db/custom.db`), which is ephemeral on Render Free deployments. This runbook prepares a controlled, zero-data-loss migration to **Neon PostgreSQL**.

**Status:** Schema validated (`prisma/schema.postgresql.prisma`) and initial DDL generated (`prisma/migrations-pg/0001_init.sql` — 59 types/tables, 48.9 KB). **Production `DATABASE_URL` has NOT been switched.**

## 1. Create a Neon PostgreSQL Database

1. Create a free Neon project in the same region as your Render service (or closest region).
2. Create a database named `asta_agency_os`.
3. Copy **both** connection strings:
   - Pooled URL (`-pooler` hostname) → `DATABASE_URL` (runtime)
   - Direct URL → `DIRECT_URL` (migrations)
   Both should include `?sslmode=require`.

## 2. Apply Initial Schema to a STAGING Database First

Never point directly at production until verified:

```bash
export DATABASE_URL="postgresql://<user>:<pass>@<neon-staging-host>/asta_agency_os?sslmode=require"
psql "$DATABASE_URL" -f prisma/migrations-pg/0001_init.sql
```

Or using Prisma directly with the PostgreSQL schema:

```bash
DATABASE_URL="postgresql://..." npx prisma db push --schema prisma/schema.postgresql.prisma
```

## 3. Back Up & Compare Existing SQLite Databases

Run the read-only comparator:

```bash
node scripts/compare-and-export-dbs.mjs
```

Verify row counts and financial totals before importing:

```bash
node scripts/migrate-sqlite-to-postgres.mjs --source db/custom.db --dry-run
```

## 4. Import Data Into Neon Staging

1. Take a fresh timestamped backup of `db/custom.db` into `backups/`.
2. Load data from SQLite to Neon using `pgloader` (recommended) or a generated PostgreSQL Prisma client targeting `prisma/schema.postgresql.prisma`.
3. Compare source vs destination row counts for **every** table and financial aggregate:
   - `Invoice._sum.amount`
   - `Payment._sum.amount`
   - `ProductionExpense._sum.amount`
   - `Project._sum.agreedPrice` & `Project._sum.budget`
   - All foreign keys and timestamps.

## 5. Smoke-Test the App Against Neon Staging

Before switching production:
1. Run `npx next build` with `DATABASE_URL` pointing to Neon staging.
2. Verify login (`founder@astas.local`), `/app`, `/app/enquiries`, `/app/portfolio`, `/portfolio`, `/pricing`, `/app/finance`, `/app/galaxy`, and `/api/health`.
3. Upload a portfolio image and video (with R2 configured), redeploy, and verify both DB records and media persist.

## 6. Switch Production (Requires Explicit Approval)

1. Update `prisma/schema.prisma` provider to `postgresql` (only in the approved cutover commit).
2. Set `DATABASE_URL` in Render Environment Variables to the Neon **production** connection string.
3. Redeploy Render and verify `/api/health` and live records immediately.

## 7. Rollback Plan

- Keep the untouched SQLite backup in `backups/` plus a copy of `db/custom.db`.
- If a critical issue appears right after cutover, revert the Render commit and restore the previous `DATABASE_URL` (`file:/app/db/custom.db`) — **only** if no irreversible production writes happened after cutover.
- For Neon itself, use Neon Point-in-Time Restore / branching to recover instantly before cutover changes.

## Temporary Alternative: Render Persistent Disk (Not Recommended Long-Term)

A Render Persistent Disk mounted at `/app/db` preserves SQLite across deploys, **but** it requires a paid plan, restricts scaling to **one single instance**, and locks SQLite writers during overlapping deploys. Managed Neon PostgreSQL avoids all three limitations.
