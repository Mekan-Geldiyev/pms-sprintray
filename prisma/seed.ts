// `npm run db:setup` / `prisma db seed`: load the synthetic demo practice.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { seedDemo } from "../src/lib/demo-seed";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

// --if-empty: only seed a fresh database (used on deploy, so redeploys keep data).
async function main() {
  if (process.argv.includes("--if-empty") && (await db.patient.count()) > 0) {
    console.log("Database already has data; skipping seed.");
    return;
  }
  const r = await seedDemo(db);
  console.log(`Seeded ${r.patients} synthetic patients and ${r.appointments} appointments.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
