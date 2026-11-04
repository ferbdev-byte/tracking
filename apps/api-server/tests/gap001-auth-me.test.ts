import './helpers/requireTestDb';
import { assertTestDbStillActive } from './helpers/requireTestDb';
import { PrismaClient } from '@prisma/client';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import { spawn } from 'child_process';

const prisma = new PrismaClient();
const API_URL = 'http://127.0.0.1:4000/api/v1';
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret';

async function runTest() {
  console.log("Starting runTest GAP-001...");
  const serverProcess = spawn('npx', ['ts-node', 'src/index.ts'], { cwd: process.cwd(), shell: true });
  serverProcess.stdout.on('data', d => console.log(d.toString()));
  serverProcess.stderr.on('data', d => console.error(d.toString()));
  
  await new Promise(r => setTimeout(r, 4000)); // wait for server
  const postfix = Date.now().toString();
  let testsFailed = 0;
  let orgA: any, orgB: any, userA: any, userB: any;
  
  const assert = (cond: boolean, msg: string, data?: any) => {
    if (cond) { console.log(`✅ PASS: ${msg}`); }
    else { 
      console.error(`❌ FAIL: ${msg}`); 
      if (data) console.error(`   Data:`, data);
      testsFailed++; 
    }
  }

  try {
    assertTestDbStillActive();
    orgA = await prisma.organization.create({ data: { name: `Org A GAP001 ${postfix}` } });
    orgB = await prisma.organization.create({ data: { name: `Org B GAP001 ${postfix}` } });

    const roleA = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true } });
    const roleB = await prisma.role.create({ data: { name: `EMPLOYEE`, isSystem: true } });

    userA = await prisma.user.create({
      data: {
        username: `usera_gap001_${postfix}`,
        password: 'password123',
        fullName: 'User A',
        organizationId: orgA.id,
        roleId: roleA.id,
      }
    });

    userB = await prisma.user.create({
      data: {
        username: `userb_gap001_${postfix}`,
        password: 'password123',
        fullName: 'User B',
        organizationId: orgB.id,
        roleId: roleB.id,
      }
    });

    const tokenA = jwt.sign({ userId: userA.id }, JWT_SECRET);
    const tokenB = jwt.sign({ userId: userB.id }, JWT_SECRET);

    const callApi = async (method: string, path: string, token: string | null) => {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await axios({ method, url: `${API_URL}${path}`, headers });
        return { status: res.status, data: res.data };
      } catch (err: any) {
        return { status: err.response?.status, data: err.response?.data };
      }
    };

    console.log("--- GAP-001: /auth/me Security & IDOR Tests ---");

    // Case A
    let r = await callApi('GET', '/auth/me', tokenA);
    assert(r.status === 200, "Case A: User A token -> 200", r);
    assert(r.data.user?.id === userA.id, "Case A: Returns User A profile");
    assert(r.data.user?.password === undefined, "Case A: Password not returned");

    // Case B
    r = await callApi('GET', '/auth/me', tokenB);
    assert(r.status === 200, "Case B: User B token -> 200", r);
    assert(r.data.user?.id === userB.id, "Case B: Returns User B profile");

    // Case C
    r = await callApi('GET', `/auth/me?userId=${userB.id}`, tokenA);
    assert(r.status === 200, "Case C: User A calls with userId=UserB -> 200", r);
    assert(r.data.user?.id === userA.id, "Case C: Still returns User A profile");

    // Case D
    r = await callApi('GET', '/auth/me', 'invalid.token');
    assert(r.status === 401, "Case D: Invalid JWT -> 401");

    // Case E
    const expiredToken = jwt.sign({ userId: userA.id }, JWT_SECRET, { expiresIn: '-1h' });
    r = await callApi('GET', '/auth/me', expiredToken);
    assert(r.status === 401, "Case E: Expired JWT -> 401");

    // Case F
    r = await callApi('GET', '/auth/me', null);
    assert(r.status === 401, "Case F: No JWT -> 401");

    // Case G
    r = await callApi('GET', '/auth/me', tokenA);
    assert(r.status === 200 && r.data.user?.organizationId === orgA.id, "Case G: Returns correct organization boundary");
    assert(r.data.user?.organizationId !== orgB.id, "Case G: No cross-organization leakage");

  } catch(error: any) {
    console.error("Test failed", error.message);
    testsFailed++;
  } finally {
    if (orgA) await prisma.organization.deleteMany({ where: { id: orgA.id } }).catch(()=>{});
    if (orgB) await prisma.organization.deleteMany({ where: { id: orgB.id } }).catch(()=>{});
    await prisma.$disconnect();
    serverProcess.kill();
    if (testsFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTest().catch(console.error);
