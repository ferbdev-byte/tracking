/**
 * Bank-integration security checks that need NO database and NO network:
 *  - provider secrets are encrypted, bound to their connection, and survive a key rotation;
 *  - source-level guards: the provider is only ever called through one GET-only seam, secrets are never logged or returned.
 * Run: npx tsx tests/bank-security.test.ts
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const k1 = randomBytes(32).toString("base64"), k2 = randomBytes(32).toString("base64");
process.env.BANK_SECRETS_KEY = k1;
// eslint-disable-next-line @typescript-eslint/no-var-requires
const secrets = require("../src/services/bank/secrets");
let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

test("a secret is stored as AES-GCM ciphertext (never the plain text) and round-trips only with its own context", () => {
  const plain = "tok-" + randomBytes(16).toString("hex");
  const enc = secrets.encryptSecret(plain, "conn-A:api");
  assert.match(enc, /^v2:/); assert.ok(!enc.includes(plain));
  assert.equal(secrets.decryptSecret(enc, "conn-A:api"), plain);
  assert.throws(() => secrets.decryptSecret(enc, "conn-B:api"), /hỏng/, "copied into another connection");
  assert.throws(() => secrets.decryptSecret(enc, "conn-A:webhook"), /hỏng/, "copied into another column");
  assert.throws(() => secrets.decryptSecret(enc), /hỏng/, "a bound secret needs its context");
  assert.notEqual(secrets.encryptSecret(plain, "conn-A:api"), enc, "a fresh IV every time");
});
test("tampering with ciphertext, tag or version is detected; older unbound (v1) rows still decrypt", () => {
  const enc = secrets.encryptSecret("abc-secret-123", "c:api");
  const [v, iv, tag, body] = enc.split(":");
  const flip = (s: string) => Buffer.from(s, "base64").map((b, i) => (i === 0 ? b ^ 1 : b)).toString("base64");
  assert.throws(() => secrets.decryptSecret([v, iv, tag, flip(body)].join(":"), "c:api"));
  assert.throws(() => secrets.decryptSecret([v, iv, flip(tag), body].join(":"), "c:api"));
  assert.throws(() => secrets.decryptSecret(["v9", iv, tag, body].join(":"), "c:api"));
  const legacy = secrets.encryptSecret("legacy-secret-123");
  assert.match(legacy, /^v1:/); assert.equal(secrets.decryptSecret(legacy), "legacy-secret-123");
});
test("key rotation: with the old key kept as BANK_SECRETS_KEY_PREVIOUS old rows still read; new writes use the new key; without it they do not", () => {
  const old = secrets.encryptSecret("rotate-me-123456", "c:api");
  process.env.BANK_SECRETS_KEY = k2; process.env.BANK_SECRETS_KEY_PREVIOUS = k1;
  assert.equal(secrets.decryptSecret(old, "c:api"), "rotate-me-123456");
  const fresh = secrets.encryptSecret("new-write-123456", "c:api");
  delete process.env.BANK_SECRETS_KEY_PREVIOUS;
  assert.equal(secrets.decryptSecret(fresh, "c:api"), "new-write-123456", "new writes need only the new key");
  assert.throws(() => secrets.decryptSecret(old, "c:api"), /hỏng|đổi/, "the old key is really gone");
  process.env.BANK_SECRETS_KEY = k1;
});
test("without a valid 32-byte key nothing can be stored, and the keyed account hash differs per key", () => {
  const a = secrets.accountHash("0123456789"); process.env.BANK_SECRETS_KEY = k2; const b = secrets.accountHash("0123456789"); process.env.BANK_SECRETS_KEY = k1;
  assert.notEqual(a, b); assert.equal(secrets.accountHash("0123 456 789"), a, "whitespace is ignored");
  for (const bad of [undefined, "", "short", Buffer.alloc(16).toString("base64")]) { if (bad === undefined) delete process.env.BANK_SECRETS_KEY; else process.env.BANK_SECRETS_KEY = bad; assert.throws(() => secrets.encryptSecret("x"), /BANK_SECRETS_KEY/); assert.equal(secrets.secretsConfigured(), false); }
  process.env.BANK_SECRETS_KEY = k1;
});

// ------------------------------------------------------------------ source-level guards
const dir = join(__dirname, "../src/services/bank");
const files = readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => [f, readFileSync(join(dir, f), "utf8")] as const);
const routes = ["bankIntegration.ts", "bankWebhook.ts"].map((f) => [f, readFileSync(join(__dirname, "../src/routes", f), "utf8")] as const);
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("the provider is reached ONLY through the GET-only helper in providers.ts: no other file calls fetch(), no other HTTP verb is spelled out", () => {
  for (const [f, src] of files) {
    if (f !== "providers.ts") assert.ok(!/\bfetch\s*\(/.test(strip(src)), `${f} calls fetch() directly`);
    assert.ok(!/method\s*:\s*["'`](POST|PUT|PATCH|DELETE)/i.test(strip(src)), `${f} spells a write verb`);
  }
  const p = strip(files.find(([f]) => f === "providers.ts")![1]);
  assert.equal((p.match(/fetchImpl\(/g) ?? []).length, 1, "exactly one place performs the request");
  assert.match(p, /method:\s*"GET"/);
});
test("no log line or thrown message in the bank code can carry a token, secret or ciphertext", () => {
  for (const [f, src] of [...files, ...routes]) {
    for (const m of strip(src).matchAll(/console\.(log|error|warn|info|debug)\(([^;]*)\)/g)) assert.ok(!/token|secret|Enc\b|password/i.test(m[2].replace(/\[BANK\].*failed/, "")), `${f}: ${m[0].slice(0, 80)}`);
  }
  const cron = readFileSync(join(__dirname, "../src/jobs/cron.ts"), "utf8");
  assert.ok(!/console\.\w+\([^;]*apiToken|console\.\w+\([^;]*Secret/i.test(cron));
});
test("a connection listing never selects the encrypted columns: only booleans say whether a token or secret exists", () => {
  const conn = files.find(([f]) => f === "connections.ts")![1];
  const cols = conn.match(/const COLS = `([^`]*)`/)![1];
  assert.ok(!/"apiTokenEnc"[^)]*\)?\s+AS|c\."apiTokenEnc",|c\."webhookSecretEnc",/.test(cols.replace(/\(c\."apiTokenEnc" IS NOT NULL\)|\(c\."webhookSecretEnc" IS NOT NULL\)/g, "")), "COLS must expose only IS NOT NULL booleans");
  assert.match(cols, /\(c\."apiTokenEnc" IS NOT NULL\) AS "hasApiToken"/);
  for (const [f, src] of routes) assert.ok(!/(apiTokenEnc|webhookSecretEnc)/.test(strip(src)), `${f} touches an encrypted column`);
});
test("every secret write is context-bound to its connection (v2): no unbound encryptSecret call remains", () => {
  const conn = files.find(([f]) => f === "connections.ts")![1];
  assert.match(conn, /encryptSecret\(token, `\$\{c\.id\}:api`\)/); assert.match(conn, /encryptSecret\(secret, `\$\{c\.id\}:webhook`\)/);
  assert.ok(!/encryptSecret\([^,)]*\)(?!,)/.test(conn.replace(/encryptSecret\([^)]*`[^)]*\)/g, "")), "an unbound encryptSecret call remains");
});

console.log(`\n${passed} tests passed (bank security)`);
