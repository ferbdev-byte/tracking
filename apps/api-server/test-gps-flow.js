require('dotenv').config();
const axios = require('axios');
const io = require('socket.io-client');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function runSimulation() {
  console.log('--- STARTING GPS A -> B SIMULATION ---');
  try {
    const user = await prisma.user.findFirst({ where: { role: 'USER' } });
    const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    if (!user || !admin) {
      console.log('FAIL: No test user/admin found');
      process.exit(1);
    }
    
    const jwt = require('jsonwebtoken');
    const userToken = jwt.sign({ userId: user.id, username: user.username, role: user.role }, process.env.JWT_SECRET || 'secret');
    const adminToken = jwt.sign({ userId: admin.id, username: admin.username, role: admin.role }, process.env.JWT_SECRET || 'secret');

    const API_URL = 'http://localhost:4000';

    const socket = io(API_URL, {
      auth: { token: adminToken }
    });

    let socketReceivedA = false;
    let socketReceivedB = false;

    socket.on('connect_error', (err) => {
      console.error('Socket Connect Error:', err.message);
    });

    socket.on('user_location_update', (data) => {
      console.log('Socket got user_location_update:', data.latitude, data.longitude);
      if (data.latitude === 10.0001 && data.longitude === 105.0001) {
        console.log('✅ Dashboard Socket Received Location A');
        socketReceivedA = true;
      }
      if (data.latitude === 10.0002 && data.longitude === 105.0002) {
        console.log('✅ Dashboard Socket Received Location B');
        socketReceivedB = true;
      }
    });

    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      setTimeout(() => reject(new Error('Socket connect timeout')), 3000);
    });
    console.log('✅ Dashboard Socket Connected as Admin');

    const locA = {
      eventId: 'evt-A-' + Date.now(),
      userId: user.id,
      latitude: 10.0001,
      longitude: 105.0001,
      accuracy: 5,
      deviceTime: new Date().toISOString()
    };
    
    await axios.post(`${API_URL}/api/v1/location/batch`, { locations: [locA] }, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    console.log('✅ Mobile Synced Location A to API');

    await new Promise(r => setTimeout(r, 1000));

    const locB = {
      eventId: 'evt-B-' + Date.now(),
      userId: user.id,
      latitude: 10.0002,
      longitude: 105.0002,
      accuracy: 5,
      deviceTime: new Date(Date.now() + 5000).toISOString()
    };

    await axios.post(`${API_URL}/api/v1/location/batch`, { locations: [locB] }, {
      headers: { Authorization: `Bearer ${userToken}` }
    });
    console.log('✅ Mobile Synced Location B to API');

    await new Promise(r => setTimeout(r, 1000));

    if (socketReceivedA && socketReceivedB) {
      console.log('✅ SIMULATION PASS: Dashboard successfully tracked movement from A to B via Socket.IO');
    } else {
      console.log('❌ SIMULATION FAIL: Missing socket updates');
    }

    socket.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('SIMULATION ERROR:', err.response?.data || err.message);
    process.exit(1);
  }
}
runSimulation();
