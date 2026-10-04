const http = require('http');
(async () => {
  // Login to get token
  const loginRes = await fetch('http://localhost:4000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'password123' })
  });
  const loginData = await loginRes.json();
  const token = loginData.token;

  if (!token) {
    console.log('Login failed');
    return;
  }

  // Measure endpoints
  const startEmployees = performance.now();
  fetch('http://localhost:4000/api/v1/admin/employees', {
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(() => console.log('Employees API took: ' + (performance.now() - startEmployees) + 'ms'));

  const startDash = performance.now();
  fetch('http://localhost:4000/api/v1/admin/dashboard', {
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(() => console.log('Dashboard API took: ' + (performance.now() - startDash) + 'ms'));
})();
