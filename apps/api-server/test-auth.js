const jwt = require("jsonwebtoken");
const { io } = require("socket.io-client");
const API_URL = "http://localhost:4000";
const JWT_SECRET = "super_secret_jwt_key_123";
const adminToken = jwt.sign({ userId: "admin-id", role: "ADMIN" }, JWT_SECRET, { expiresIn: "1h" });
const userToken = jwt.sign({ userId: "user-id-1", role: "USER" }, JWT_SECRET, { expiresIn: "1h" });
const userTokenExpired = jwt.sign({ userId: "user-id-1", role: "USER" }, JWT_SECRET, { expiresIn: "-1h" });
const fakeToken = jwt.sign({ userId: "user-id-1", role: "ADMIN" }, "wrong_secret");
async function testApi(url, method, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, ok: res.ok };
}
async function runTests() {
  const results = [];
  const log = (name, passed, info) => { results.push({ name, passed, info }); console.log(`[${passed ? "PASS" : "FAIL"}] ${name}`, info || ""); };
  let r1 = await testApi("/api/v1/admin/dashboard", "GET", userToken);
  log("1. USER -> FieldPulse Admin = 403", r1.status === 403);
  let r1_2 = await testApi("/api/v1/admin/employees", "GET", userToken);
  log("1. USER -> Admin Employees = 403", r1_2.status === 403);
  let r2 = await testApi("/api/v1/admin/dashboard", "GET", null);
  log("2. No Token -> Admin API = 401", r2.status === 401);
  let r4_loc = await testApi("/api/v1/location/batch", "POST", userToken, { locations: [{ userId: "user-id-2", latitude: 10, longitude: 10, deviceTime: new Date() }] });
  log("4. USER -> Fake userId in Location = 403", r4_loc.status === 403);
  let r4_chk = await testApi("/api/v1/checkins/batch", "POST", userToken, { checkins: [{ userId: "user-id-2", latitude: 10, longitude: 10, deviceTime: new Date() }] });
  log("4. USER -> Fake userId in Checkin = 403", r4_chk.status === 403);
  let r4_att = await testApi("/api/v1/attendance/start", "POST", userToken, { userId: "user-id-2", latitude: 10, longitude: 10 });
  log("4. USER -> Fake userId in Attendance = 403", r4_att.status === 403);
  let r7 = await testApi("/api/v1/attendance/start", "POST", userTokenExpired, { userId: "user-id-1", latitude: 10, longitude: 10 });
  log("7. Expired Token -> Reject 401", r7.status === 401);
  let r8 = await testApi("/api/v1/admin/dashboard", "GET", fakeToken);
  log("8. Fake Signature Token -> Reject 401", r8.status === 401);
  let r9 = await testApi("/api/v1/admin/dashboard", "GET", adminToken);
  log("9. ADMIN -> Access API OK (Not 401/403)", r9.status !== 401 && r9.status !== 403, r9.status);
  await new Promise((resolve) => {
    const socket = io(API_URL, { auth: { token: userToken }, transports: ["websocket"] });
    socket.on("connect_error", (err) => { log("6. Socket with USER token -> Rejected", err.message.includes("Admin access required") || err.message.includes("Forbidden"), err.message); socket.close(); resolve(true); });
    socket.on("connect", () => { log("6. Socket with USER token -> Rejected", false, "Connected successfully"); socket.close(); resolve(false); });
  });
  console.log("\n--- Test Run Complete ---");
}
runTests();

