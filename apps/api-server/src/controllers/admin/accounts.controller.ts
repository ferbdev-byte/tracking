import { Response } from 'express';
import { prisma } from '../../db';
import { io, getIO, socketService } from '../../services/SocketService';
import * as bcrypt from 'bcryptjs';
import { AuthorizedRequest, invalidateAuthUserCache } from '../../middleware/authorization';
import { uploadAvatarToStorage } from '../../utils/storage';
import { sendPushNotification } from '../../services/notification';
import { logAuditEvent } from '../../utils/auditLogger';
import { authService } from './_shared';
import { canManageAccountRole } from '../../utils/accountAuthority';
import { sanitizeUserForViewer, sanitizeUsersForViewer } from '../../utils/sanitizeUser';

// Roles a SUPER_ADMIN may give through the account forms. SUPER_ADMIN and IT are never assignable here.
const ASSIGNABLE_ROLES = ['USER', 'OFFICE', 'MANAGER', 'ADMIN', 'ACCOUNTANT'];
const ROLE_NOT_ASSIGNABLE = 'Chỉ được cấp vai trò Nhân viên (USER), Văn phòng (OFFICE), Quản lý (MANAGER), Quản trị (ADMIN) hoặc Kế toán (ACCOUNTANT).';
const displayRole = (name: string) => name === 'EMPLOYEE' ? 'USER' : name;

/**
 * The organisation's ACCOUNTANT role. A database may have none yet: then the organisation's own role is created once
 * (serialised by an advisory lock), WITHOUT extra RBAC permissions — accounting and payroll screens are opened by the
 * role name itself (ACCOUNTING_ROLES), so the accountant gets nothing else by default.
 */
/**
 * Văn phòng (OFFICE, B116 GĐ2) is created the same way, once, with a copy of the employee role's permissions (own attendance,
 * leave, tasks); its accounting access is only the inbox upload, opened by the role code in requireAccounting.
 */
const ORG_ROLES: Record<string, { description: string; copyFrom?: string }> = {
  ACCOUNTANT: { description: 'Kế toán' },
  OFFICE: { description: 'Văn phòng', copyFrom: 'EMPLOYEE' },
};
export async function orgRole(organizationId: string, name: string): Promise<{ id: string; created: boolean; permissions: number }> {
  const spec = ORG_ROLES[name];
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`role:${name}:${organizationId}`}))`;
    const found = await tx.role.findFirst({
      where: { name, OR: [{ organizationId }, { organizationId: null, isSystem: true }] },
      orderBy: { organizationId: { sort: 'asc', nulls: 'last' } },
    });
    if (found) return { id: found.id, created: false, permissions: 0 };
    const role = await tx.role.create({ data: { name, organizationId, isSystem: false, description: spec.description } });
    let permissions = 0;
    if (spec.copyFrom) {
      const source = await tx.role.findFirst({
        where: { name: spec.copyFrom, OR: [{ organizationId }, { organizationId: null, isSystem: true }] },
        orderBy: { organizationId: { sort: 'asc', nulls: 'last' } },
        include: { permissions: true },
      });
      const rows = (source?.permissions || []).map((p) => ({ roleId: role.id, permissionId: p.permissionId }));
      if (rows.length) permissions = (await tx.rolePermission.createMany({ data: rows, skipDuplicates: true })).count;
    }
    return { id: role.id, created: true, permissions };
  });
}

async function resolveAssignableRole(organizationId: string, role: unknown, roleId?: unknown) {
  if (role !== undefined && (typeof role !== 'string' || !ASSIGNABLE_ROLES.includes(role))) return null;
  if (roleId !== undefined && (typeof roleId !== 'string' || !roleId)) return null;
  if (typeof role === 'string' && ORG_ROLES[role] && roleId === undefined) {
    const r = await orgRole(organizationId, role);
    return { role, roleId: r.id, roleCreated: r.created, permissions: r.permissions };
  }
  const resolved = await prisma.role.findFirst({ where: { ...(roleId ? { id: roleId as string } : { name: role === 'USER' ? 'EMPLOYEE' : role as string }), OR: [{ organizationId }, { organizationId: null, isSystem: true }] } });
  if (!resolved || !ASSIGNABLE_ROLES.includes(displayRole(resolved.name)) || (role !== undefined && displayRole(resolved.name) !== role)) return null;
  return { role: displayRole(resolved.name), roleId: resolved.id, roleCreated: false };
}

function auditRoleCreated(req: AuthorizedRequest, assigned: { role: string; roleId: string; roleCreated: boolean; permissions?: number }) {
  if (!assigned.roleCreated) return;
  logAuditEvent({ req, action: 'ROLE_CREATE', resourceType: 'Role', resourceId: assigned.roleId, metadata: { name: assigned.role, permissions: assigned.permissions || 0 } });
}

export const getRoles = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (authUser.role !== 'SUPER_ADMIN') return res.status(403).json({ error: 'Chỉ SUPER_ADMIN được cấp vai trò.' });
    // System roles don't have organizationId
    const roles = await prisma.role.findMany({
      where: {
        OR: [
          { organizationId: authUser.organizationId },
          { organizationId: null }
        ]
      },
      include: {
        permissions: { include: { permission: true } }
      }
    });
    res.json(roles.filter(role => ASSIGNABLE_ROLES.includes(displayRole(role.name))).map(role => ({ ...role, name: displayRole(role.name) })));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getAccounts = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const userScope = await authService.resolveScope(authUser, 'users.manage', 'User');

    const accounts = await prisma.user.findMany({
      where: userScope,
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        createdAt: true,
        fullName: true,
        employeeCode: true,
        phone: true,
        email: true,
        position: true,
        department: true,
        departmentId: true,
        teamId: true,
        avatarUrl: true,
        attendanceMode: true,
        attendanceExemptNote: true,
        hideAttendanceMode: true,
        allowTrackingWithoutShift: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(sanitizeUsersForViewer(accounts));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createAccount = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (authUser.role !== 'SUPER_ADMIN') return res.status(403).json({ error: 'Chỉ SUPER_ADMIN được tạo tài khoản và cấp vai trò.' });
    const assignedRole = await resolveAssignableRole(authUser.organizationId, req.body.role ?? 'USER', req.body.roleId);
    if (!assignedRole) return res.status(400).json({ error: ROLE_NOT_ASSIGNABLE });
    auditRoleCreated(req, assignedRole);
    const { username, password, fullName, employeeCode, phone, email, position, department, departmentId, teamId, attendanceMode, attendanceExemptNote } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (attendanceMode !== undefined && attendanceMode !== 'NORMAL' && attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'attendanceMode chỉ nhận giá trị NORMAL hoặc EXEMPT' });
    }

    if (attendanceMode === 'EXEMPT' || attendanceExemptNote) {
      const canManageExempt = await authService.hasPermission(authUser, 'attendance.exempt.manage');
      if (!canManageExempt) {
        return res.status(403).json({ error: 'Forbidden: Cần quyền attendance.exempt.manage để đặt chế độ miễn chấm công' });
      }
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
      });
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department' });
      }
    }

    if (teamId) {
      const team = await prisma.team.findUnique({
        where: { id_organizationId: { id: teamId, organizationId: authUser.organizationId } }
      });
      if (!team) {
        return res.status(400).json({ error: 'Invalid team' });
      }
      if (departmentId && team.departmentId !== departmentId) {
        return res.status(400).json({ error: 'Team does not belong to the specified department' });
      }
      if (!departmentId) {
        return res.status(400).json({ error: 'departmentId is required when teamId is specified' });
      }
    }

    // Default to EMPLOYEE role ID
    const employeeRole = await prisma.role.findFirst({ where: { name: 'EMPLOYEE', isSystem: true } });
    if (!employeeRole) {
      return res.status(500).json({ error: 'System roles not found' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        username,
        password: hashedPassword,
        role: assignedRole.role,
        roleId: assignedRole.roleId,
        organizationId: authUser.organizationId,
        fullName,
        employeeCode: employeeCode ? String(employeeCode).trim().toUpperCase() : null,
        phone,
        email,
        position,
        department,
        departmentId: departmentId || null,
        teamId: teamId || null,
        attendanceMode: attendanceMode || 'NORMAL',
        attendanceExemptNote: attendanceExemptNote || null,
        createdById: authUser.id
      },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, attendanceMode: true, attendanceExemptNote: true, hideAttendanceMode: true, createdById: true }
    });

    logAuditEvent({
      req,
      action: 'USER_CREATE',
      resourceType: 'User',
      resourceId: user.id,
      metadata: { username: user.username, role: user.role, employeeCode: user.employeeCode, departmentId: user.departmentId }
    });

    res.status(201).json(sanitizeUserForViewer(user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteAccount = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;

    if (authUser.id === id) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!canManageAccountRole(authUser.role, existing.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền xóa' });
      }
    }

    await prisma.user.delete({ where: { id } });
    invalidateAuthUserCache(id);
    socketService.disconnectUserSockets(existing.organizationId, id);

    logAuditEvent({
      req,
      action: 'USER_DELETE',
      resourceType: 'User',
      resourceId: id,
      metadata: { username: existing.username, fullName: existing.fullName }
    });

    res.json({ message: 'User deleted successfully' });
  } catch (error: any) {
    console.error(error);
    if (error.code === 'P2003') {
      return res.status(409).json({
        error: 'Không thể xóa tài khoản này vì đã có dữ liệu hoạt động lịch sử (Tọa độ GPS, Chấm công...). Vui lòng Vô hiệu hóa tài khoản để bảo toàn toàn vẹn dữ liệu.'
      });
    }
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateAccountStatus = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive must be a boolean' });
    }

    if (authUser.id === id && !isActive) {
      return res.status(400).json({ error: 'Cannot disable your own account' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!canManageAccountRole(authUser.role, existing.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền thay đổi trạng thái' });
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: { id: true, username: true, role: true, isActive: true, createdAt: true }
    });
    invalidateAuthUserCache(id);

    if (!isActive) {
      socketService.disconnectUserSockets(existing.organizationId, id);
    }

    logAuditEvent({
      req,
      action: isActive ? 'USER_UNLOCK' : 'USER_LOCK',
      resourceType: 'User',
      resourceId: id,
      metadata: { isActive, username: existing.username }
    });

    res.json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const resetPassword = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({ error: 'New password is required' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!canManageAccountRole(authUser.role, existing.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'IT'].includes(authUser.role);
    if (!isSuperAdmin) {
      if (existing.createdById !== authUser.id) {
        if (!existing.createdById) {
          return res.status(403).json({ error: 'Tài khoản cũ cần được gán người quản lý (createdById) trước khi thao tác' });
        }
        return res.status(403).json({ error: 'Chỉ người tạo ra tài khoản này mới có quyền đổi mật khẩu' });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await prisma.user.update({
      where: { id },
      data: { password: hashedPassword },
    });

    logAuditEvent({
      req,
      action: 'USER_PASSWORD_RESET',
      resourceType: 'User',
      resourceId: id,
      metadata: { username: existing.username }
    });

    res.json({ message: 'Password reset successful' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateProfile = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const { fullName, employeeCode, phone, email, position, department, departmentId, teamId, role, roleId, attendanceMode, attendanceExemptNote, allowTrackingWithoutShift } = req.body;

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id, organizationId: authUser.organizationId } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!canManageAccountRole(authUser.role, existing.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const roleChanging = (role !== undefined && role !== existing.role) || (roleId !== undefined && roleId !== existing.roleId);
    let assignedRole: { role: string; roleId: string; roleCreated: boolean } | null = null;
    if (roleChanging) {
      if (authUser.role !== 'SUPER_ADMIN') return res.status(403).json({ error: 'Chỉ SUPER_ADMIN được thay đổi vai trò.' });
      if (['IT', 'SUPER_ADMIN'].includes(existing.role)) return res.status(403).json({ error: 'Không thay đổi tài khoản đặc biệt qua form nhân viên.' });
      assignedRole = await resolveAssignableRole(authUser.organizationId, role, roleId);
      if (!assignedRole) return res.status(400).json({ error: ROLE_NOT_ASSIGNABLE });
      auditRoleCreated(req, assignedRole);
      // the same role again (e.g. the form re-sends it) is not a change
      if (assignedRole.roleId === existing.roleId && assignedRole.role === existing.role) assignedRole = null;
    }

    // Chỉ SUPER_ADMIN mới được đổi cờ theo dõi ngoài ca
    if (allowTrackingWithoutShift !== undefined && authUser.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Chỉ SUPER_ADMIN mới có quyền thay đổi cờ theo dõi vị trí không cần ca' });
    }

    // 8. Chặn tự sửa chế độ chấm công
    if (id === authUser.id && (attendanceMode !== undefined || attendanceExemptNote !== undefined)) {
      return res.status(403).json({ error: 'Không được phép tự thay đổi chế độ chấm công của chính mình' });
    }

    // 7. Validate attendanceMode
    if (attendanceMode !== undefined && attendanceMode !== 'NORMAL' && attendanceMode !== 'EXEMPT') {
      return res.status(400).json({ error: 'attendanceMode chỉ nhận giá trị NORMAL hoặc EXEMPT' });
    }

    // 9. Permission riêng attendance.exempt.manage
    if (attendanceMode !== undefined || attendanceExemptNote !== undefined) {
      const canManageExempt = await authService.hasPermission(authUser, 'attendance.exempt.manage');
      if (!canManageExempt) {
        return res.status(403).json({ error: 'Forbidden: Cần quyền attendance.exempt.manage để thay đổi chế độ chấm công' });
      }
    }

    if (departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id_organizationId: { id: departmentId, organizationId: authUser.organizationId } }
      });
      if (!dept) {
        return res.status(400).json({ error: 'Invalid department' });
      }
    }

    if (teamId) {
      const team = await prisma.team.findUnique({
        where: { id_organizationId: { id: teamId, organizationId: authUser.organizationId } }
      });
      if (!team) {
        return res.status(400).json({ error: 'Invalid team' });
      }
      // Use the provided departmentId if present, otherwise use existing
      const currentDeptId = departmentId !== undefined ? departmentId : existing.departmentId;
      if (currentDeptId && team.departmentId !== currentDeptId) {
        return res.status(400).json({ error: 'Team does not belong to the specified department' });
      }
      if (!currentDeptId) {
        return res.status(400).json({ error: 'departmentId is required when teamId is specified' });
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: {
        fullName,
        employeeCode: employeeCode !== undefined ? (employeeCode ? String(employeeCode).trim().toUpperCase() : null) : undefined,
        phone,
        email,
        position,
        department,
        ...(departmentId !== undefined && { departmentId: departmentId || null }),
        ...(teamId !== undefined && { teamId: teamId || null }),
        // A new role ends every open session: the old token can no longer act with the old role, and the person signs in
        // again to see the screens of the new one.
        ...(assignedRole ? { role: assignedRole.role, roleId: assignedRole.roleId, sessionsRevokedAt: new Date() } : {}),
        ...(attendanceMode !== undefined && { attendanceMode }),
        ...(attendanceExemptNote !== undefined && { attendanceExemptNote: attendanceExemptNote || null }),
        ...(allowTrackingWithoutShift !== undefined && { allowTrackingWithoutShift: Boolean(allowTrackingWithoutShift) })
      },
      select: { id: true, username: true, role: true, roleId: true, isActive: true, createdAt: true, fullName: true, employeeCode: true, phone: true, email: true, position: true, department: true, departmentId: true, teamId: true, avatarUrl: true, attendanceMode: true, attendanceExemptNote: true, hideAttendanceMode: true, allowTrackingWithoutShift: true }
    });
    invalidateAuthUserCache(id);

    if (assignedRole ||
        (departmentId !== undefined && (departmentId || null) !== existing.departmentId) ||
        (teamId !== undefined && (teamId || null) !== existing.teamId)) {
      socketService.disconnectUserSockets(existing.organizationId, id);
    }

    const modeChanged = attendanceMode !== undefined && attendanceMode !== existing.attendanceMode;
    const noteChanged = attendanceExemptNote !== undefined && attendanceExemptNote !== existing.attendanceExemptNote;
    if (modeChanged || noteChanged) {
      logAuditEvent({
        req,
        action: 'USER_ATTENDANCE_MODE_CHANGE',
        resourceType: 'User',
        resourceId: id,
        metadata: {
          actor: { id: authUser.id, username: authUser.username || '' },
          ip: req.ip,
          targetUserId: id,
          targetUsername: existing.username,
          changes: {
            attendanceMode: modeChanged ? { old: existing.attendanceMode, new: attendanceMode } : undefined,
            attendanceExemptNote: noteChanged ? { old: existing.attendanceExemptNote, new: attendanceExemptNote } : undefined
          }
        }
      });
    }

    if (assignedRole) {
      logAuditEvent({
        req,
        action: 'USER_ROLE_CHANGE',
        resourceType: 'User',
        resourceId: id,
        metadata: { oldRole: existing.role, newRole: assignedRole.role, oldRoleId: existing.roleId, newRoleId: assignedRole.roleId, username: existing.username, sessionsRevoked: true }
      });
      sendPushNotification(
        id, 
        'Thay đổi chức vụ', 
        `Chức vụ của bạn đã được quản trị viên cập nhật. Vui lòng đăng nhập lại để cập nhật quyền.`
      );
    } else if (departmentId !== undefined && departmentId !== existing.departmentId) {
      sendPushNotification(
        id, 
        'Thay đổi phòng ban', 
        `Bạn đã được chuyển sang phòng ban mới.`
      );
    }

    res.json(sanitizeUserForViewer(user));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const uploadAvatarController = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const { id } = req.params;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const canManage = await authService.canAccessResource(authUser, 'users.manage', 'User', id);
    if (!canManage) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!canManageAccountRole(authUser.role, existing.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const avatarUrl = await uploadAvatarToStorage(file.path, file.filename, file.mimetype);

    await prisma.user.update({
      where: { id },
      data: { avatarUrl }
    });

    res.json({ avatarUrl });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

export const updateTrackingWithoutShift = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    if (authUser.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Chỉ SUPER_ADMIN mới có quyền thay đổi cờ theo dõi vị trí không cần ca' });
    }

    const { id } = req.params;
    const { allowTrackingWithoutShift } = req.body;

    if (typeof allowTrackingWithoutShift !== 'boolean') {
      return res.status(400).json({ error: 'allowTrackingWithoutShift phải là giá trị boolean' });
    }

    const existing = await prisma.user.findUnique({
      where: { id, organizationId: authUser.organizationId }
    });
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { allowTrackingWithoutShift },
      select: {
        id: true,
        username: true,
        fullName: true,
        allowTrackingWithoutShift: true
      }
    });

    invalidateAuthUserCache(id);

    logAuditEvent({
      req,
      action: 'USER_TRACKING_WITHOUT_SHIFT_CHANGE',
      resourceType: 'User',
      resourceId: id,
      metadata: {
        actor: { id: authUser.id, username: authUser.username || '' },
        targetUserId: id,
        targetUsername: existing.username,
        allowTrackingWithoutShift
      }
    });

    res.json(updated);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

