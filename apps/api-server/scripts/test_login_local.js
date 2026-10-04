const fetch = require('node-fetch'); // or use built-in fetch if Node 18+
async function main() {
  try {
    const res = await fetch('http://localhost:4000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'empA1', password: '123456' })
    });
    const text = await res.text();
    console.log('STATUS:', res.status);
    console.log('RESPONSE:', text);
  } catch (e) {
    console.error('ERROR:', e.message);
  }
}
main();
