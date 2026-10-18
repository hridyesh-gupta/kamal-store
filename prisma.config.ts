// Prisma 7: connection URLs live here, not in schema.prisma.
//
// Two URLs are needed (both Supabase poolers — the direct db.<ref> host is
// IPv6-only, and neither CI runners nor Cloud Run have IPv6 egress):
//   DIRECT_URL   — SESSION pooler, port 5432. Used by the Prisma CLI for
//                  migrations. Session mode keeps one backend per client, so
//                  the advisory locks and prepared statements migrations rely
//                  on actually work.
//   DATABASE_URL — TRANSACTION pooler, port 6543. Used by PrismaClient at
//                  runtime through the pg adapter (see src/lib/prisma.ts).
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrations always use the direct connection.
    url: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"],
  },
});
