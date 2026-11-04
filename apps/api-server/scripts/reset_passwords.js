require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();
async function main() {
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash("123456", salt);
  await prisma.user.updateMany({
    data: { password: hashedPassword }
  });
  console.log("All passwords reset to: 123456");
}
main().catch(console.error).finally(() => prisma.$disconnect());
