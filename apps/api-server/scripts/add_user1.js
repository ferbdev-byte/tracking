require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();
async function main() {
  const salt = await bcrypt.genSalt(10);
  const p = await bcrypt.hash("123456", salt);
  const org = await prisma.organization.findFirst();
  if (!org) {
    console.error("No organization found. Please run seed script first.");
    return;
  }

  await prisma.user.upsert({
    where: { username: "user1" },
    update: { password: p, isActive: true },
    create: { 
      id: "user-1", 
      username: "user1", 
      password: p, 
      role: "USER", 
      isActive: true,
      organization: { connect: { id: org.id } }
    }
  });
  console.log("user1 added/updated");
}
main().catch(console.error).finally(() => prisma.$disconnect());
