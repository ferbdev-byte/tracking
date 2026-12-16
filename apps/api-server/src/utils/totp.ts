/**
 * B116 GĐ3 việc 4: mã hai lớp bằng ứng dụng xác thực (TOTP, RFC 6238: SHA-1, 6 số, bước 30 giây), chỉ dùng crypto của Node.
 * Bí mật lưu mã hoá AES-256-GCM, khoá suy từ JWT_SECRET (đổi JWT_SECRET thì bí mật cũ không giải được: người dùng vào bằng mã
 * khôi phục rồi đặt lại). Mã khôi phục lưu dạng băm SHA-256 (mã ngẫu nhiên 10 ký tự, đủ dài nên không cần bcrypt).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP_SECONDS = 30;

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', secret).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 10 ** digits).padStart(digits, '0');
}

export const stepAt = (ms: number) => Math.floor(ms / 1000 / STEP_SECONDS);

/** Bước thời gian khớp với mã (cho lệch một bước mỗi phía vì đồng hồ điện thoại), hay null. Bước <= lastStep bị từ chối (mã đã dùng). */
export function verifyTotp(secret: Buffer, code: string, nowMs: number, lastStep: number | null = null): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepAt(nowMs);
  for (const step of [now - 1, now, now + 1]) {
    if (lastStep !== null && step <= lastStep) continue;
    if (timingSafeEqual(Buffer.from(hotp(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

export const newSecret = () => base32Encode(randomBytes(20));

/** Chữ để nhập tay vào ứng dụng xác thực: nhóm 4 ký tự cho dễ đọc. */
export const groupKey = (key: string) => key.replace(/(.{4})/g, '$1 ').trim();

export function otpauthUri(key: string, account: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${key}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`;
}

function cryptoKey(): Buffer {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('SESSION_NOT_CONFIGURED');
  return createHash('sha256').update('totp-secret:' + s).digest();
}

export function sealSecret(key: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cryptoKey(), iv);
  const body = Buffer.concat([c.update(key, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), body.toString('base64')].join(':');
}

export function openSecret(sealed: string): Buffer | null {
  try {
    const [v, iv, tag, body] = sealed.split(':');
    if (v !== 'v1') return null;
    const d = createDecipheriv('aes-256-gcm', cryptoKey(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return base32Decode(Buffer.concat([d.update(Buffer.from(body, 'base64')), d.final()]).toString('utf8'));
  } catch {
    return null;
  }
}

const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // không có 0/O, 1/I: dễ đọc khi chép tay
export const normalizeRecovery = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashRecovery = (code: string) => createHash('sha256').update('totp-recovery:' + normalizeRecovery(code)).digest('hex');

/** 8 mã khôi phục dạng XXXXX-XXXXX; trả cả mã (cho người dùng chép một lần) và băm (để lưu). */
export function newRecoveryCodes(n = 8): { codes: string[]; hashes: string[] } {
  const codes = Array.from({ length: n }, () => {
    const b = randomBytes(10);
    const s = Array.from(b, (x) => RECOVERY_ALPHABET[x % RECOVERY_ALPHABET.length]).join('');
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
  return { codes, hashes: codes.map(hashRecovery) };
}
