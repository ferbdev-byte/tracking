'use strict';
/**
 * Database target guard for Prisma schema/migration commands run from a developer machine.
 *
 * Root cause it fixes: `prisma db push` read DIRECT_URL from `.env` (production) because only
 * DATABASE_URL had been exported. A command that can change a schema must therefore:
 *   1. receive EVERY URL the schema uses explicitly (no silent `.env` fallback),
 *   2. point only at a database that is positively identified as a local/dev/test target,
 *   3. refuse when the target is unknown, remote and not allow-listed, or a known production ref.
 *
 * Pure functions only (no I/O, no logging of secrets) so they can be unit-tested.
 */

// Production project refs are never valid targets. Extra refs can be added with PROD_PROJECT_REFS.
const KNOWN_PRODUCTION_REFS = ['xeetniywuqndwmuprvck'];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
// A local database must also look like a throw-away one: this keeps a developer's real local DB safe.
const SAFE_DB_NAME = /(^|_)(test|p0test|sandbox|scratch|dev_tmp|tmp)(_|$|[0-9])/i;

const DB_COMMANDS = new Set(['db push', 'db execute', 'migrate dev', 'migrate deploy', 'migrate reset', 'migrate diff', 'migrate status', 'migrate resolve', 'studio']);
const OFFLINE_COMMANDS = new Set(['generate', 'validate', 'format', 'version', '--version', '-v']);

function mask(url) {
  try {
    const u = new URL(url);
    const user = u.username ? `${decodeURIComponent(u.username).split('.')[0]}${u.username.includes('.') ? '.<ref>' : ''}:***@` : '';
    return `${u.protocol}//${user}${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return '<không đọc được URL>';
  }
}

function parse(url) {
  try {
    const u = new URL(url);
    const user = decodeURIComponent(u.username || '');
    const ref = user.startsWith('postgres.') ? user.slice('postgres.'.length) : (/^db\.([a-z0-9]+)\.supabase\.co$/.exec(u.hostname) || [])[1] || null;
    return { host: u.hostname.toLowerCase(), port: u.port || '5432', database: (u.pathname || '').replace(/^\//, '').split('?')[0], ref, protocol: u.protocol };
  } catch {
    return null;
  }
}

/** Names of env vars the Prisma schema reads, e.g. ['DATABASE_URL', 'DIRECT_URL']. */
function schemaEnvNames(schemaText) {
  const names = new Set();
  for (const m of schemaText.matchAll(/env\(\s*"([A-Z0-9_]+)"\s*\)/g)) names.add(m[1]);
  return [...names];
}

function productionRefs(env) {
  return new Set([...KNOWN_PRODUCTION_REFS, ...String(env.PROD_PROJECT_REFS || '').split(',').map((s) => s.trim()).filter(Boolean)]);
}

/** Classify one URL: { ok, reason, kind }. Never returns the raw URL. */
function classify(name, url, env) {
  const t = parse(url);
  if (!url || !t || !t.host || !t.database) return { ok: false, kind: 'unknown', reason: `${name}: không xác định được máy chủ/CSDL đích` };
  if (t.ref && productionRefs(env).has(t.ref)) return { ok: false, kind: 'production', reason: `${name}: trỏ tới project PRODUCTION (${t.ref.slice(0, 6)}…) — bị cấm` };
  if (/supabase\.(co|com)$/.test(t.host) || t.host.includes('pooler.supabase')) {
    const allowed = String(env.SAFE_PRISMA_ALLOWED_REFS || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (t.ref && allowed.includes(t.ref)) return { ok: true, kind: 'allowlisted-remote', reason: `${name}: project ${t.ref.slice(0, 6)}… nằm trong SAFE_PRISMA_ALLOWED_REFS` };
    return { ok: false, kind: 'remote', reason: `${name}: máy chủ Supabase từ xa chưa được cho phép (đặt SAFE_PRISMA_ALLOWED_REFS cho project staging đã được xác nhận)` };
  }
  if (!LOCAL_HOSTS.has(t.host)) return { ok: false, kind: 'remote', reason: `${name}: máy chủ ${t.host} không phải localhost` };
  const extra = String(env.SAFE_PRISMA_ALLOW_DATABASES || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!SAFE_DB_NAME.test(t.database) && !extra.includes(t.database)) {
    return { ok: false, kind: 'local-unrecognised', reason: `${name}: CSDL cục bộ '${t.database}' không phải CSDL thử/tạm (tên cần chứa test, p0test, sandbox, scratch…; hoặc liệt kê rõ trong SAFE_PRISMA_ALLOW_DATABASES)` };
  }
  return { ok: true, kind: 'local-test', reason: `${name}: CSDL cục bộ '${t.database}'` };
}

/** Identify the prisma sub-command, e.g. ['db','push'] -> 'db push'. */
function commandKey(args) {
  const positional = args.filter((a) => !a.startsWith('-'));
  const two = positional.slice(0, 2).join(' ');
  if (DB_COMMANDS.has(two)) return { key: two, touchesDb: true };
  if (DB_COMMANDS.has(positional[0] || '')) return { key: positional[0], touchesDb: true };
  const first = positional[0] || args[0] || '';
  if (OFFLINE_COMMANDS.has(first)) return { key: first, touchesDb: false };
  return { key: two || first, touchesDb: null }; // null = unknown command
}

/**
 * @returns {{ allowed: boolean, reasons: string[], targets: Array<{name:string, masked:string, kind:string}> }}
 */
function evaluate({ args, env, schemaText }) {
  const reasons = [];
  const targets = [];
  const cmd = commandKey(args);
  if (cmd.touchesDb === null) {
    return { allowed: false, reasons: [`Lệnh prisma '${cmd.key || '(trống)'}' không nằm trong danh sách được phép`], targets };
  }
  if (!cmd.touchesDb) return { allowed: true, reasons: ['Lệnh không chạm CSDL'], targets };

  const names = new Set(schemaEnvNames(schemaText));
  if (['migrate dev', 'migrate diff', 'migrate reset'].includes(cmd.key)) names.add('SHADOW_DATABASE_URL');
  const urls = {};
  for (const name of names) {
    const value = env[name];
    if (!value || !String(value).trim()) {
      // SHADOW_DATABASE_URL is optional for Prisma, but if the schema/command uses it it must be explicit.
      reasons.push(`${name}: chưa được cấp trực tiếp từ môi trường. Prisma sẽ lặng lẽ đọc nó từ file .env (có thể là production). Hãy đặt biến này tới đúng CSDL thử.`);
      continue;
    }
    urls[name] = String(value);
  }
  for (const [name, value] of Object.entries(urls)) {
    const c = classify(name, value, env);
    targets.push({ name, masked: mask(value), kind: c.kind });
    if (!c.ok) reasons.push(c.reason);
  }
  const main = parse(urls.DATABASE_URL || '');
  const direct = parse(urls.DIRECT_URL || '');
  if (main && direct && (main.host !== direct.host || main.port !== direct.port || main.database !== direct.database)) {
    reasons.push('DATABASE_URL và DIRECT_URL trỏ tới hai đích khác nhau — dễ ghi nhầm vào đích không định trước');
  }
  return { allowed: reasons.length === 0, reasons, targets };
}

module.exports = { evaluate, classify, mask, parse, schemaEnvNames, commandKey, KNOWN_PRODUCTION_REFS };
