const http = require('http');

const options = {
  hostname: 'localhost',
  port: 4000,
  path: '/api/v1/auth/login',
  method: 'POST',
  headers: {
    'Origin': 'http://localhost:3000',
    'Content-Type': 'application/json'
  }
};

const postData = JSON.stringify({
  email: 'invalid@example.com',
  password: 'wrong'
});

async function makeRequest(i) {
  return new Promise((resolve) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, data });
      });
    });

    req.on('error', (e) => {
      console.error(`Problem with request: ${e.message}`);
      resolve({ status: 500 });
    });

    req.write(postData);
    req.end();
  });
}

async function runRateLimitTest() {
  console.log('Testing login rate limit...');
  let rateLimited = false;
  
  // We set the limit to 10. Let's do 12 requests.
  for (let i = 1; i <= 12; i++) {
    const result = await makeRequest(i);
    console.log(`Request ${i}: STATUS ${result.status} - ${result.data}`);
    if (result.status === 429) {
      rateLimited = true;
    }
  }

  if (rateLimited) {
    console.log('[PASS] Login rate limit triggered 429 successfully.');
  } else {
    console.log('[FAIL] Login rate limit was NOT triggered.');
  }
}

runRateLimitTest();
