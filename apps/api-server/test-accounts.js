const jwt = require("jsonwebtoken");
const API_URL = "http://localhost:4000";
const JWT_SECRET = "super_secret_jwt_key_123";
const adminToken = jwt.sign({ userId: "admin-id", role: "ADMIN" }, JWT_SECRET, { expiresIn: "1h" });
const userToken = jwt.sign({ userId: "user-id-1", role: "USER" }, JWT_SECRET, { expiresIn: "1h" });
async function testApi(url, method, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data;
  try { data = await res.json(); } catch(e){}
  return { status: res.status, ok: res.ok, data };
}
async function runTests() {
  const results = [];
  const log = (name, passed, info) => { results.push({ name, passed, info }); console.log(`[${passed ? "PASS" : "FAIL"}] ${name}`, info || ""); };
  
  let r1 = await testApi("/api/v1/admin/accounts", "POST", adminToken, { username: "test_new_user", password: "password123" });
  log("1. ADMIN -> Create Account", r1.ok || r1.status === 409, r1.status);
  
  let newUserId = r1.data?.id;
  if (!newUserId && r1.status === 409) {
     const list = await testApi("/api/v1/admin/accounts", "GET", adminToken);
     const u = list.data.find(x => x.username === "test_new_user");
     newUserId = u.id;
  }
  
  let r2 = await testApi("/api/v1/admin/accounts", "GET", userToken);
  log("2. USER -> Access Accounts API = 403", r2.status === 403);
  
  let r3 = await testApi("/api/v1/auth/login", "POST", null, { username: "test_new_user", password: "password123" });
  log("3. New User -> Login Success", r3.ok, r3.status);
  
  let r4 = await testApi(`/api/v1/admin/accounts/${newUserId}/status`, "PUT", adminToken, { isActive: false });
  log("4. ADMIN -> Disable Account", r4.ok, r4.status);
  
  let r5 = await testApi("/api/v1/auth/login", "POST", null, { username: "test_new_user", password: "password123" });
  log("5. Disabled User -> Login Failed 403", r5.status === 403, r5.status);
  
  let r6 = await testApi("/api/v1/admin/accounts", "POST", adminToken, { username: "test_admin", password: "123", role: "ADMIN" });
  log("6. Create Account -> Role is always USER", r6.data?.role === "USER" || r6.status === 409, r6.data?.role || r6.status);
  
  console.log("\n--- Test Run Complete ---");
}
runTests();

