import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { startApiServer, shiftPlanAt } from './helpers/apiServer';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runTest() {
  console.log("Starting runTest GAP-002-A...");
  
  // Set TEST_MODE_MOCK_STORAGE so utils/storage.ts mocks upload/signed url
  const stopServer = await startApiServer({ ...process.env, TEST_MODE_MOCK_STORAGE: 'true' }); // wait for /health
  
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

  let orgA: any, orgB: any, userA: any, userB: any;
  let testJpgPath = path.join(__dirname, 'test_image.jpg');
  let testTxtPath = path.join(__dirname, 'test_doc.txt');

  try {
    fs.writeFileSync(testJpgPath, Buffer.alloc(1024, 'a')); // 1KB mock image
    fs.writeFileSync(testTxtPath, Buffer.alloc(1024, 'a')); // 1KB mock text

    assertTestDbStillActive();
    orgA = await prisma.organization.create({ data: { name: `Org A GAP002 ${postfix}` } });
    orgB = await prisma.organization.create({ data: { name: `Org B GAP002 ${postfix}` } });

    const roleA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgA.id } });
    const roleB = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgB.id } });

    userA = await prisma.user.create({
      data: {
        username: `usera_gap002_${postfix}`,
        password: 'password123',
        fullName: 'User A',
        organizationId: orgA.id,
        roleId: roleA.id,
      }
    });

    userB = await prisma.user.create({
      data: {
        username: `userb_gap002_${postfix}`,
        password: 'password123',
        fullName: 'User B',
        organizationId: orgB.id,
        roleId: roleB.id,
      }
    });

    // Create an active attendance for user A so they can check in
    // B116 5814cc2b: check-ins only inside the shift's hours; a plan at the start time keeps "now" inside them
    const shiftStart = new Date(Date.now() - 3600000); // 1 hour ago
    const attendanceA = await prisma.attendance.create({
      data: {
        userId: userA.id,
        organizationId: orgA.id,
        startTime: shiftStart,
        startLatitude: 0,
        startLongitude: 0,
        shiftPlan: shiftPlanAt(shiftStart)
      }
    });

    // Create an active attendance for user B
    const attendanceB = await prisma.attendance.create({
      data: {
        userId: userB.id,
        organizationId: orgB.id,
        startTime: shiftStart,
        startLatitude: 0,
        startLongitude: 0,
        shiftPlan: shiftPlanAt(shiftStart)
      }
    });

    // Create permissions for test users
    const p1 = await prisma.permission.upsert({ where: { action: 'checkin.create' }, update: {}, create: { action: 'checkin.create' } });
    const p2 = await prisma.permission.upsert({ where: { action: 'tracking.history' }, update: {}, create: { action: 'tracking.history' } });
    
    await prisma.rolePermission.create({ data: { roleId: roleA.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleA.id, permissionId: p2.id } });
    await prisma.rolePermission.create({ data: { roleId: roleB.id, permissionId: p1.id } });
    await prisma.rolePermission.create({ data: { roleId: roleB.id, permissionId: p2.id } });

    const tokenA = jwt.sign({ userId: userA.id }, JWT_SECRET);
    const tokenB = jwt.sign({ userId: userB.id }, JWT_SECRET);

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

    const callApiGet = async (path: string, token: string | null) => {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await axios.get(`${API_URL}${path}`, { headers });
        return { status: res.status, data: res.data };
      } catch (err: any) {
        return { status: err.response?.status, data: err.response?.data };
      }
    }

    console.log("--- 1. UPLOAD TESTS ---");

    // Valid authenticated self upload
    let r = await callApiForm('/checkins', tokenA, testJpgPath, 'image/jpeg', 'test.jpg', {
      userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r.status === 201, "authenticated self upload -> ALLOW 201", r.data);
    const checkinIdA = r.data?.checkin?.id;
    const imageUrl = r.data?.checkin?.imageUrl;
    assert(imageUrl && imageUrl.startsWith(`${orgA.id}/checkins/${userA.id}/`), "objectKey contains organizationId and userId");
    assert(imageUrl && imageUrl.endsWith('.jpg'), "objectKey ends with .jpg");

    // Unauthenticated
    r = await callApiForm('/checkins', null, testJpgPath, 'image/jpeg', 'test.jpg', {
      userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r.status === 401, "unauthenticated -> DENY 401");

    // Invalid MIME
    r = await callApiForm('/checkins', tokenA, testTxtPath, 'text/plain', 'test.txt', {
      userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r.status === 400 && r.data.error.includes('Invalid file type'), "invalid MIME -> DENY 400");

    // Arbitrary non-image extension pretending to be jpeg
    r = await callApiForm('/checkins', tokenA, testTxtPath, 'image/jpeg', 'test.txt', {
      userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r.status === 400 && r.data.error.includes('Invalid file type'), "arbitrary non-image extension -> DENY 400");


    console.log("\n--- 2. ORGANIZATION ISOLATION TESTS ---");
    
    // User Org A tries to upload using User Org B's ID
    // Even if client sends userId=userB, auth context should block because it uses req.authUser to check permission
    r = await callApiForm('/checkins', tokenA, testJpgPath, 'image/jpeg', 'test.jpg', {
      userId: userB.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    assert(r.status === 403, "User Org A cannot upload object for User Org B -> DENY 403", r.data);


    console.log("\n--- 3. SIGNED URL TESTS ---");
    
    // Authorized GET
    r = await callApiGet(`/files/checkins/${checkinIdA}/url`, tokenA);
    // b4c47f4d: the mock storage (TEST_MODE_MOCK_STORAGE) signs as /api/v1/files/local/<bucket>/<key>; "mock-signed-url" never existed
    assert(r.status === 200 && r.data.url?.includes(`/api/v1/files/local/checkins/${imageUrl}`), "authorized check-in -> signed URL ALLOW 200", r.data);

    // Unauthenticated
    r = await callApiGet(`/files/checkins/${checkinIdA}/url`, null);
    assert(r.status === 401, "unauthenticated get URL -> DENY 401");

    // Cross-org (User B trying to access User A's checkin)
    r = await callApiGet(`/files/checkins/${checkinIdA}/url`, tokenB);
    assert(r.status === 403, "cross-org check-in access -> DENY 403");

    console.log("\n--- 4. FILE SIZE LIMIT TESTS ---");
    let testLargePath = path.join(__dirname, 'test_large.jpg');
    fs.writeFileSync(testLargePath, Buffer.alloc(6 * 1024 * 1024, 'a')); // 6MB
    const checkinsBefore = await prisma.checkin.count({ where: { userId: userA.id } });
    r = await callApiForm('/checkins', tokenA, testLargePath, 'image/jpeg', 'test.jpg', {
      userId: userA.id, latitude: '10.0', longitude: '10.0', accuracy: '10', deviceTime: new Date().toISOString()
    });
    // B225: 500 was accepted too, and it was what came back (multer's error as an HTML page), which the phone retries without end
    assert(r.status === 400 && r.data?.error === 'File size exceeds 5MB limit.', `oversized image > 5MB -> DENY 400 with the size message (Status: ${r.status})`, typeof r.data === 'string' ? r.data.slice(0, 160) : r.data);
    assert(await prisma.checkin.count({ where: { userId: userA.id } }) === checkinsBefore, "oversized image -> no check-in saved");
    if (fs.existsSync(testLargePath)) fs.unlinkSync(testLargePath);

    console.log("\n--- 5. ARBITRARY STORAGE PATH & LEGACY IMAGE TESTS ---");
    const oldCheckin = await prisma.checkin.create({
      data: {
         userId: userA.id,
         organizationId: orgA.id,
         latitude: 0,
         longitude: 0,
         deviceTime: new Date(),
         imageUrl: '/uploads/legacy_image.jpg' // legacy image path
      }
    });

    r = await callApiGet(`/files/checkins/${oldCheckin.id}/url`, tokenA);
    // b4c47f4d/f660f072 + gap002c Case 8: an /uploads/<file> path without a bucket is refused with 404 and no URL, so the local FS is never exposed
    assert(r.status === 404, "legacy image -> API refuses /uploads/... (404) and does NOT expose local filesystem statically", r.data);
    assert(!r.data?.url, "legacy image path is not turned into any URL (protects local FS)");

    // Test passing directory traversal in checkinId
    r = await callApiGet(`/files/checkins/..%2F..%2Fetc%2Fpasswd/url`, tokenA);
    // only a check-in id is looked up: no such check-in -> 404 (as gap002c Case 6), never a URL
    assert(r.status === 404 && r.data?.error === 'Check-in not found' && !r.data?.url, "arbitrary path traversal in checkinId -> 404 Check-in not found, no URL", r.data);

  } catch(error: any) {
    console.error("Test failed", error.message);
    testsFailed++;
  } finally {
    if (fs.existsSync(testJpgPath)) fs.unlinkSync(testJpgPath);
    if (fs.existsSync(testTxtPath)) fs.unlinkSync(testTxtPath);

    if (orgA) await prisma.organization.deleteMany({ where: { id: orgA.id } }).catch(()=>{});
    if (orgB) await prisma.organization.deleteMany({ where: { id: orgB.id } }).catch(()=>{});
    await prisma.$disconnect();
    stopServer();
    if (testsFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTest().catch(console.error);
