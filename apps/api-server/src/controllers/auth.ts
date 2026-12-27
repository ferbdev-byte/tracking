import { randomUUID } from 'crypto';
import { resolveAuthSession } from '../services/AuthSessions';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { prisma } from '../db';
import * as bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AuthorizedRequest } from '../middleware/authorization';
import { loginSchema, changePasswordSchema } from '../utils/validation';
import { isDeveloper } from '../utils/developerAccess';
import { gpsCollectionPaused } from '../services/DeveloperGpsPrivacy';
import { sanitizeUserForViewer } from '../utils/sanitizeUser';
import { logAuditEvent } from '../utils/auditLogger';
import { roleCode } from '../utils/roleCode';
import { checkLoginCode, TOTP_MUST_KEEP } from './twoFactor';

type SessionUser = Prisma.UserGetPayload<{ include: { rbacRole: true; orgDepartment: true; team: true; organization: true } }>;
export async function issueAuthSession(user: SessionUser, deviceLabel?: string) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('SESSION_NOT_CONFIGURED');
    }

    const effectiveRole = roleCode(user);

    const token = jwt.sign(
      { userId: user.id, role: effectiveRole, username: user.username },
      secret,
      { algorithm: 'HS256', expiresIn: '365d', jwtid: randomUUID() }
    );

    const claims = jwt.decode(token) as { exp: number };
    await resolveAuthSession(token, user, claims.exp, deviceLabel);

    const userPayload = sanitizeUserForViewer({ 
      id: user.id, 
      username: user.username, 
      fullName: user.fullName,
      role: effectiveRole,
      isDeveloper: isDeveloper({ id: user.id, role: effectiveRole, username: user.username }),
      gpsCollectionPaused: await gpsCollectionPaused(user.organizationId, user.id),
      position: user.position,
      employeeCode: user.employeeCode,
      avatarUrl: user.avatarUrl,
      organizationId: user.organizationId,
      organizationName: user.organization?.name || null,
      departmentId: user.departmentId,
      departmentName: user.orgDepartment?.name || user.department || null,
      teamId: user.teamId,
      teamName: user.team?.name || null,
      attendanceMode: user.attendanceMode || 'NORMAL',
      attendanceExemptNote: user.attendanceExemptNote || null,
      hideAttendanceMode: user.hideAttendanceMode,
      allowTrackingWithoutShift: user.allowTrackingWithoutShift ?? false
    });

    return {
      token,
      user: userPayload
    };
}

export const login = async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid username or password' });
  }
  const { username, password, totpCode } = parsed.data;
  try {
    // Exact match ignoring case. Prisma sends `equals` + `mode: 'insensitive'` as ILIKE, where `_`, `%` and `\`
    // are pattern characters (so `sa_x` also matched `SABX`). Login happens before any organisation is known, so
    // this looks across organisations, as before; an identifier that fits more than one account is refused.
    const matches = await prisma.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "User"
      WHERE LOWER("username") = LOWER(${username}) OR LOWER("employeeCode") = LOWER(${username})
      LIMIT 2`;
    const user = matches.length === 1 ? await prisma.user.findUnique({
      where: { id: matches[0].id },
      include: {
        rbacRole: true,
        orgDepartment: true,
        team: true,
        organization: true
      }
    }) : null;
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account has been disabled. Please contact your administrator.' });
    }

    let isValid = false;
    if (user.password.startsWith('$2')) {
      isValid = await bcrypt.compare(password, user.password);
    } else {
      isValid = (password === user.password);
      if (isValid) {
        // Upgrade legacy/plaintext password to bcrypt hash
        const upgraded = await bcrypt.hash(password, 10);
        await prisma.user.update({ where: { id: user.id }, data: { password: upgraded } }).catch(() => {});
      }
    }

    const device = (req.get('X-Device-Label') || req.get('User-Agent') || '').slice(0, 120);
    const actor = { id: user.id, organizationId: user.organizationId };
    if (!isValid) {
      logAuditEvent({ req, actor, action: 'AUTH_LOGIN_FAILED', resourceType: 'User', resourceId: user.id, metadata: { device } });
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Mã hai lớp: chỉ người đã tự bật mới phải nhập. Chưa bật thì vào như cũ (SUPER_ADMIN, ACCOUNTANT được nhắc trên web).
    const second = await checkLoginCode(user.id, totpCode);
    if (second === 'required') {
      return res.status(401).json({ error: 'Nhập mã 6 số trong ứng dụng xác thực.', code: 'TOTP_REQUIRED' });
    }
    if (second === 'invalid') {
      logAuditEvent({ req, actor, action: 'AUTH_TOTP_FAILED', resourceType: 'User', resourceId: user.id, metadata: { device } });
      return res.status(401).json({ error: 'Mã chưa đúng hoặc đã dùng. Nhập mã mới trong ứng dụng.', code: 'TOTP_INVALID' });
    }

    const session = await issueAuthSession(user, req.get('X-Device-Label') || req.get('User-Agent'));
    logAuditEvent({ req, actor, action: 'AUTH_LOGIN', resourceType: 'User', resourceId: user.id, metadata: { device, ...(second === 'off' ? {} : { totp: second }) } });
    res.json(second === 'off' && TOTP_MUST_KEEP.has(roleCode(user)) ? { ...session, totpReminder: true } : session);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const getMe = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // B255: the account, the names of its role, department, team and company, and its GPS pause state are read at once (one
    // round trip; `include` read the four relations one after another). Each name comes from the relation the account points to.
    const ofThisUser = { users: { some: { id: authUser.id } } };
    const [user, rbacRole, orgDepartment, team, organization, paused] = await Promise.all([
      prisma.user.findUnique({ where: { id: authUser.id } }),
      prisma.role.findFirst({ where: ofThisUser, select: { name: true } }),
      prisma.department.findFirst({ where: ofThisUser, select: { name: true } }),
      prisma.team.findFirst({ where: ofThisUser, select: { name: true } }),
      prisma.organization.findFirst({ where: ofThisUser, select: { name: true } }),
      gpsCollectionPaused(authUser.organizationId, authUser.id),
    ]);

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: User not found' });
    }

    const effectiveRole = roleCode({ role: user.role, rbacRole });

    const userPayload = sanitizeUserForViewer({
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: effectiveRole,
      isDeveloper: isDeveloper({ id: user.id, role: effectiveRole, username: user.username }),
      gpsCollectionPaused: paused,
      position: user.position,
      employeeCode: user.employeeCode,
      organizationId: user.organizationId,
      organizationName: organization?.name || null,
      departmentId: user.departmentId,
      departmentName: orgDepartment?.name || user.department || null,
      teamId: user.teamId,
      teamName: team?.name || null,
      attendanceMode: user.attendanceMode || 'NORMAL',
      attendanceExemptNote: user.attendanceExemptNote || null,
      hideAttendanceMode: user.hideAttendanceMode,
      allowTrackingWithoutShift: user.allowTrackingWithoutShift ?? false
    });

    res.json({ 
      user: userPayload 
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateProfile = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser;
    if (!authUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { fullName, email, phone, avatarUrl } = req.body;
    
    // Create an object to hold the fields we want to update
    const updateData: any = {};
    if (fullName !== undefined) {
      if (typeof fullName !== 'string') return res.status(400).json({ error: 'fullName phải là chuỗi' });
      const trimmed = fullName.trim();
      if (trimmed.length > 100) return res.status(400).json({ error: 'fullName tối đa 100 ký tự' });
      updateData.fullName = trimmed;
    }
    if (email !== undefined) updateData.email = email;
    if (phone !== undefined) {
      if (typeof phone !== 'string') return res.status(400).json({ error: 'phone phải là chuỗi' });
      const trimmed = phone.trim();
      if (trimmed.length > 100) return res.status(400).json({ error: 'phone tối đa 100 ký tự' });
      updateData.phone = trimmed;
    }
    if (avatarUrl !== undefined) updateData.avatarUrl = avatarUrl;

    const updatedUser = await prisma.user.update({
      where: { id: authUser.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        phone: true,
        avatarUrl: true,
        role: true,
        position: true,
        employeeCode: true
      }
    });

    res.json({ message: 'Cập nhật hồ sơ thành công', user: updatedUser });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Lỗi máy chủ khi cập nhật hồ sơ' });
  }
};

import { uploadAvatarToStorage } from '../utils/storage';

export const uploadMyAvatar = async (req: AuthorizedRequest, res: Response) => {
  try {
    const authUser = req.authUser!;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const avatarUrl = await uploadAvatarToStorage(file.path, file.filename, file.mimetype);

    await prisma.user.update({
      where: { id: authUser.id },
      data: { avatarUrl }
    });

    res.json({ avatarUrl });
  } catch (error: any) {
    console.error('Error uploading avatar:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

export { savePushToken, removePushToken } from './pushTokens';

const passwordChangeRateLimit = new Map<string, { count: number, resetAt: number }>();

export const changePassword = async (req: AuthorizedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Thiếu thông tin mật khẩu' });
    }
    const { currentPassword, newPassword } = parsed.data;

    if (newPassword === currentPassword) {
      return res.status(400).json({ error: 'Mật khẩu mới phải khác mật khẩu hiện tại' });
    }

    const now = Date.now();
    const limit = passwordChangeRateLimit.get(userId);
    if (limit && now < limit.resetAt) {
      if (limit.count >= 5) {
        return res.status(429).json({ error: 'Vượt quá số lần thử. Vui lòng thử lại sau 10 phút.' });
      }
    } else {
      passwordChangeRateLimit.set(userId, { count: 0, resetAt: now + 10 * 60 * 1000 });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    let isOldPasswordValid = false;
    if (user.password.startsWith('$2')) {
      isOldPasswordValid = await bcrypt.compare(currentPassword, user.password);
    } else {
      isOldPasswordValid = (currentPassword === user.password);
    }

    if (!isOldPasswordValid) {
      const l = passwordChangeRateLimit.get(userId)!;
      l.count++;
      return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng' });
    }

    const upgraded = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: upgraded }
    });

    passwordChangeRateLimit.delete(userId);

    res.json({ message: 'Đổi mật khẩu thành công' });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
