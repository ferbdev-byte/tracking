import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import { io } from 'socket.io-client';
import { startApiServer, shiftPlanAt } from './helpers/apiServer';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const SOCKET_URL = 'http://127.0.0.1:4000';

async function runTest() {
  console.log("Starting GAP-002-C Verification Test...");
  // Own API on 4000 like gap002a (mock storage: this test uploads a check-in photo); before, it only passed when another API happened to run there.
  const stopServer = await startApiServer({ ...process.env, TEST_MODE_MOCK_STORAGE: 'true' });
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

  try {
    assertTestDbStillActive();
    const orgA = await prisma.organization.create({ data: { name: `Org A ${postfix}` } });
    const orgB = await prisma.organization.create({ data: { name: `Org B ${postfix}` } });

    const roleAdminA = await prisma.role.create({ data: { name: `ADMIN`, isSystem: true, organizationId: orgA.id } });
    const roleManagerA = await prisma.role.create({ data: { name: `MANAGER`, isSystem: true, organizationId: orgA.id } });
    const roleUserA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true, organizationId: orgA.id } });

    const roleAdminB = await prisma.role.create({ data: { name: `ADMIN`, isSystem: true, organizationId: orgB.id } });

    // Permissions
    const pHistory = await prisma.permission.upsert({
      where: { action: 'tracking.history' },
      update: {}, create: { action: 'tracking.history' }
    });
    const pDash = await prisma.permission.upsert({
      where: { action: 'reports.view' },
      update: {}, create: { action: 'reports.view' }
    });
    const pCheckin = await prisma.permission.upsert({
      where: { action: 'checkin.create' },
      update: {}, create: { action: 'checkin.create' }
    });

    for (const rid of [roleAdminA.id, roleManagerA.id, roleAdminB.id]) {
      await prisma.rolePermission.create({ data: { roleId: rid, permissionId: pHistory.id } });
      await prisma.rolePermission.create({ data: { roleId: rid, permissionId: pDash.id } });
    }
    
    await prisma.rolePermission.create({ data: { roleId: roleUserA.id, permissionId: pCheckin.id } });

    const dept = await prisma.department.create({ data: { name: 'Dept A', organizationId: orgA.id } });
    
    // Seed Users (0e6a4697: the role code comes from User.role, not the RBAC role name, so set both)
    const adminA = await prisma.user.create({
      data: { username: `adminA_${postfix}`, password: 'password123', roleId: roleAdminA.id, role: 'ADMIN', organizationId: orgA.id }
    });
    
    // Assign manager scope
    const managerAInScope = await prisma.user.create({
      data: { username: `mgrA_in_${postfix}`, password: 'password123', roleId: roleManagerA.id, role: 'MANAGER', organizationId: orgA.id, departmentId: dept.id }
    });
    await prisma.managerAssignment.create({ data: { userId: managerAInScope.id, departmentId: dept.id, organizationId: orgA.id } });
    
    const managerAOutScope = await prisma.user.create({
      data: { username: `mgrA_out_${postfix}`, password: 'password123', roleId: roleManagerA.id, role: 'MANAGER', organizationId: orgA.id }
    });
    const userA = await prisma.user.create({
      data: { username: `userA_${postfix}`, password: 'password123', roleId: roleUserA.id, organizationId: orgA.id, departmentId: dept.id }
    });
    const adminB = await prisma.user.create({
      data: { username: `adminB_${postfix}`, password: 'password123', roleId: roleAdminB.id, role: 'ADMIN', organizationId: orgB.id }
    });

    // Seed Checkins
    const checkinWithPhoto = await prisma.checkin.create({
      data: { userId: userA.id, organizationId: orgA.id, latitude: 10, longitude: 106, deviceTime: new Date(), imageUrl: `checkins/${orgA.id}/test_photo.jpg` }
    });
    const checkinWithoutPhoto = await prisma.checkin.create({
      data: { userId: userA.id, organizationId: orgA.id, latitude: 10, longitude: 106, deviceTime: new Date() }
    });
    const legacyCheckin = await prisma.checkin.create({
      data: { userId: userA.id, organizationId: orgA.id, latitude: 10, longitude: 106, deviceTime: new Date(), imageUrl: `/uploads/test.jpg` }
    });
    // B225: a stored key that climbs out of its folder (checkins.ts refuses '..' before signing; no test sent one)
    const dotDotCheckin = await prisma.checkin.create({
      data: { userId: userA.id, organizationId: orgA.id, latitude: 10, longitude: 106, deviceTime: new Date(), imageUrl: `checkins/${orgA.id}/../../secret.jpg` }
    });

    console.log("Users and checkins created. Testing APIs...");

    // Login function using jwt
    const jwt = require('jsonwebtoken');
    const login = async (u: any, roleStr: string) => {
      return jwt.sign({ userId: u.id, role: roleStr, organizationId: u.organizationId }, process.env.JWT_SECRET || 'fallback_secret', { expiresIn: '1h' });
    };

    const tokenAdminA = await login(adminA, 'ADMIN');
    const tokenMgrIn = await login(managerAInScope, 'MANAGER');
    const tokenMgrOut = await login(managerAOutScope, 'MANAGER');
    const tokenAdminB = await login(adminB, 'ADMIN');

    // --- 1. SIGNED URL AUTHORIZATION ---
    console.log("\n--- SIGNED URL AUTHORIZATION ---");

    // Case 1: ADMIN + same org -> ALLOW
    try {
      const r = await axios.get(`${API_URL}/files/checkins/${checkinWithPhoto.id}/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(r.status === 200 && r.data.url, "ADMIN + same org -> ALLOW");
    } catch(e: any) { assert(false, "ADMIN + same org -> ALLOW", e.response?.status); }

    // Case 2: MANAGER + same org + in scope -> ALLOW
    try {
      const r = await axios.get(`${API_URL}/files/checkins/${checkinWithPhoto.id}/url`, { headers: { Authorization: `Bearer ${tokenMgrIn}` }});
      assert(r.status === 200, "MANAGER + in scope -> ALLOW");
    } catch(e: any) { assert(false, "MANAGER + in scope -> ALLOW", e.response?.status); }

    // Case 3: MANAGER + same org + out scope -> 403
    try {
      await axios.get(`${API_URL}/files/checkins/${checkinWithPhoto.id}/url`, { headers: { Authorization: `Bearer ${tokenMgrOut}` }});
      assert(false, "MANAGER + out scope -> 403 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 403, "MANAGER + out scope -> 403"); }

    // Case 4: Cross-org -> 403
    try {
      await axios.get(`${API_URL}/files/checkins/${checkinWithPhoto.id}/url`, { headers: { Authorization: `Bearer ${tokenAdminB}` }});
      assert(false, "Cross org -> 403 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 403, "Cross org -> 403"); }

    // Case 5: Unauth -> 401
    try {
      await axios.get(`${API_URL}/files/checkins/${checkinWithPhoto.id}/url`);
      assert(false, "Unauth -> 401 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 401, "Unauth -> 401"); }

    // Case 6: Not exists -> 404
    try {
      await axios.get(`${API_URL}/files/checkins/invalid-uuid-123/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(false, "Not exists -> 404 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 404, "Not exists -> 404"); }

    // Case 7: No imageUrl -> 404
    try {
      await axios.get(`${API_URL}/files/checkins/${checkinWithoutPhoto.id}/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(false, "No image -> 404 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 404, "No image -> 404"); }

    // Case 8: Legacy /uploads -> 404 (graceful fallback, we shouldn't attempt to sign it via Supabase or if we do it fails anyway, but let's check what API returns)
    try {
      await axios.get(`${API_URL}/files/checkins/${legacyCheckin.id}/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(false, "Legacy /uploads -> 404 (allowed instead)");
    } catch(e: any) {
      // B225: any code from 400 used to pass, a 500 crash too; an /uploads path without a bucket is refused with 404 and no URL
      assert(e.response?.status === 404 && !e.response?.data?.url, "Legacy /uploads image without a bucket -> 404, no URL", e.response?.status);
    }

    // Case 9 (gap002c-verification only printed PASS): a storage key where the check-in id goes -> 404, the route never signs its parameter
    try {
      await axios.get(`${API_URL}/files/checkins/${encodeURIComponent(`checkins/${orgA.id}/test_photo.jpg`)}/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(false, "Storage key instead of check-in id -> 404 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 404, "Storage key instead of check-in id -> 404"); }

    // Case 10 (B225): a stored key with '..' -> 400 before anything is signed
    try {
      await axios.get(`${API_URL}/files/checkins/${dotDotCheckin.id}/url`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
      assert(false, "Image key with '..' -> 400 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 400 && e.response?.data?.error === 'Invalid image URL' && !e.response?.data?.url, "Image key with '..' -> 400 Invalid image URL, no URL", e.response?.status); }

    // --- 2. DASHBOARD DATA ---
    console.log("\n--- DASHBOARD DATA ---");
    const dRes = await axios.get(`${API_URL}/admin/dashboard`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
    const acts = dRes.data.recentActivities;
    const actWithPhoto = acts.find((a: any) => a.id === checkinWithPhoto.id);
    const actWithoutPhoto = acts.find((a: any) => a.id === checkinWithoutPhoto.id);
    
    assert(actWithPhoto?.hasPhoto === true, "Dashboard CHECK_IN hasPhoto: true");
    assert(actWithoutPhoto?.hasPhoto === false, "Dashboard CHECK_IN hasPhoto: false");
    assert(actWithPhoto?.imageUrl === undefined, "Dashboard CHECK_IN does not leak imageUrl");
    // As gap002c-verification checked: no CHECK_IN activity has an imageUrl key, also the one without a photo and the legacy /uploads one
    const checkinActs = acts.filter((a: any) => a.type === 'CHECK_IN');
    assert(checkinActs.length > 0 && checkinActs.every((a: any) => !('imageUrl' in a)), `Dashboard: none of the ${checkinActs.length} CHECK_IN activities has an imageUrl key`);

    // --- 3. EMPLOYEE HISTORY ---
    console.log("\n--- EMPLOYEE HISTORY ---");
    // Use the actual date from the checkins created (which are based on new Date())
    // but formatted in GMT+7 to ensure they fall within the bounds.
    // An easy way to get the GMT+7 date string of `new Date()`:
    const gmt7Date = new Date(new Date().getTime() + 7 * 3600 * 1000).toISOString().split('T')[0];
    const hRes = await axios.get(`${API_URL}/admin/employees/${userA.id}/history?date=${gmt7Date}`, { headers: { Authorization: `Bearer ${tokenAdminA}` }});
    const tl = hRes.data.checkins || [];
    console.log("Checkins found:", tl.length, "Date passed:", gmt7Date);
    const tWithPhoto = tl.find((c: any) => c.id === checkinWithPhoto.id);
    const tWithoutPhoto = tl.find((c: any) => c.id === checkinWithoutPhoto.id);
    
    assert(tWithPhoto?.imageUrl === `checkins/${orgA.id}/test_photo.jpg`, "History returns raw DB key as indicator");
    assert(tWithoutPhoto?.imageUrl === null, "History returns null for no photo");
    assert(!!tWithPhoto && !tWithPhoto.imageUrl?.includes('?token='), "History does not leak pre-signed URL"); // B225: passed when the check-in was missing

    try {
      await axios.get(`${API_URL}/admin/employees/${userA.id}/history?date=${gmt7Date}`, { headers: { Authorization: `Bearer ${tokenAdminB}` }});
      assert(false, "Cross org history -> 403 (allowed instead)");
    } catch(e: any) { assert(e.response?.status === 403, "Cross org history -> 403"); }

    // --- 4. REALTIME SOCKET ---
    console.log("\n--- REALTIME SOCKET ---");
    const socketA = io(SOCKET_URL, { auth: { token: tokenAdminA }});
    const socketB = io(SOCKET_URL, { auth: { token: tokenAdminB }});
    let receivedA = false;
    let receivedB = false;

    socketA.on('new_activity', (act: any) => {
      if (act.type === 'CHECK_IN' && act.hasPhoto === true) {
        receivedA = true;
        assert(!('imageUrl' in act), "Socket payload does not leak imageUrl"); // no key at all, as gap002c-verification checked (imageUrl: null used to pass)
      }
    });
    socketB.on('new_activity', () => { receivedB = true; });

    try {
      // Awaited here, not in nested 'connect' handlers: B's listener was added inside A's, so B connecting first hung the test
      // until test:all killed it at 600 s (its API stayed on port 4000), and a failed request crashed it without stopping the API.
      // B225: 'ready', not 'connect'. The server sends 'ready' after it has looked the user up and joined the org rooms;
      // 'connect' comes before, so a check-in sent then could reach no admin and "B did NOT receive" proved nothing.
      // Listened to before the first await, so it cannot be missed.
      const ready = (s: typeof socketA) => new Promise<boolean>((resolve) => {
        s.once('ready', () => resolve(true));
        setTimeout(() => resolve(false), 20000);
      });
      const [connectedA, connectedB] = await Promise.all([ready(socketA), ready(socketB)]);
      assert(connectedA && connectedB, `Socket Admin A and Admin B connected and in their rooms within 20 s (A: ${connectedA}, B: ${connectedB})`);
      if (connectedA && connectedB) {
        // B116 5814cc2b: check-ins only inside the shift's hours; a plan at the start time keeps "now" inside them
        const socketShiftStart = new Date();
        await prisma.attendance.create({
          data: { userId: userA.id, organizationId: orgA.id, startTime: socketShiftStart, startLatitude: 10, startLongitude: 106, startAccuracy: 5, shiftPlan: shiftPlanAt(socketShiftStart) }
        });
        const userToken = await login(userA, 'EMPLOYEE');

        const FormData = require('form-data');
        const form = new FormData();
        form.append('userId', userA.id);
        form.append('latitude', '10');
        form.append('longitude', '106');
        form.append('accuracy', '5');
        form.append('deviceTime', new Date().toISOString());
        form.append('photo', Buffer.from('dummy image data'), { filename: 'socket_photo.jpg', contentType: 'image/jpeg' });

        await axios.post(`${API_URL}/checkins`, form, {
          headers: { ...form.getHeaders(), Authorization: `Bearer ${userToken}` }
        });

        await new Promise((r) => setTimeout(r, 1000));
        assert(receivedA, "Socket Admin A received checkin with photo");
        assert(!receivedB, "Socket Admin B (cross org) did NOT receive checkin");
      }
    } finally {
      socketA.disconnect();
      socketB.disconnect();
    }

  } catch(e: any) {
    console.error("Test Exception:", e.response?.data || e.message);
    testsFailed++;
  } finally {
    stopServer();
    if (testsFailed > 0) {
      console.error(`\n❌ GAP-002-C VERIFICATION FAILED (${testsFailed} tests failed)`);
      process.exit(1);
    } else {
      console.log(`\n✅ GAP-002-C VERIFICATION PASSED ALL TESTS`);
      process.exit(0);
    }
  }
}

runTest();
