import request from 'supertest';
import { app } from '../apps/api-server/src/index';
import { prisma } from '../apps/api-server/src/db';
import { generateToken } from '../apps/api-server/src/utils/jwt';

describe('GAP-001: /auth/me Security & IDOR Tests', () => {
  let userA: any;
  let userB: any;
  let tokenA: string;
  let tokenB: string;
  let orgA: any;
  let orgB: any;

  beforeAll(async () => {
    // Setup organizations
    orgA = await prisma.organization.create({ data: { name: 'Org A GAP001' } });
    orgB = await prisma.organization.create({ data: { name: 'Org B GAP001' } });

    // Setup User A
    userA = await prisma.user.create({
      data: {
        username: 'usera_gap001',
        password: 'password123',
        fullName: 'User A',
        organizationId: orgA.id,
      }
    });

    // Setup User B
    userB = await prisma.user.create({
      data: {
        username: 'userb_gap001',
        password: 'password123',
        fullName: 'User B',
        organizationId: orgB.id,
      }
    });

    tokenA = generateToken(userA);
    tokenB = generateToken(userB);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { username: { in: ['usera_gap001', 'userb_gap001'] } } });
    await prisma.organization.deleteMany({ where: { id: { in: [orgA.id, orgB.id] } } });
    await prisma.$disconnect();
  });

  test('Case A: User A token -> 200, returns User A profile', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.id).toBe(userA.id);
    expect(res.body.user.username).toBe(userA.username);
    expect(res.body.user.password).toBeUndefined();
  });

  test('Case B: User B token -> 200, returns User B profile', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenB}`);
    
    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.id).toBe(userB.id);
    expect(res.body.user.username).toBe(userB.username);
  });

  test('Case C: User A calls /auth/me?userId=UserB -> Still returns User A', async () => {
    const res = await request(app)
      .get(`/api/v1/auth/me?userId=${userB.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(userA.id);
    expect(res.body.user.id).not.toBe(userB.id);
  });

  test('Case D: Invalid JWT -> 401', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer invalid.token.here`);
    
    expect(res.status).toBe(401);
  });

  test('Case E: Expired JWT -> 401', async () => {
    // Generate an expired token (expiresIn: -1s or similar)
    const jwt = require('jsonwebtoken');
    const expiredToken = jwt.sign({ userId: userA.id, role: userA.role }, process.env.JWT_SECRET || 'secret', { expiresIn: '-1h' });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    
    expect(res.status).toBe(401);
  });

  test('Case F: No JWT -> 401', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me');
    
    expect(res.status).toBe(401);
  });

  test('Case G: Cross-organization leakage (User A cannot get User B info)', async () => {
    // There's no endpoint in /auth/me to get another user anyway, but let's confirm the profile returned matches the token's org
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tokenA}`);
    
    expect(res.status).toBe(200);
    expect(res.body.user.organizationId).toBe(orgA.id);
    expect(res.body.user.organizationId).not.toBe(orgB.id);
  });
});
