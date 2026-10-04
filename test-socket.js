const io = require('socket.io-client');
const jwt = require('jsonwebtoken');

const API_URL = 'http://localhost:4000';
const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_123';

function createToken(role) {
  return jwt.sign({ userId: 'test-id', role }, secret, { expiresIn: '1h' });
}

function testConnection(name, token) {
  return new Promise((resolve) => {
    console.log(`\nTesting: ${name}`);
    const socket = io(API_URL, {
      auth: token ? { token } : undefined,
    });

    socket.on('connect', () => {
      console.log(`[PASS] ${name} connected successfully.`);
      socket.disconnect();
      resolve(true);
    });

    socket.on('connect_error', (err) => {
      console.log(`[REJECTED] ${name}: ${err.message}`);
      socket.close();
      resolve(false);
    });
  });
}

async function runTests() {
  await testConnection('No token', null);
  await testConnection('Malformed token', 'invalid.token.here');

  const expiredToken = jwt.sign({ userId: 'test-id', role: 'ADMIN' }, secret, { expiresIn: '-1h' });
  await testConnection('Expired token', expiredToken);

  const userToken = createToken('USER');
  await testConnection('Employee JWT', userToken);

  const adminToken = createToken('ADMIN');
  await testConnection('Admin JWT', adminToken);
  
  console.log('\nDone.');
  process.exit(0);
}

runTests();
