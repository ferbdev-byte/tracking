const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');
const http = require('http');

const prisma = new PrismaClient();
async function run() {
  const user = await prisma.user.findUnique({ where: { username: 'empA1' } });
  if (!user) return console.log('empA1 not found');
  const checkin = await prisma.checkin.findFirst({
    where: { userId: user.id, imageUrl: { not: null } },
    orderBy: { createdAt: 'desc' }
  });
  if (!checkin) return console.log('No checkin found');
  console.log('--- DATABASE CHECKIN ---');
  console.log('ID:', checkin.id);
  console.log('imageUrl:', checkin.imageUrl);
  console.log('deviceTime:', checkin.deviceTime);
  console.log('createdAt:', checkin.createdAt);
  
  console.log('\n--- FILESYSTEM ---');
  // From storage.ts:
  // const targetPath = path.join(__dirname, '../../uploads/checkins', objectKey);
  // Wait, let's simulate exactly what storage.ts does.
  // uploadCheckinPhotoBuffer does: const targetPath = path.join(__dirname, '../../uploads/checkins', objectKey);
  const targetPath = path.join(__dirname, 'uploads/checkins', checkin.imageUrl);
  console.log('Absolute path:', targetPath);
  const exists = fs.existsSync(targetPath);
  console.log('Exists:', exists);
  if (exists) {
    const stat = fs.statSync(targetPath);
    console.log('Size:', stat.size);
    console.log('Extension:', path.extname(targetPath));
  }
  
  console.log('\n--- URL ---');
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
  const bucket = 'checkins';
  const url = `${API_URL}/api/v1/files/local/${bucket}/${checkin.imageUrl}`;
  console.log('Generated URL:', url);
  
  console.log('\n--- HTTP FETCH ---');
  return new Promise((resolve) => {
    http.get(url, (res) => {
      console.log('Status:', res.statusCode);
      console.log('Content-Type:', res.headers['content-type']);
      console.log('Content-Length:', res.headers['content-length']);
      if (res.statusCode !== 200) {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => console.log('Error Body:', data));
      }
      res.on('end', resolve);
    }).on('error', (e) => {
      console.log('Fetch error:', e.message);
      resolve();
    });
  });
}
run().finally(() => prisma.$disconnect());
