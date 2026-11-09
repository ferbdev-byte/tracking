import { Request, Response } from 'express';
import { randomInt, randomBytes } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db';
import { verifyFirebaseIdentity } from '../services/FirebaseIdentity';
import { issueAuthSession } from './auth';

const exchangeSchema = z.object({ idToken: z.string().min(50).max(16384) }).strict();
const include = { rbacRole: true, orgDepartment: true, team: true, organization: true } as const;

export async function exchangeMobileIdentity(req: Request, res: Response) {
  if (process.env.SELF_REGISTRATION_ENABLED !== 'true'
    || !process.env.SELF_REGISTRATION_ORGANIZATION_ID || !process.env.SELF_REGISTRATION_ROLE_ID
    || !process.env.FIREBASE_AUTH_PROJECT_ID) {
    return res.status(503).json({ error: 'Đăng ký tài khoản chưa được bật.' });
  }
  const parsed = exchangeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Yêu cầu đăng nhập không hợp lệ.' });
  let identity;
  try { identity = await verifyFirebaseIdentity(parsed.data.idToken); }
  catch { return res.status(401).json({ error: 'Vui lòng xác minh email và đăng nhập lại.' }); }
  const organizationId = process.env.SELF_REGISTRATION_ORGANIZATION_ID;
  try {
    let user = await prisma.user.findUnique({ where: { firebaseUid: identity.uid }, include });
    if (!user) {
      // Email is not an identity key for legacy accounts: never merge payroll or IT access.
      // Exact email ignoring case (Prisma's insensitive `equals` is ILIKE, where `_` and `%` match any character).
      const existing = await prisma.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE LOWER("email") = LOWER(${identity.email}) LIMIT 1`;
      if (existing.length) return res.status(409).json({ error: 'Email đã có tài khoản. Vui lòng dùng tài khoản hiện có và liên hệ IT để liên kết.' });
      const employeeRole = await prisma.role.findFirst({ where: {
        id: process.env.SELF_REGISTRATION_ROLE_ID, name: 'EMPLOYEE', isSystem: true,
        OR: [{ organizationId: null }, { organizationId }]
      } });
      const organization = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true } });
      if (!organization || !employeeRole) return res.status(503).json({ error: 'Đăng ký tài khoản chưa được cấu hình đầy đủ.' });
      const password = await bcrypt.hash(randomBytes(48).toString('hex'), 12);
      for (let attempt = 0; attempt < 5; attempt++) {
        const employeeCode = `NV${randomInt(100000, 1000000)}`;
        if (await prisma.user.findFirst({ where: { employeeCode: { equals: employeeCode, mode: 'insensitive' } }, select: { id: true } })) continue;
        try {
          user = await prisma.user.create({ data: {
            firebaseUid: identity.uid, email: identity.email, fullName: identity.fullName,
            username: employeeCode.toLowerCase(), employeeCode, password,
            role: 'USER', roleId: employeeRole.id, organizationId,
            attendanceMode: 'NORMAL', isActive: true,
          }, include });
          break;
        } catch (error: unknown) {
          if ((error as { code?: string }).code !== 'P2002') throw error;
          user = await prisma.user.findUnique({ where: { firebaseUid: identity.uid }, include });
          if (user) break;
        }
      }
    }
    if (!user) return res.status(503).json({ error: 'Chưa tạo được tài khoản. Vui lòng thử lại.' });
    if (!user.isActive) return res.status(403).json({ error: 'Tài khoản đã bị vô hiệu hóa.' });
    if (user.organizationId !== organizationId) return res.status(403).json({ error: 'Tài khoản không thuộc tổ chức này.' });
    return res.json(await issueAuthSession(user, req.get('X-Device-Label') || req.get('User-Agent')));
  } catch {
    return res.status(500).json({ error: 'Không thể hoàn tất đăng nhập. Vui lòng thử lại.' });
  }
}
