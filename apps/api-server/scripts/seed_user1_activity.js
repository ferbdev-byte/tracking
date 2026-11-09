require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
const { PrismaClient } = require("@prisma/client");
const { randomUUID } = require("crypto");

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({ where: { username: "user1" } });
  if (!user) {
    console.log("user1 not found. Run add_user1.js first.");
    return;
  }

  const now = new Date();
  console.log(`Seeding data for user1 (ID: ${user.id}) at ${now.toISOString()}`);

  // Add a Checkin
  await prisma.checkin.create({
    data: {
      eventId: randomUUID(),
      userId: user.id,
      latitude: 10.762622,
      longitude: 106.660172,
      accuracy: 5.5,
      deviceTime: new Date(now.getTime() - 1000 * 60 * 30), // 30 minutes ago
      serverTime: new Date(now.getTime() - 1000 * 60 * 30),
      organizationId: user.organizationId // Assuming user belongs to an org
    }
  });
  console.log("Check-in seeded at District 10, HCMC.");

  // Add some locations
  const locations = [
    { lat: 10.762622, lng: 106.660172, diffMin: 25 },
    { lat: 10.763622, lng: 106.661172, diffMin: 20 },
    { lat: 10.764622, lng: 106.662172, diffMin: 15 },
    { lat: 10.765622, lng: 106.663172, diffMin: 10 },
    { lat: 10.766622, lng: 106.664172, diffMin: 5 },
    { lat: 10.767622, lng: 106.665172, diffMin: 0 } // Current
  ];

  for (const loc of locations) {
    await prisma.location.create({
      data: {
        eventId: randomUUID(),
        userId: user.id,
        latitude: loc.lat,
        longitude: loc.lng,
        accuracy: Math.random() * 10 + 5,
        speed: Math.random() * 5,
        deviceTime: new Date(now.getTime() - 1000 * 60 * loc.diffMin),
        serverTime: new Date(now.getTime() - 1000 * 60 * loc.diffMin),
        organizationId: user.organizationId
      }
    });
  }
  console.log(`${locations.length} Locations seeded.`);

  // Create an active shift
  await prisma.attendance.create({
    data: {
      userId: user.id,
      status: "WORKING",
      startTime: new Date(now.getTime() - 1000 * 60 * 30),
      lastHeartbeatAt: now,
      startLatitude: 10.762622,
      startLongitude: 106.660172,
      organizationId: user.organizationId
    }
  });
  console.log("Active attendance seeded.");

}

main().catch(console.error).finally(() => prisma.$disconnect());
