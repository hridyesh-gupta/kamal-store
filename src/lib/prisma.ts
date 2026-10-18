import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Prisma 7 connects through a driver adapter. Supabase is ordinary Postgres
// over TCP, so this is node-postgres rather than a vendor-specific driver.
//
// DATABASE_URL must be Supabase's TRANSACTION pooler (port 6543). The direct
// host (db.<ref>.supabase.co) is IPv6-only and Cloud Run has no IPv6 egress,
// so the pooler is not an optimisation here — it is the only reachable route.
//
// Migrations deliberately use a different URL (DIRECT_URL, the SESSION pooler
// on port 5432; see prisma.config.ts). Transaction pooling multiplexes several
// clients onto one backend, which breaks the session-scoped advisory locks and
// prepared statements that migrations depend on.
const connectionString = process.env.DATABASE_URL!;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient() {
  // Bound the pool. Cloud Run runs up to 2 instances (maxScale=2) and each one
  // holds its own pool, so this keeps total server-side connections well under
  // the pooler ceiling. Left unbounded, a traffic spike exhausts the pooler and
  // every request starts failing to connect rather than merely queueing.
  const adapter = new PrismaPg({ connectionString, max: 5 });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
