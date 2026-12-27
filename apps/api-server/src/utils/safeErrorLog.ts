/**
 * One server-log line for an unexpected failure behind the money APIs (accounting, bank integration), so a 503 the
 * user sees ("Chưa xác nhận xử lý…") can be diagnosed from the Render log. Expected business errors are not logged.
 *
 * Whitelist only: the route PATTERN (never the real URL, its ids or its query string), the error class, the Prisma and
 * Postgres codes, database object names that Postgres quotes after "constraint/relation/column/table/index", and the
 * code location (file:line) from the stack. Nothing is read from the request (headers, cookies, body, query) and no
 * free text of the error message is written, because that text can quote row values (names, account numbers, contents).
 */
const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const CODE = /^[A-Za-z0-9_]{1,24}$/; // P2010, 23505, 40P01, ECONNRESET

/** Database object names quoted by Postgres, e.g. constraint "AccountingBankTransaction_class_chk". */
export function dbObjects(message: unknown): string[] {
  const found = new Set<string>();
  for (const m of String(message ?? "").matchAll(/\b(constraint|relation|column|table|index) \\?"([^"\\]{1,63})\\?"/gi))
    if (IDENT.test(m[2])) found.add(`${m[1].toLowerCase()}:${m[2]}`);
  return [...found].slice(0, 4);
}

/** First frame in our own code (src/ or dist/), as a relative file:line. The Prisma middleware in db.ts is passed over like
 * node_modules: it sits in every query's stack, and the line wanted is the code that sent the query. */
export function codeLocation(stack: unknown): string | null {
  for (const line of String(stack ?? "").split("\n").slice(1)) {
    if (/node_modules|[\\/](?:src|dist)[\\/]db\.[jt]s:/.test(line)) continue;
    const m = line.match(/[\\/](?:src|dist)[\\/]([A-Za-z0-9_./\\-]{1,160}\.[jt]s):(\d{1,6}):\d{1,6}/);
    if (m) return `${m[1].replace(/\\/g, "/")}:${m[2]}`;
  }
  return null;
}

type RouteInfo = { method?: string; baseUrl?: string; route?: { path?: unknown }; originalUrl?: string; url?: string };

/** Lowercase words such as "api", "accounting", "bank-integration", plus version tags such as "v1". */
const STATIC_SEGMENT = /^(?:[a-z][a-z-]{0,39}|v\d{1,2})$/;

/**
 * A route label safe to log: the Express route PATTERN (e.g. /api/v1/accounting/entries/:id/payments) when a route
 * matched. Otherwise the path with the query string dropped and every segment that is not a plain lowercase word
 * (ids, numbers, names, tokens, file keys) replaced by ":param".
 */
export function safeRouteLabel(req: RouteInfo): string {
  const base = typeof req.baseUrl === "string" && /^[A-Za-z0-9/_-]{0,80}$/.test(req.baseUrl) ? req.baseUrl : "";
  const pattern = req.route?.path;
  if (typeof pattern === "string" && /^[A-Za-z0-9/:_*.-]{1,120}$/.test(pattern)) return base + pattern;
  const segments = String(req.originalUrl ?? req.url ?? "").split(/[?#]/)[0].split("/").filter(Boolean);
  const shown = segments.slice(0, 12).map((s) => (STATIC_SEGMENT.test(s) ? s : ":param"));
  return "/" + shown.join("/") + (segments.length > 12 ? "/…" : "");
}

export function unexpectedErrorLine(scope: string, req: RouteInfo, error: any): string {
  const method = /^[A-Z]{3,7}$/.test(String(req.method)) ? req.method : "?";
  const isObject = typeof error === "object" && error !== null;
  const parts = [`name=${isObject && IDENT.test(String(error.name)) ? error.name : typeof error}`];
  // a plain Error has no code/meta: String(undefined) would pass CODE, and error.meta.code would throw inside the catch handler
  if (isObject && error.code != null && CODE.test(String(error.code))) parts.push(`code=${error.code}`);
  if (isObject && error.meta?.code != null && CODE.test(String(error.meta.code))) parts.push(`db=${error.meta.code}`);
  const objects = isObject ? dbObjects(error.message) : [];
  if (objects.length) parts.push(`objects=${objects.join(",")}`);
  const at = isObject ? codeLocation(error.stack) : null;
  if (at) parts.push(`at=${at}`);
  return `[${scope}] ${method} ${safeRouteLabel(req)} failed: ${parts.join(" ")}`;
}

/** The per-request access line: time, method, safe route label, status, duration. */
export function requestLine(req: RouteInfo, statusCode: number, durationMs: number, at: Date = new Date()): string {
  const method = /^[A-Z]{3,7}$/.test(String(req.method)) ? req.method : "?";
  return `[${at.toISOString()}] ${method} ${safeRouteLabel(req)} ${statusCode} - ${durationMs}ms`;
}

export function logUnexpected(scope: string, req: RouteInfo, error: any): void {
  console.error(unexpectedErrorLine(scope, req, error));
}
