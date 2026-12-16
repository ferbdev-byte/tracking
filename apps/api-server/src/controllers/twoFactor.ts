/**
 * B116 GĐ3 việc 4: mã hai lớp (TOTP, ứng dụng xác thực trên điện thoại) khi đăng nhập bằng mật khẩu.
 * Mỗi người tự bật; không ai bị bật hộ. SUPER_ADMIN và ACCOUNTANT đã bật thì không tự tắt được (chưa bật chỉ được nhắc).
 * Bí mật nằm ở bảng "UserTotp" (đã mã hoá, xem utils/totp.ts), đọc ghi bằng SQL để dòng User không bao giờ mang theo nó.
 */
import { Response } from 'express';
import * as bcrypt from 'bcryptjs';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import { logAuditEvent } from '../utils/auditLogger';
import { groupKey, hashRecovery, newRecoveryCodes, newSecret, openSecret, otpauthUri, sealSecret, verifyTotp } from '../utils/totp';

/** Vai phải giữ mã hai lớp sau khi đã tự bật. */
export const TOTP_MUST_KEEP = new Set(['SUPER_ADMIN', 'ACCOUNTANT']);
const PENDING_MS = 15 * 60 * 1000;

type TotpRow = { secret: string | null; pendingSecret: string | null; pendingAt: Date | null; enabledAt: Date | null; lastStep: number | null; recovery: string[] };

async function readRow(userId: string): Promise<TotpRow | null> {
  const rows = await prisma.$queryRaw<TotpRow[]>`
    SELECT "secret", "pendingSecret", "pendingAt", "enabledAt", "lastStep", "recovery" FROM "UserTotp" WHERE "userId" = ${userId}`;
  return rows[0] ?? null;
}

/** Mã 6 số từ ứng dụng; đúng thì ghi bước thời gian lại để mã đó không dùng lần hai. */
async function useAppCode(userId: string, row: TotpRow, code: string): Promise<boolean> {
  const secret = row.secret ? openSecret(row.secret) : null;
  if (!secret) return false;
  const step = verifyTotp(secret, code, Date.now(), row.lastStep);
  if (step === null) return false;
  // Hai lần gửi cùng một mã cùng lúc: chỉ một lần ghi được bước mới.
  const n = await prisma.$executeRaw`
    UPDATE "UserTotp" SET "lastStep" = ${step}, "updatedAt" = NOW()
    WHERE "userId" = ${userId} AND ("lastStep" IS NULL OR "lastStep" < ${step})`;
  return n === 1;
}

async function useRecoveryCode(userId: string, row: TotpRow, code: string): Promise<boolean> {
  const h = hashRecovery(code);
  if (!row.recovery.includes(h)) return false;
  const n = await prisma.$executeRaw`
    UPDATE "UserTotp" SET "recovery" = array_remove("recovery", ${h}), "updatedAt" = NOW()
    WHERE "userId" = ${userId} AND ${h} = ANY("recovery")`;
  return n === 1;
}

/**
 * Gọi trong /auth/login sau khi mật khẩu đúng. 'off': người này chưa bật. 'required': đã bật mà chưa gửi mã.
 * 'ok' / 'recovery': mã ứng dụng hay mã khôi phục đúng (mã khôi phục bị xoá ngay). 'invalid': sai hay đã dùng.
 */
export async function checkLoginCode(userId: string, code: string | undefined): Promise<'off' | 'required' | 'ok' | 'recovery' | 'invalid'> {
  const row = await readRow(userId);
  if (!row?.enabledAt) return 'off';
  const c = (code || '').trim();
  if (!c) return 'required';
  if (/^\d{6}$/.test(c)) return (await useAppCode(userId, row, c)) ? 'ok' : 'invalid';
  return (await useRecoveryCode(userId, row, c)) ? 'recovery' : 'invalid';
}

const codeOf = (body: any) => (typeof body?.code === 'string' ? body.code.trim() : '');

/** Hỏi lại mật khẩu trước việc đổi khoá hay gỡ mã: một phiên bị lộ không đủ để chiếm tài khoản. */
async function passwordOk(userId: string, body: any): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  const pw = typeof body?.password === 'string' ? body.password : '';
  return !!user?.password.startsWith('$2') && (await bcrypt.compare(pw, user.password));
}

/** Màn Cài đặt › Bảo mật: đã bật chưa, vai có buộc giữ không, còn mấy mã khôi phục. */
export const getTwoFactor = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  try {
    const row = await readRow(me.id);
    res.json({ enabled: !!row?.enabledAt, mustKeep: TOTP_MUST_KEEP.has(me.role), recoveryLeft: row?.enabledAt ? row.recovery.length : 0 });
  } catch {
    res.status(500).json({ error: 'Chưa đọc được trạng thái mã hai lớp. Thử lại sau.' });
  }
};

/**
 * Bước 1: tạo khoá chờ (cần mật khẩu). Chưa đổi gì cho tới khi người dùng nhập đúng một mã ở bước 2.
 * Đã bật mà đổi điện thoại: cần thêm mã cũ hay một mã khôi phục; mã hai lớp vẫn bật suốt lúc đổi.
 */
export const setupTwoFactor = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  try {
    if (!(await passwordOk(me.id, req.body))) return res.status(400).json({ error: 'Mật khẩu chưa đúng.' });
    const row = await readRow(me.id);
    if (row?.enabledAt) {
      const r = await checkLoginCode(me.id, codeOf(req.body));
      if (r !== 'ok' && r !== 'recovery') return res.status(400).json({ error: 'Đổi điện thoại: nhập mã 6 số cũ hoặc một mã khôi phục.' });
    }
    const user = await prisma.user.findUnique({ where: { id: me.id }, select: { username: true, organization: { select: { name: true } } } });
    const key = newSecret();
    const sealed = sealSecret(key);
    await prisma.$executeRaw`
      INSERT INTO "UserTotp" ("userId", "organizationId", "pendingSecret", "pendingAt", "updatedAt")
      VALUES (${me.id}, ${me.organizationId}, ${sealed}, NOW(), NOW())
      ON CONFLICT ("userId") DO UPDATE SET "pendingSecret" = EXCLUDED."pendingSecret", "pendingAt" = NOW(), "updatedAt" = NOW()`;
    res.json({ key: groupKey(key), uri: otpauthUri(key, user?.username || me.id, user?.organization?.name || 'Web admin') });
  } catch {
    res.status(500).json({ error: 'Chưa tạo được khoá. Thử lại sau.' });
  }
};

/** Bước 2: nhập mã đầu tiên từ ứng dụng. Đúng thì bật và trả 8 mã khôi phục, chỉ một lần này. */
export const enableTwoFactor = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  try {
    const row = await readRow(me.id);
    const fresh = row?.pendingSecret && row.pendingAt && Date.now() - new Date(row.pendingAt).getTime() < PENDING_MS;
    const secret = fresh ? openSecret(row!.pendingSecret!) : null;
    if (!secret) return res.status(400).json({ error: 'Khoá đã hết hạn. Bấm "Bật mã hai lớp" để lấy khoá mới.' });
    const step = verifyTotp(secret, codeOf(req.body), Date.now());
    if (step === null) return res.status(400).json({ error: 'Mã chưa đúng. Nhập 6 số đang hiện trong ứng dụng.' });
    const { codes, hashes } = newRecoveryCodes();
    const n = await prisma.$executeRaw`
      UPDATE "UserTotp" SET "secret" = "pendingSecret", "pendingSecret" = NULL, "pendingAt" = NULL, "enabledAt" = COALESCE("enabledAt", NOW()),
        "lastStep" = ${step}, "recovery" = ${hashes}::text[], "updatedAt" = NOW()
      WHERE "userId" = ${me.id} AND "pendingSecret" = ${row!.pendingSecret}`;
    if (n !== 1) return res.status(409).json({ error: 'Khoá vừa đổi. Bấm "Bật mã hai lớp" lại.' });
    logAuditEvent({ req, action: 'AUTH_TOTP_ENABLE', resourceType: 'User', resourceId: me.id, metadata: { rekey: !!row?.enabledAt } });
    res.json({ enabled: true, recoveryCodes: codes });
  } catch {
    res.status(500).json({ error: 'Chưa bật được. Thử lại sau.' });
  }
};

/** Tắt: cần mật khẩu và một mã đúng. SUPER_ADMIN, ACCOUNTANT không tự tắt được. */
export const disableTwoFactor = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  if (TOTP_MUST_KEEP.has(me.role)) return res.status(403).json({ error: 'Vai của bạn phải giữ mã hai lớp. Mất điện thoại thì dùng mã khôi phục.' });
  try {
    if (!(await passwordOk(me.id, req.body))) return res.status(400).json({ error: 'Mật khẩu chưa đúng.' });
    const result = await checkLoginCode(me.id, codeOf(req.body));
    if (result === 'off') return res.status(409).json({ error: 'Mã hai lớp chưa bật.' });
    if (result !== 'ok' && result !== 'recovery') return res.status(400).json({ error: 'Mã chưa đúng.' });
    await prisma.$executeRaw`DELETE FROM "UserTotp" WHERE "userId" = ${me.id}`;
    logAuditEvent({ req, action: 'AUTH_TOTP_DISABLE', resourceType: 'User', resourceId: me.id });
    res.json({ enabled: false });
  } catch {
    res.status(500).json({ error: 'Chưa tắt được. Thử lại sau.' });
  }
};

/** Lấy bộ mã khôi phục mới (bộ cũ hết dùng được). Cần một mã 6 số đúng hay một mã khôi phục còn lại. */
export const renewRecoveryCodes = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  try {
    const row = await readRow(me.id);
    if (!row?.enabledAt) return res.status(409).json({ error: 'Mã hai lớp chưa bật.' });
    const r = await checkLoginCode(me.id, codeOf(req.body));
    if (r !== 'ok' && r !== 'recovery') return res.status(400).json({ error: 'Mã chưa đúng. Nhập 6 số trong ứng dụng hoặc một mã khôi phục.' });
    const { codes, hashes } = newRecoveryCodes();
    await prisma.$executeRaw`UPDATE "UserTotp" SET "recovery" = ${hashes}::text[], "updatedAt" = NOW() WHERE "userId" = ${me.id}`;
    logAuditEvent({ req, action: 'AUTH_TOTP_RECOVERY_RENEW', resourceType: 'User', resourceId: me.id });
    res.json({ recoveryCodes: codes });
  } catch {
    res.status(500).json({ error: 'Chưa tạo được mã mới. Thử lại sau.' });
  }
};

/** SUPER_ADMIN gỡ mã hai lớp cho người khác cùng công ty khi họ mất cả điện thoại lẫn mã khôi phục. Có ghi nhật ký. */
export const resetTwoFactor = async (req: AuthorizedRequest, res: Response) => {
  const me = req.authUser!;
  if (me.role !== 'SUPER_ADMIN') return res.status(403).json({ error: 'Chỉ Quản trị cao nhất gỡ được mã hai lớp của người khác.' });
  const userId = String(req.params.userId || '');
  if (!userId || userId === me.id) return res.status(400).json({ error: 'Không gỡ mã hai lớp của chính mình ở đây.' });
  try {
    if (!(await passwordOk(me.id, req.body))) return res.status(400).json({ error: 'Mật khẩu chưa đúng.' });
    const n = await prisma.$executeRaw`DELETE FROM "UserTotp" WHERE "userId" = ${userId} AND "organizationId" = ${me.organizationId}`;
    if (n !== 1) return res.status(404).json({ error: 'Người này chưa bật mã hai lớp.' });
    logAuditEvent({ req, action: 'AUTH_TOTP_RESET', resourceType: 'User', resourceId: userId });
    res.json({ enabled: false });
  } catch {
    res.status(500).json({ error: 'Chưa gỡ được. Thử lại sau.' });
  }
};
