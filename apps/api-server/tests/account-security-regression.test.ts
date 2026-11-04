import { updateProfile, updateAccountStatus, deleteAccount, resetPassword, updateTrackingWithoutShift } from '../src/controllers/admin/accounts.controller';
import { createManagerAssignment, deleteManagerAssignment } from '../src/controllers/managers';
import { SocketService } from '../src/services/SocketService';
import { prisma } from '../src/db';
import { socketService } from '../src/services/SocketService';
import { requirePayrollAdmin, requirePayrollOrAccountant } from '../src/routes/payroll';

jest.mock('../src/db', () => ({ prisma: {
  user: { findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
  role: { findFirst: jest.fn() },
  department: { findUnique: jest.fn() },
  managerAssignment: { findFirst: jest.fn(), create: jest.fn(), delete: jest.fn() },
} }));
jest.mock('../src/controllers/admin/_shared', () => ({ authService: {
  canAccessResource: jest.fn().mockResolvedValue(true), hasPermission: jest.fn().mockResolvedValue(true),
} }));
jest.mock('../src/middleware/authorization', () => ({ invalidateAuthUserCache: jest.fn() }));
jest.mock('../src/utils/storage', () => ({ uploadAvatarToStorage: jest.fn() }));
jest.mock('../src/services/notification', () => ({ sendPushNotification: jest.fn() }));
jest.mock('../src/services/DeveloperGpsPrivacy', () => ({ rejectLiveGpsPoint: jest.fn().mockResolvedValue(false) }));
jest.mock('../src/utils/auditLogger', () => ({ logAuditEvent: jest.fn() }));
jest.mock('../src/services/SocketService', () => {
  const actual = jest.requireActual('../src/services/SocketService');
  return { ...actual, socketService: { disconnectUserSockets: jest.fn() }, io: { emit: jest.fn() } };
});

const db = prisma as any;
const disconnect = socketService.disconnectUserSockets as jest.Mock;
const target = { id: 'target', username: 'employee', organizationId: 'org-a', role: 'USER', roleId: 'employee-role', rbacRole: { name: 'EMPLOYEE' }, createdById: 'actor', departmentId: 'dept-a', teamId: null };
function request(body: any = {}, role = 'ADMIN', id = 'target') {
  return { authUser: { id: 'actor', username: role === 'IT' ? 'vongoccuong' : 'admin', role, roleId: 'actor-role', organizationId: 'org-a' }, params: { id }, body } as any;
}
function response() { return { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() } as any; }

beforeEach(() => {
  jest.clearAllMocks();
  db.user.findUnique.mockResolvedValue({ ...target });
  db.user.update.mockImplementation(async ({ data }: any) => ({ ...target, ...data }));
  db.user.delete.mockResolvedValue(target);
  db.role.findFirst.mockResolvedValue({ id: 'manager-role', name: 'MANAGER', organizationId: 'org-a' });
  db.managerAssignment.findFirst.mockResolvedValue({ id: 'assignment', userId: 'manager', organizationId: 'org-a' });
  db.managerAssignment.create.mockResolvedValue({ id: 'assignment', userId: 'manager' });
  db.department.findUnique.mockResolvedValue({ id: 'dept-a' });
});

describe('Account authority boundaries', () => {
  test('ADMIN cannot self-promote using the legacy SUPER_ADMIN fallback', async () => {
    db.user.findUnique.mockResolvedValue({ ...target, id: 'actor', role: 'ADMIN' });
    const res = response();
    await updateProfile(request({ role: 'SUPER_ADMIN', roleId: null }, 'ADMIN', 'actor'), res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  test('ADMIN cannot assign a privileged RBAC role by ID', async () => {
    db.role.findFirst.mockResolvedValue({ id: 'super-role', name: 'SUPER_ADMIN' });
    const res = response();
    await updateProfile(request({ roleId: 'super-role' }), res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  test('normal profile saves with unchanged roleId keep the socket connected', async () => {
    const res = response();
    await updateProfile(request({ fullName: 'Updated name', roleId: target.roleId }), res);
    expect(db.user.update).toHaveBeenCalled();
    expect(disconnect).not.toHaveBeenCalled();
  });
  test('SUPER_ADMIN can assign a valid role and forces the target to rejoin with new authority', async () => {
    await updateProfile(request({ roleId: 'manager-role' }, 'SUPER_ADMIN'), response());
    expect(db.role.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'manager-role', OR: [{ organizationId: 'org-a' }, { organizationId: null, isSystem: true }] }) }));
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ role: 'MANAGER', roleId: 'manager-role' }) }));
    expect(disconnect).toHaveBeenCalledWith('org-a', 'target');
  });
  test('foreign or missing role IDs are rejected before writing', async () => {
    db.role.findFirst.mockResolvedValue(null);
    const res = response();
    await updateProfile(request({ roleId: 'foreign-role' }, 'SUPER_ADMIN'), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  test('SUPER_ADMIN cannot grant IT through the form (unassignable) but now manages an existing IT account (reset is allowed and audited)', async () => {
    db.role.findFirst.mockResolvedValue({ id: 'it-role', name: 'IT' });
    const res = response();
    await updateProfile(request({ roleId: 'it-role' }, 'SUPER_ADMIN'), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.user.update).not.toHaveBeenCalled();
    db.user.findUnique.mockResolvedValue({ ...target, username: 'vongoccuong', role: 'IT', rbacRole: { name: 'IT' } });
    const resetRes = response();
    await resetPassword(request({ password: 'dummy-new-password' }, 'SUPER_ADMIN'), resetRes);
    expect(resetRes.status).not.toHaveBeenCalledWith(403);
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'target' } }));
    // IT itself still cannot reset an IT account (or SUPER_ADMIN / ACCOUNTANT)
    db.user.update.mockClear();
    const itRes = response();
    await resetPassword(request({ password: 'dummy-new-password' }, 'IT'), itRes);
    expect(itRes.status).toHaveBeenCalledWith(403);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  test('conflicting role name and ID cannot create inconsistent authority', async () => {
    const res = response();
    await updateProfile(request({ role: 'IT', roleId: 'manager-role' }, 'SUPER_ADMIN'), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
  test('baolongscrap keeps SUPER_ADMIN on a normal self-profile save', async () => {
    db.user.findUnique.mockResolvedValue({ ...target, id: 'actor', username: 'baolongscrap', role: 'SUPER_ADMIN', roleId: 'super-role', rbacRole: { name: 'SUPER_ADMIN' } });
    await updateProfile(request({ fullName: 'Updated', roleId: 'super-role' }, 'SUPER_ADMIN', 'actor'), response());
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.not.objectContaining({ role: expect.anything() }) }));
    expect(disconnect).not.toHaveBeenCalled();
  });
  test('SUPER_ADMIN can grant a normal role to another account', async () => {
    await updateProfile(request({ roleId: 'manager-role' }, 'SUPER_ADMIN'), response());
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ roleId: 'manager-role', role: 'MANAGER' }) }));
  });
  test('only SUPER_ADMIN may change the tracking-without-shift flag', async () => {
    const denied = response();
    await updateTrackingWithoutShift(request({ allowTrackingWithoutShift: true }, 'IT'), denied);
    expect(denied.status).toHaveBeenCalledWith(403);
    expect(db.user.update).not.toHaveBeenCalled();
    await updateTrackingWithoutShift(request({ allowTrackingWithoutShift: true }, 'SUPER_ADMIN'), response());
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { allowTrackingWithoutShift: true } }));
  });
});

describe('Server-enforced socket revocation', () => {
  test('GPS broadcasts keep their event, payload and organization-scoped rooms', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-25T02:00:00.000Z')); // inside the allowed tracking window
    const channel: any = { to: jest.fn().mockReturnThis(), emit: jest.fn() };
    const io = { to: jest.fn().mockReturnValue(channel) };
    const point = { userId: 'target', latitude: 10.1, longitude: 106.2, accuracy: 4, deviceTime: '2026-10-25T02:00:00.000Z' };
    // Location events follow the shared tracking rule; the owner is in a shift that started 08:00 VN.
    const liveSubject = { shifts: [{ startTime: new Date('2026-10-25T01:00:00.000Z'), endTime: null, breaks: [] }] };
    await new SocketService(io as any).emitToAuthorizedScope('user_location_update', point, 'org-a', 'target', 'dept-a', 'team-a', liveSubject);
    expect(io.to).toHaveBeenCalledWith('org:org-a:admins');
    expect(channel.to.mock.calls).toEqual([['org:org-a:user:target'], ['org:org-a:department:dept-a'], ['org:org-a:team:team-a']]);
    expect(channel.emit).toHaveBeenCalledWith('user_location_update', point);
    now.mockRestore();
  });
  test('disable and delete disconnect only the affected account', async () => {
    await updateAccountStatus(request({ isActive: false }), response());
    await deleteAccount(request(), response());
    expect(disconnect.mock.calls).toEqual([['org-a', 'target'], ['org-a', 'target']]);
  });
  test('department and team changes disconnect; unrelated edits do not', async () => {
    await updateProfile(request({ teamId: null, departmentId: null }, 'IT'), response());
    expect(disconnect).toHaveBeenCalledWith('org-a', 'target');
  });
  test('re-enabling an account does not interrupt its connections', async () => {
    await updateAccountStatus(request({ isActive: true }), response());
    expect(disconnect).not.toHaveBeenCalled();
  });
  test('removing a manager assignment disconnects that manager only', async () => {
    await deleteManagerAssignment(request({}, 'IT', 'assignment'), response());
    expect(disconnect).toHaveBeenCalledWith('org-a', 'manager');
  });
  test('adding manager scope refreshes only that manager connection', async () => {
    await createManagerAssignment(request({ managerId: 'manager', departmentId: 'dept-a' }, 'IT'), response());
    expect(db.managerAssignment.create).toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalledWith('org-a', 'manager');
  });
  test('disconnect helper sends a compatible payload to the private room only', () => {
    const room = { emit: jest.fn(), disconnectSockets: jest.fn() };
    const io = { to: jest.fn().mockReturnValue(room), in: jest.fn().mockReturnValue(room) };
    new SocketService(io as any).disconnectUserSockets('org-a', 'target');
    expect(io.to).toHaveBeenCalledWith('org:org-a:user:target');
    expect(room.emit).toHaveBeenCalledWith('force_logout', { userId: 'target' });
    expect(io.in).toHaveBeenCalledWith('org:org-a:user:target');
    expect(room.disconnectSockets).toHaveBeenCalledWith(true);
  });
});

describe('IT and SUPER_ADMIN payroll access', () => {
  test.each([['baolongscrap', 'SUPER_ADMIN', [requirePayrollAdmin, requirePayrollOrAccountant]]] as const)('%s keeps the payroll access of its role', (username, role, guards) => {
    for (const guard of guards) {
      const next = jest.fn();
      guard({ authUser: { id: username, username, role } } as any, response(), next);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });
  // IT is technical support (financial-audit F01): no payroll or accounting authority, whatever the username.
  test('IT, including the technical owner account, is denied payroll preparation', () => {
    const next = jest.fn();
    const res = response();
    requirePayrollOrAccountant({ authUser: { id: 'vongoccuong', username: 'vongoccuong', role: 'IT' } } as any, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
  test.each(['IT', 'ADMIN', 'MANAGER', 'EMPLOYEE', 'ACCOUNTANT'])('%s cannot use privileged payroll mutations', role => {
    const next = jest.fn();
    const res = response();
    requirePayrollAdmin(request({}, role), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});
