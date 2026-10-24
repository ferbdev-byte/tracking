import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runTest() {
  console.log("Starting runTest GAP-002-B Idempotency & Security...");
  
  const serverProcess = spawn('npx', ['ts-node', 'src/index.ts'], { 
    cwd: process.cwd(), 
    shell: true,
    env: { ...process.env, TEST_MODE_MOCK_STORAGE: 'true' }
  });
  
  serverProcess.stdout.on('data', d => console.log(d.toString()));
  serverProcess.stderr.on('data', d => console.error(d.toString()));
  
  await new Promise(r => setTimeout(r, 4000));
  
  const postfix = Date.now().toString();
  let testsFailed = 0;
  
  const assert = (cond: boolean, msg: string, data?: any) => {
    if (cond) { console.log(`✅ PASS: ${msg}`); }
    else { 
      console.error(`❌ FAIL: ${msg}`); 
      if (data) console.error(`   Data:`, data);
      testsFailed++; 
    }
  }

  let orgA: any, userA: any;
  let testJpgPath = path.join(__dirname, 'test_image_idemp.jpg');

  try {
    fs.writeFileSync(testJpgPath, Buffer.alloc(1024, 'a'));

    assertTestDbStillActive();
    orgA = await prisma.organization.create({ data: { name: `Org A GAP002B ${postfix}` } });
    const roleA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgA.id } });

    userA = await prisma.user.create({
      data: {
        username: `usera_gap002b_${postfix}`,
        password: 'password123',
        fullName: 'User A',
        organizationId: orgA.id,
        roleId: roleA.id,
      }
    });

    const attendanceA = await prisma.attendance.create({
      data: {
        userId: userA.id,
        organizationId: orgA.id,
        startTime: new Date(Date.now() - 3600000),
        startLatitude: 0,
        startLongitude: 0
      }
    });

    const p1 = await prisma.permission.upsert({ where: { action: 'checkin.create' }, update: {}, create: { action: 'checkin.create' } });
    await prisma.rolePermission.create({ data: { roleId: roleA.id, permissionId: p1.id } });

    const tokenA = jwt.sign({ userId: userA.id }, JWT_SECRET);

    const callApiForm = async (path: string, token: string | null, filePath: string | null, mimeType: string, filename: string, fields: Record<string, string>) => {
      const FormData = require('form-data');
      const form = new FormData();
      if (filePath) {
        form.append('photo', fs.createReadStream(filePath), { contentType: mimeType, filename });
      }
      for (const [k, v] of Object.entries(fields)) {
        form.append(k, v);
      }
      
      const headers = { ...form.getHeaders() };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      
      try {
        const res = await axios.post(`${API_URL}${path}`, form, { headers, maxBodyLength: Infinity });
        return { status: res.status, data: res.data };
      } catch (err: any) {
        return { status: err.response?.status, data: err.response?.data };
      }
    };

    console.log("--- 1. IDEMPOTENCY TEST ---");
    const eventId = `evt_idemp_${postfix}`;

    // First upload
    let r1 = await callApiForm('/checkins', tokenA, testJpgPath, 'image/jpeg', 'test.jpg', {
      eventId, userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r1.status === 201, "First upload creates new check-in (201)", r1.data);
    
    // Second upload (duplicate eventId) - simulates app restarting and retrying because local queue didn't get marked synced in time
    let r2 = await callApiForm('/checkins', tokenA, testJpgPath, 'image/jpeg', 'test.jpg', {
      eventId, userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r2.status === 200, "Second upload with same eventId returns 200 OK (Idempotent)", r2.data);
    assert(r2.data?.checkin?.id === r1.data?.checkin?.id, "Second upload returns the exact same check-in record", r2.data);

    // Verify only 1 checkin exists in DB
    const checkinCount = await prisma.checkin.count({ where: { eventId } });
    assert(checkinCount === 1, "No duplicate check-in was created in DB");

  } catch(error: any) {
    console.error("Test failed", error.message);
    testsFailed++;
  } finally {
    if (fs.existsSync(testJpgPath)) fs.unlinkSync(testJpgPath);

    if (orgA) await prisma.organization.deleteMany({ where: { id: orgA.id } }).catch(()=>{});
    await prisma.$disconnect();
    serverProcess.kill();
    if (testsFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTest().catch(console.error);
