const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { io } = require('socket.io-client');
const axios = require('axios');
const uuid = require('uuid');

async function runTest() {
  console.log('--- STARTING CHECK-IN A->B->C TEST ---');
  
  // 1. Get a test user (create if not exists)
  let user = await prisma.user.findFirst();
  if (!user) {
    user = await prisma.user.create({
      data: {
        username: 'testuser_checkin',
        password: 'password',
        fullName: 'Test User Checkin'
      }
    });
  }
  
  console.log(`Using User: ${user.fullName} (${user.id})`);

  // 2. Ensure active attendance
  let attendance = await prisma.attendance.findFirst({
    where: { userId: user.id, endTime: null }
  });
  if (!attendance) {
    attendance = await prisma.attendance.create({
      data: {
        userId: user.id,
        startTime: new Date(),
        startLatitude: 10.0,
        startLongitude: 105.0
      }
    });
    console.log(`Created Mock ACTIVE Attendance: ${attendance.id}`);
  }

  // 3. Connect to socket
  const jwt = require('jsonwebtoken');
  const token = jwt.sign({ userId: user.id, role: 'ADMIN' }, process.env.JWT_SECRET || 'fallback_secret');
  const userToken = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET || 'fallback_secret');

  const socket = io('http://localhost:4000', {
    auth: { token }
  });
  let eventsReceived = 0;
  
  socket.on('connect', () => console.log('Socket Connected!'));
  socket.on('connect_error', (err) => console.log('Socket Error:', err.message));
  
  socket.on('new_activity', (data) => {
    console.log(`[SOCKET_RAW] new_activity: ${JSON.stringify(data)}`);
    if (data.type === 'CHECK_IN' && data.userId === user.id) {
      console.log(`[SOCKET] Received CHECK_IN Activity for ${data.userName} at ${data.latitude}, ${data.longitude}`);
      eventsReceived++;
    }
  });

  await new Promise(r => setTimeout(r, 1000)); // Wait for connection

  // 4. MOCK JWT Token for API (Fastest way is direct DB insert if API requires JWT, but we want to test Socket emits too. 
  // Let's directly call the processCheckin logic or bypass auth. Since it's a test script, we can mock the payload.
  // Actually, easiest way is to mock an API request, but we need auth. Let's just create a mock JWT.
  const headers = { Authorization: `Bearer ${userToken}` };

  try {
    console.log('--- TEST A ---');
    await axios.post('http://localhost:4000/api/v1/checkins/batch', {
      checkins: [{
        eventId: uuid.v4(),
        userId: user.id,
        latitude: 10.111,
        longitude: 105.111,
        accuracy: 5,
        deviceTime: new Date().toISOString()
      }]
    }, { headers });
    console.log('Test A API Success');

    console.log('--- TEST B ---');
    await axios.post('http://localhost:4000/api/v1/checkins/batch', {
      checkins: [{
        eventId: uuid.v4(),
        userId: user.id,
        latitude: 10.222,
        longitude: 105.222,
        accuracy: 6,
        deviceTime: new Date().toISOString()
      }]
    }, { headers });
    console.log('Test B API Success');

    console.log('--- TEST C ---');
    await axios.post('http://localhost:4000/api/v1/checkins/batch', {
      checkins: [{
        eventId: uuid.v4(),
        userId: user.id,
        latitude: 10.333,
        longitude: 105.333,
        accuracy: 7,
        deviceTime: new Date().toISOString()
      }]
    }, { headers });
    console.log('Test C API Success');
  } catch (error) {
    console.error('API Error:', error.response?.data || error.message);
  }

  await new Promise(r => setTimeout(r, 1000)); // Wait for sockets

  const dbCount = await prisma.checkin.count({
    where: { userId: user.id, latitude: { in: [10.111, 10.222, 10.333] } }
  });

  console.log('--- VERIFICATION ---');
  console.log(`Expected DB Records: 3 | Actual: ${dbCount}`);
  console.log(`Expected Socket Events: 3 | Actual: ${eventsReceived}`);
  
  if (dbCount === 3 && eventsReceived === 3) {
    console.log('SUCCESS: Unlimited checkins per shift perfectly working!');
  } else {
    console.log('FAIL: Missing records or events.');
  }

  socket.disconnect();
  await prisma.$disconnect();
  process.exit(0);
}

runTest();
