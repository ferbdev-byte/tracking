const jwt = require('jsonwebtoken');
const http = require('http');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_123';
// Generate token for adminA
const token = jwt.sign(
  { userId: 'bea9c7ff-2ee0-4e9a-9c6f-e94a888f1fdc', role: 'ADMIN' },
  JWT_SECRET,
  { expiresIn: '1h' }
);

const checkinId = 'cfa74a46-65c0-448b-9990-a432cea7c1f5';
const url = `http://localhost:4000/api/v1/files/checkins/${checkinId}/url`;

console.log('Fetching:', url);

http.get(url, {
  headers: {
    'Authorization': `Bearer ${token}`
  }
}, (res) => {
  console.log('Status:', res.statusCode);
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    console.log('Response:', data);
  });
}).on('error', (e) => {
  console.log('Error:', e.message);
});
