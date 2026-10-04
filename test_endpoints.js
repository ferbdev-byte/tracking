(async () => {
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImFkbWluLTEiLCJyb2xlIjoiQURNSU4iLCJ1c2VybmFtZSI6ImFkbWluIiwiaWF0IjoxNzkwNzc1NTgwLCJleHAiOjE3OTA3NzkxODB9.mtV9F2fnNBYhsbPMI9o9j_-mHYn7Jp9JEzCbkNIPRps';

  const startEmp = performance.now();
  await fetch('http://localhost:4000/api/v1/admin/employees', { headers: { 'Authorization': 'Bearer ' + token } })
    .then(r => r.json());
  console.log('Employees API:', performance.now() - startEmp, 'ms');

  const startDash = performance.now();
  await fetch('http://localhost:4000/api/v1/admin/dashboard', { headers: { 'Authorization': 'Bearer ' + token } })
    .then(r => r.json());
  console.log('Dashboard API:', performance.now() - startDash, 'ms');

  // Parallel test
  const startAll = performance.now();
  await Promise.all([
    fetch('http://localhost:4000/api/v1/admin/employees', { headers: { 'Authorization': 'Bearer ' + token } }),
    fetch('http://localhost:4000/api/v1/admin/dashboard', { headers: { 'Authorization': 'Bearer ' + token } })
  ]);
  console.log('Parallel API:', performance.now() - startAll, 'ms');
})();
