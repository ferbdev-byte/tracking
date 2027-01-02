// B275 (02/01/2027): the splash no longer waits as long as GET /auth/me takes. Run: node tests/boot-me-timeout.test.cjs
// The boot check waits BOOT_ME_TIMEOUT_MS at most; a timeout opens the app as offline does and the same check goes on in the
// background (validateToken), so a 401 that arrives late still ends the session. A 401 inside the limit works as before.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const app = fs.readFileSync(path.join(__dirname, '..', 'App.tsx'), 'utf8');
const start = app.indexOf('const initializeApp');
const end = app.indexOf('const validateToken');
assert.ok(start > 0 && end > start, 'initializeApp comes before validateToken');
const boot = app.slice(start, end);

const limit = /const BOOT_ME_TIMEOUT_MS = (\d+);/.exec(app);
assert.ok(limit, 'the limit is a named constant');
assert.ok(Number(limit[1]) >= 3000 && Number(limit[1]) <= 10000, 'long enough for a slow 3G answer, short enough to matter');

// the boot request carries the limit
const call = boot.slice(boot.indexOf('/api/v1/auth/me'));
assert.ok(/timeout: BOOT_ME_TIMEOUT_MS/.test(call.slice(0, 200)), 'GET /auth/me at boot has the timeout');

// a 401 still clears the token and shows Login; a timeout (no response) goes on in the background and never logs out by itself
const catchPart = boot.slice(boot.indexOf('} catch (e: any) {'), boot.indexOf('} finally {'));
assert.ok(catchPart.indexOf("status === 401") > 0 && catchPart.indexOf('removeAuthToken()') > 0 && catchPart.includes("setInitialRoute('Login')"), '401 path kept');
assert.ok(/else if \(e\.code === 'ECONNABORTED'\) \{\s*void validateToken\(\);/.test(catchPart), 'timeout: check again in the background');
assert.ok(!/ECONNABORTED[\s\S]*removeAuthToken/.test(catchPart), 'a timeout never removes the token');

// the background check has no timeout of its own and keeps its 401 to Login
const validate = app.slice(end, app.indexOf('useEffect(() => {', end));
assert.ok(!validate.includes('timeout:') && validate.includes('status === 401') && validate.includes("name: 'Login'"), 'validateToken unchanged');

console.log('✓ boot check: 5 s limit, 401 kept, timeout checks again in the background');
