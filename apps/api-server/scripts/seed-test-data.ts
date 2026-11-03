require('./lib/assert-local-write-target')(__filename); // refuses to run against a non-local database
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findFirst({ where: { role: 'USER' } });
  if (!user) throw new Error("No user found");

  const deviceTime = new Date(); // use current time for today
  console.log(`Inserting test data for User: ${user.username} (ID: ${user.id})`);
  console.log(`Date: ${deviceTime.toISOString()}`);

  // 1. GPS Location event: lat/lng A, accuracy, deviceTime
  const gpsEventId = randomUUID();
  await prisma.location.create({
    data: {
      eventId: gpsEventId,
      userId: user.id,
      latitude: 10.12345678,
      longitude: 106.12345678,
      accuracy: 12.5,
      deviceTime: deviceTime,
      serverTime: new Date()
    }
  });
  console.log(`Location inserted. Lat: 10.12345678, Lng: 106.12345678, Acc: 12.5`);

  // 2. Check-in event: lat/lng B, deviceTime khác
  const checkinTime = new Date(deviceTime.getTime() + 5000); // 5 seconds later
  const checkinEventId = randomUUID();
  await prisma.checkin.create({
    data: {
      eventId: checkinEventId,
      userId: user.id,
      latitude: 10.87654321,
      longitude: 106.87654321,
      accuracy: 5.0,
      deviceTime: checkinTime,
      serverTime: new Date()
    }
  });
  console.log(`Check-in inserted. Lat: 10.87654321, Lng: 106.87654321, Acc: 5.0`);

  console.log(`Test data inserted for user: ${user.id}`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
