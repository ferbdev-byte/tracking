const jwt = require("jsonwebtoken");
const { io } = require("socket.io-client");

const API_URL = "http://localhost:4000";
const JWT_SECRET = "super_secret_jwt_key_123";

const adminToken = jwt.sign({ userId: "admin-id", role: "ADMIN" }, JWT_SECRET, { expiresIn: "1h" });

async function api(url, method, token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data;
  try { data = await res.json(); } catch(e){}
  return { status: res.status, ok: res.ok, data };
}

async function run() {
  console.log("=== FINAL REGRESSION TEST ===");
  const results = [];
  const log = (name, passed, info) => { results.push({ name, passed }); console.log(`[${passed ? "PASS" : "FAIL"}] ${name}`, info || ""); };

  // 1. Create a random username
  const rnd = Math.floor(Math.random()*10000);
  const username = `pilot_user_${rnd}`;

  let r1 = await api("/api/v1/admin/accounts", "POST", adminToken, { username, password: "123" });
  log("1. ADMIN create USER", r1.ok, r1.status);
  const userId = r1.data.id;

  // 2. User login
  let r2 = await api("/api/v1/auth/login", "POST", null, { username, password: "123" });
  log("2. USER login", r2.ok, r2.status);
  const userToken = r2.data.token;

  // 3. User Start ca (Attendance)
  const eventId1 = "att_start_" + rnd;
  let r3 = await api("/api/v1/attendance/start", "POST", userToken, {
    eventId: eventId1, userId, latitude: 10, longitude: 10, accuracy: 5, timestamp: new Date()
  });
  log("3. USER Start Ca", r3.ok, r3.status);

  // 4. User GPS (Location Batch)
  let r4 = await api("/api/v1/location/batch", "POST", userToken, {
    locations: [
      { eventId: "loc_1_"+rnd, userId, latitude: 10.1, longitude: 10.1, deviceTime: new Date() },
      { eventId: "loc_2_"+rnd, userId, latitude: 10.2, longitude: 10.2, deviceTime: new Date() }
    ]
  });
  log("4. USER GPS Sync", r4.ok, r4.status);

  // 5. User Check-in
  let r5 = await api("/api/v1/checkins/batch", "POST", userToken, {
    checkins: [
      { eventId: "chk_1_"+rnd, userId, latitude: 10.2, longitude: 10.2, deviceTime: new Date() }
    ]
  });
  log("5. USER Check-in Sync", r5.ok, r5.status);

  // 6. User End ca (Attendance)
  let r6 = await api("/api/v1/attendance/end", "POST", userToken, {
    eventId: "att_end_"+rnd, startEventId: eventId1, userId, latitude: 10.2, longitude: 10.2, accuracy: 5, timestamp: new Date()
  });
  log("6. USER End Ca", r6.ok, r6.status);

  // 7. Admin reads Dashboard & checks data
  let r7 = await api("/api/v1/admin/dashboard", "GET", adminToken);
  log("7. ADMIN reads Dashboard", r7.ok, r7.status);
  
  let r8 = await api("/api/v1/admin/employees", "GET", adminToken);
  log("8. ADMIN reads Employees List", r8.ok, r8.status);
  const employeeData = r8.data.find(e => e.id === userId);
  log("  -> Found pilot user in API", !!employeeData);
  log("  -> User status is OFFLINE (ended ca)", employeeData?.status === "OFFLINE");
  log("  -> Last GPS is correct", employeeData?.lastLocation?.latitude === 10.2);

  // 8. Test Socket connection
  await new Promise(resolve => {
    const socket = io(API_URL, { auth: { token: adminToken }, transports: ["websocket"] });
    socket.on("connect", () => {
       log("9. ADMIN Socket Realtime connected", true);
       socket.close();
       resolve();
    });
    socket.on("connect_error", (err) => {
       log("9. ADMIN Socket Realtime connected", false, err.message);
       resolve();
    });
  });

  // 9. Disable Account
  let r9 = await api(`/api/v1/admin/accounts/${userId}/status`, "PUT", adminToken, { isActive: false });
  log("10. ADMIN disables Account", r9.ok, r9.status);

  // 10. User Login again
  let r10 = await api("/api/v1/auth/login", "POST", null, { username, password: "123" });
  log("11. Disabled USER login failed (403)", r10.status === 403, r10.status);

  console.log("=== REGRESSION DONE ===");
}
run();

