const http = require('http');

function testEndpoint(path, name) {
  return new Promise((resolve) => {
    http.get('http://localhost:4000' + path, (res) => {
      console.log(`[${name}] Status:`, res.statusCode);
      resolve(res.statusCode);
    }).on('error', (e) => {
      console.error(`[${name}] Error:`, e.message);
      resolve(500);
    });
  });
}

async function run() {
  await testEndpoint('/api/v1/files/local/checkins/nonexistent.jpg', 'Missing File');
  await testEndpoint('/api/v1/files/local/checkins/../../../../etc/passwd', 'Path Traversal 1');
  await testEndpoint('/api/v1/files/local/checkins/..%2F..%2F..%2Fetc%2Fpasswd', 'Path Traversal 2');
}
run();
