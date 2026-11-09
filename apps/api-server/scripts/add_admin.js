require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();
async function main() {
  const salt = await bcrypt.genSalt(10);
  const p = await bcrypt.hash("123456", salt);
  const org = await prisma.organization.findFirst();
  if (!org) {
    console.error("No organization found.");
    return;
  }

  await prisma.user.upsert({
    where: { username: "admin" },
    update: { password: p, isActive: true, role: "ADMIN" },
    create: { 
      id: "admin-1", 
      username: "admin", 
      password: p, 
      role: "ADMIN", 
      isActive: true,
      fullName: "System Admin",
      organization: { connect: { id: org.id } }
    }
  });
  console.log("Created admin user. Username: admin, Password: 123456");
}
main().catch(console.error).finally(() => prisma.$disconnect());
