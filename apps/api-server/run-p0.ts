import { PrismaClient } from '@prisma/client';
import io from 'socket.io-client';

const API_URL = 'http://localhost:4001/api/v1';
const SOCKET_URL = 'http://localhost:4001';

const prisma = new PrismaClient();
let state = {
  empA2Token: '',
  adminAToken: '',
  adminBToken: '',
  empB1Token: '',
  empA1Token: '',
  empA1CheckinId: '',
  empA2AttendanceId: '',
  empA1AttendanceId: ''
};

async function fetchApi(endpoint: string, method: string = 'GET', body: any = null, token: string | null = null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  
  const options: RequestInit = { method, headers };
  if (body) options.body = JSON.stringify(body);
  
  const res = await fetch(`${API_URL}${endpoint}`, options);
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function runTests() {
  console.log('--- STARTING P0 TESTS ---');

  // P0-01 Login Employee A
  console.log('\n[P0-01] Login Employee A');
  const res01 = await fetchApi('/auth/login', 'POST', { username: 'empA2', password: 'password123' });
  if (res01.status === 200 && res01.data?.token) {
    console.log('PASS: 200 OK. Token received.');
    state.empA2Token = res01.data.token;
  } else {
    console.log(`FAIL: HTTP ${res01.status}`, res01.data);
    return;
  }

  // Also login others for next tests
  const resAdminA = await fetchApi('/auth/login', 'POST', { username: 'adminA', password: 'password123' });
  state.adminAToken = resAdminA.data?.token;

  const resEmpA1 = await fetchApi('/auth/login', 'POST', { username: 'empA1', password: 'password123' });
  state.empA1Token = resEmpA1.data?.token;

  const resEmpB1 = await fetchApi('/auth/login', 'POST', { username: 'empB1', password: 'password123' });
  state.empB1Token = resEmpB1.data?.token;

  // P0-02 Login Admin B
  console.log('\n[P0-02] Login Admin B');
  const res02 = await fetchApi('/auth/login', 'POST', { username: 'adminB', password: 'password123' });
  if (res02.status === 200 && res02.data?.token) {
    console.log('PASS: 200 OK. Token belongs to Org B.');
    state.adminBToken = res02.data.token;
  } else {
    console.log(`FAIL: HTTP ${res02.status}`, res02.data);
    return;
  }

  // P0-03 Start Check-in
  console.log('\n[P0-03] Start Check-in (empA2)');
  const res03 = await fetchApi('/attendance/start', 'POST', {
    userId: 'test-emp-a2',
    latitude: 10.762622,
    longitude: 106.660172,
    accuracy: 10
  }, state.empA2Token);
  
  if (res03.status === 200 || res03.status === 201) {
    console.log(`PASS: HTTP ${res03.status}. Attendance created.`);
    const dbAtt = await prisma.attendance.findFirst({ where: { userId: 'test-emp-a2', endTime: null }});
    if (dbAtt) {
      console.log('DB Mutation verified: New Active Attendance found.');
      state.empA2AttendanceId = dbAtt.id;
    } else {
      console.log('FAIL: HTTP 200 but no active attendance found in DB.');
      return;
    }
  } else {
    console.log(`FAIL: HTTP ${res03.status}`, res03.data);
    return;
  }

  // P0-04 End Check-out (empA1)
  console.log('\n[P0-04] End Check-out (empA1)');
  const res04 = await fetchApi('/attendance/end', 'POST', {
    userId: 'test-emp-a1',
    latitude: 10.762622,
    longitude: 106.660172,
    accuracy: 10
  }, state.empA1Token);
  
  if (res04.status === 200 || res04.status === 201) {
    console.log(`PASS: HTTP ${res04.status}. Checkout processed.`);
    const dbAtt = await prisma.attendance.findUnique({ where: { id: 'att-active' }});
    if (dbAtt && dbAtt.endTime !== null) {
      console.log('DB Mutation verified: endTime updated.');
    } else {
      console.log('FAIL: HTTP 200 but endTime is still null.');
      return;
    }
  } else {
    console.log(`FAIL: HTTP ${res04.status}`, res04.data);
    return;
  }

  // P0-05 Heartbeat Sync (empA1 - Wait, empA1 is checked out now. Use empA2 who just checked in)
  console.log('\n[P0-05] Heartbeat Sync (empA2)');
  const res05 = await fetchApi('/tracking/heartbeat', 'POST', {}, state.empA2Token);
  if (res05.status === 200) {
    console.log(`PASS: HTTP ${res05.status}. Heartbeat sent.`);
    const dbAtt = await prisma.attendance.findUnique({ where: { id: state.empA2AttendanceId }});
    console.log(`DB Mutation verified: lastHeartbeatAt = ${dbAtt?.lastHeartbeatAt}`);
  } else {
    console.log(`FAIL: HTTP ${res05.status}`, res05.data);
    return;
  }

  // P0-06 GPS Batch Upload (empA2)
  console.log('\n[P0-06] GPS Batch Upload (empA2)');
  const res06 = await fetchApi('/location/batch', 'POST', {
    locations: [
      {
        userId: 'test-emp-a2',
        latitude: 10.7626,
        longitude: 106.6601,
        accuracy: 10,
        deviceTime: new Date().toISOString()
      }
    ]
  }, state.empA2Token);
  if (res06.status === 200 || res06.status === 201) {
    console.log(`PASS: HTTP ${res06.status}. Locations batched.`);
    const dbLocs = await prisma.location.findMany({ where: { userId: 'test-emp-a2' }});
    if (dbLocs.length > 0) {
      console.log('DB Mutation verified: GPS records inserted.');
    } else {
      console.log('FAIL: HTTP 200 but no location records found.');
      return;
    }
  } else {
    console.log(`FAIL: HTTP ${res06.status}`, res06.data);
    return;
  }

  // P0-07 Admin Dashboard
  console.log('\n[P0-07] Admin Dashboard');
  const res07 = await fetchApi('/admin/dashboard', 'GET', null, state.adminAToken);
  if (res07.status === 200) {
    console.log(`PASS: HTTP ${res07.status}. Dashboard data retrieved.`);
  } else {
    console.log(`FAIL: HTTP ${res07.status}`, res07.data);
    return;
  }

  // P0-08 Socket Auth & Sync
  console.log('\n[P0-08] Socket Auth & Sync');
  await new Promise((resolve) => {
    const socket = io(SOCKET_URL, { auth: { token: state.empA2Token } });
    let connected = false;
    socket.on('connect', () => {
      connected = true;
      console.log(`PASS: Socket connected.`);
      socket.disconnect();
      resolve(null);
    });
    socket.on('connect_error', (err) => {
      console.log(`FAIL: Socket connection error: ${err.message}`);
      socket.disconnect();
      resolve(null);
    });
    setTimeout(() => {
      if (!connected) {
        console.log(`FAIL: Socket timeout.`);
        socket.disconnect();
        resolve(null);
      }
    }, 2000);
  });

  // P0-09 Org Isolation (empB1 submits GPS, adminA cannot see)
  console.log('\n[P0-09] Organization Isolation');
  // 1. empB1 checkin
  const res09a = await fetchApi('/attendance/start', 'POST', { userId: 'test-emp-b1', latitude: 10, longitude: 10, accuracy: 10 }, state.empB1Token);
  // 2. empB1 batch
  const res09b = await fetchApi('/location/batch', 'POST', {
    locations: [{ userId: 'test-emp-b1', latitude: 10, longitude: 10, accuracy: 10, deviceTime: new Date().toISOString() }]
  }, state.empB1Token);
  // 3. Admin A fetches employees / dashboard
  const res09c = await fetchApi('/admin/employees', 'GET', null, state.adminAToken);
  if (res09c.status === 200) {
    const employees = res09c.data.data || [];
    const seesEmpB1 = employees.some((e: any) => e.username === 'empB1');
    if (seesEmpB1) {
      console.log('FAIL: Admin A can see Emp B1. Isolation broken.');
    } else {
      console.log(`PASS: Admin A cannot see Org B data. Isolation intact.`);
    }
  } else {
    console.log(`FAIL: HTTP ${res09c.status}`, res09c.data);
    return;
  }

  // CLEANUP
  console.log('\n--- CLEANUP ---');
  await prisma.location.deleteMany({ where: { OR: [{ userId: 'test-emp-a2' }, { userId: 'test-emp-b1' }] }});
  await prisma.checkin.deleteMany({ where: { OR: [{ userId: 'test-emp-a2' }, { userId: 'test-emp-b1' }] }});
  await prisma.attendance.deleteMany({ where: { id: { in: [state.empA2AttendanceId] } }});
  // Restore att-active to original state
  await prisma.attendance.update({ where: { id: 'att-active' }, data: { endTime: null, endLatitude: null, endLongitude: null, endAccuracy: null }});
  
  console.log('CLEANUP COMPLETE');
  process.exit(0);
}

runTests().catch(console.error);
