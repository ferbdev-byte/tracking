import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";

/**
 * Provider secrets (webhook signing secret, API token) are stored ENCRYPTED (AES-256-GCM). The key comes from
 * BANK_SECRETS_KEY (32 bytes, base64). Without the key nothing is stored: we never fall back to plain text.
 * Tracking never stores bank passwords or OTPs — those are entered by the account owner on the provider's/bank's side.
 */
export class SecretsUnavailable extends Error {
  constructor() {
    super("Chưa cấu hình khóa mã hóa BANK_SECRETS_KEY nên không thể lưu khóa bí mật của nhà cung cấp.");
  }
}

function key(): Buffer {
  const raw = process.env.BANK_SECRETS_KEY;
  const buf = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (buf.length !== 32) throw new SecretsUnavailable();
  return buf;
}
/**
 * Key rotation: set BANK_SECRETS_KEY to the NEW key and BANK_SECRETS_KEY_PREVIOUS to the old one. Reading falls back to the previous key,
 * writing always uses the new one; once every connection was re-saved (re-activated) the previous key can be removed.
 */
function previousKey(): Buffer | null {
  const raw = process.env.BANK_SECRETS_KEY_PREVIOUS;
  const buf = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  return buf.length === 32 ? buf : null;
}
export const secretsConfigured = () => {
  try {
    key();
    return true;
  } catch {
    return false;
  }
};

/**
 * `context` binds the ciphertext to its owner (e.g. "<connectionId>:api"): AES-GCM authenticates it, so a ciphertext copied into another
 * row (or another column) by someone with database write access fails to decrypt instead of silently pointing that row at someone else's token.
 * Format v2 carries the binding; v1 (older rows, no binding) still decrypts.
 */
export function encryptSecret(plain: string, context?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  if (context) cipher.setAAD(Buffer.from(context, "utf8"));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [context ? "v2" : "v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}
export function decryptSecret(stored: string, context?: string): string {
  const [v, iv, tag, body] = stored.split(":");
  if ((v !== "v1" && v !== "v2") || !iv || !tag || !body) throw new Error("Khóa bí mật bị hỏng.");
  if (v === "v2" && !context) throw new Error("Khóa bí mật bị hỏng.");
  const attempt = (k: Buffer) => {
    const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
    if (v === "v2") decipher.setAAD(Buffer.from(context!, "utf8"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  };
  try {
    return attempt(key());
  } catch (e) {
    const old = previousKey();
    if (!old) throw e instanceof SecretsUnavailable ? e : new Error("Khóa bí mật bị hỏng hoặc khóa mã hóa đã đổi.");
    try {
      return attempt(old);
    } catch {
      throw new Error("Khóa bí mật bị hỏng hoặc khóa mã hóa đã đổi.");
    }
  }
}

/**
 * Keyed hash of a full account number: lets Tracking recognise "the same account" in every webhook without ever storing the
 * number itself. Different key ⇒ different hash, so a database leak does not reveal account numbers.
 */
export function accountHash(accountNumber: string): string {
  return createHmac("sha256", key()).update(`bank-account:${accountNumber.replace(/\s+/g, "")}`).digest("hex");
}
