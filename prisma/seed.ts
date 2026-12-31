import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  // Clear leftover sample/econ records from previously seeded databases so
  // re-running the seed leaves a subject-agnostic app.
  await prisma.subject.deleteMany({ where: { slug: "microeconomics" } });

  // Admin user
  const adminEmail = process.env.ADMIN_EMAIL || "admin@notes.local";
  const adminPassword = process.env.ADMIN_PASSWORD || "changeme";
  const hash = await bcrypt.hash(adminPassword, 12);
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { passwordHash: hash },
    create: {
      email: adminEmail,
      passwordHash: hash,
      role: "admin",
    },
  });
  console.log(`Created Admin user: ${admin.email}`);
  console.log(`   Login: ${adminEmail}`);
  console.log("\nSeed complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
