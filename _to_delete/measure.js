const http = require('http');

async function measure() {
  // Login
  const loginRes = await fetch('http://localhost:4000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'adminA', password: 'x' })
  });
  
  if (!loginRes.ok) {
    console.error("Login failed:", await loginRes.text());
    return;
  }
  
  const loginData = await loginRes.json();
  const token = loginData.token;
  
  const opts = {
    headers: { 'Authorization': `Bearer ${token}` }
  };
  
  // Measure getEmployees
  const t0 = performance.now();
  const empRes = await fetch('http://localhost:4000/api/v1/admin/employees', opts);
  await empRes.json();
  const t1 = performance.now();
  
  // Measure getDashboard
  const t2 = performance.now();
  const dashRes = await fetch('http://localhost:4000/api/v1/admin/dashboard', opts);
  await dashRes.json();
  const t3 = performance.now();
  
  console.log(`AFTER - getEmployees: ${(t1 - t0).toFixed(2)} ms`);
  console.log(`AFTER - getDashboard: ${(t3 - t2).toFixed(2)} ms`);
}

measure().catch(console.error);
