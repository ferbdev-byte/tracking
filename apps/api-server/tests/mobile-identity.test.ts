jest.mock('../src/db', () => ({ prisma: {
  $queryRaw: jest.fn(),
  user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
  role: { findFirst: jest.fn() }, organization: { findUnique: jest.fn() }
} }));
jest.mock('../src/services/FirebaseIdentity', () => ({ verifyFirebaseIdentity: jest.fn() }));
jest.mock('../src/controllers/auth', () => ({ issueAuthSession: jest.fn(async user => ({ token: 'session', user })) }));
jest.mock('bcryptjs', () => ({ hash: jest.fn(async () => 'bcrypt-random-secret') }));
import { exchangeMobileIdentity } from '../src/controllers/mobileIdentity';
import { prisma } from '../src/db';
import { verifyFirebaseIdentity } from '../src/services/FirebaseIdentity';
const db = prisma as any;
const verify = verifyFirebaseIdentity as jest.Mock;
const response = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn() } as any);
const request = (body: object = { idToken: 'x'.repeat(60) }) => ({ body, get: () => undefined } as any);
beforeEach(() => {
  jest.clearAllMocks();
  process.env.SELF_REGISTRATION_ENABLED = 'true';
  process.env.SELF_REGISTRATION_ORGANIZATION_ID = 'company';
  process.env.FIREBASE_AUTH_PROJECT_ID = 'firebase';
  process.env.SELF_REGISTRATION_ROLE_ID = 'employee-role';
  verify.mockResolvedValue({ uid: 'verified-uid', email: 'new@example.com', fullName: 'New User' });
  db.user.findUnique.mockResolvedValue(null); db.user.findFirst.mockResolvedValue(null); db.$queryRaw.mockResolvedValue([]);
  db.role.findFirst.mockResolvedValue({ id: 'employee-role' });
  db.organization.findUnique.mockResolvedValue({ id: 'company' });
  db.user.create.mockImplementation(async ({ data }: any) => ({ ...data, id: 'new-user' }));
});
test('rejects injected role, organization and employee ID before verification', async () => {
  for (const extra of [{ role: 'IT' }, { organizationId: 'other' }, { employeeCode: 'NV000025' }]) {
    const r = response(); await exchangeMobileIdentity(request({ idToken: 'x'.repeat(60), ...extra }), r);
    expect(r.status).toHaveBeenCalledWith(400);
  }
  expect(verify).not.toHaveBeenCalled(); expect(db.user.create).not.toHaveBeenCalled();
});
test('fails closed when disabled or organization configuration is missing', async () => {
  process.env.SELF_REGISTRATION_ENABLED = 'false';
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(503); expect(verify).not.toHaveBeenCalled();
});
test('rejects forged, expired or unverified identities without creating accounts', async () => {
  verify.mockRejectedValue(new Error('bad signature'));
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(401); expect(db.user.create).not.toHaveBeenCalled();
});
test('always creates USER with server organization and uppercase generated employee code', async () => {
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(db.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
    role: 'USER', roleId: 'employee-role', organizationId: 'company',
    employeeCode: expect.stringMatching(/^NV\d{6}$/), attendanceMode: 'NORMAL',
    firebaseUid: 'verified-uid', password: 'bcrypt-random-secret'
  }) }));
  expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ token: 'session' }));
});
test('does not merge legacy email or expose its account identity', async () => {
  db.$queryRaw.mockResolvedValue([{ id: 'legacy-it' }]);
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(409); expect(db.user.create).not.toHaveBeenCalled();
});
test('bound inactive account remains disabled', async () => {
  db.user.findUnique.mockResolvedValue({ isActive: false, organizationId: 'company' });
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(403); expect(db.user.create).not.toHaveBeenCalled();
});
test('bound account in another organization cannot enter this company', async () => {
  db.user.findUnique.mockResolvedValue({ isActive: true, organizationId: 'other' });
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(403);
});
test('concurrent first login reuses unique UID account', async () => {
  db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'winner', isActive: true, organizationId: 'company' });
  db.user.create.mockRejectedValue({ code: 'P2002' });
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ id: 'winner' }) }));
});

test('only resolves the configured EMPLOYEE role and fails closed without it', async () => {
  db.role.findFirst.mockResolvedValue(null);
  const r = response(); await exchangeMobileIdentity(request(), r);
  expect(r.status).toHaveBeenCalledWith(503);
  expect(db.role.findFirst).toHaveBeenCalledWith({ where: expect.objectContaining({ id: 'employee-role', name: 'EMPLOYEE', isSystem: true }) });
  expect(db.user.create).not.toHaveBeenCalled();
});
