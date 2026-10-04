const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch') || globalThis.fetch;
require('dotenv').config({ path: './apps/api-server/.env' });

const prisma = new PrismaClient();

(async () => {
  const user = await prisma.user.findFirst({
    where: { username: 'empA1' },
    select: { id: true, role: true, username: true, organizationId: true, departmentId: true, teamId: true }
  });
  
  const token = jwt.sign(
    { userId: user.id, role: user.role, username: user.username },
    process.env.JWT_SECRET || 'supersecret_tracking_2026',
    { expiresIn: '1h' }
  );
  
  // 1. Manually check out all active attendances for empA1
  console.log('Manually checking out all active attendances...');
  await prisma.attendance.updateMany({
    where: { userId: user.id, endTime: null },
    data: { endTime: new Date() }
  });
  
  // 2. Send heartbeat without active attendance (expect error 400)
  console.log('Sending heartbeat without active attendance...');
  let hbRes = await fetch('http://localhost:4000/api/v1/tracking/heartbeat', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` }
  });
  console.log('Heartbeat response without attendance:', hbRes.status, await hbRes.json());
  
})().finally(() => prisma.$disconnect());
