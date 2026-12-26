import { Router, type Response } from "express";
import rateLimit from "express-rate-limit";
import { createHash, timingSafeEqual } from "crypto";
import { prisma } from "../db";
import { logUnexpected, requestLine } from "../utils/safeErrorLog";
import { taskQueue } from "./accounting";

/**
 * Read-only gate for the operations hub: how many accounting items wait in the WHOLE organisation, per group. Mounted before
 * `authenticate`, like the public website API: the caller is a server holding HUB_READ_TOKEN, not a logged-in person. The answer
 * carries a group's id, its title and a number; never an amount, a name, a record code or a line. Nothing is written.
 * Off (404 for every call) until HUB_READ_TOKEN is set to at least 32 characters. While HUB_READ_TOKEN is unset, the hub's write key
 * (HUB_WRITE_TOKEN, held by the same hub) opens this read gate too, so the hub needs no second key; a set read key always wins.
 * B249: GET /app-errors behind the same gate counts the app's error reports (SUPPORT_REPORT audit rows) in groups, see groupAppErrors.
 */
const router = Router();
const sha = (value: string) => createHash("sha256").update(value).digest();
const notFound = (res: Response) => res.status(404).json({ error: "Không tìm thấy." });
/** Groups that only mean something to one person: their own returned records, their drafts, the requests they sent. */
const PERSONAL = new Set(["RETURNED", "DRAFT", "PAYROLL_ADJUSTMENT_WAITING"]);
/** The key this gate accepts: HUB_READ_TOKEN, else HUB_WRITE_TOKEN while the read key is unset; "" (gate off) when neither is 32+ characters. */
export function gateKey(env: NodeJS.ProcessEnv = process.env) {
  const read = env.HUB_READ_TOKEN ?? "";
  const key = read || (env.HUB_WRITE_TOKEN ?? "");
  return key.length >= 32 ? key : "";
}

/** Totals only. A group whose read failed (or that the task list itself skipped) is left out; the others still answer. */
export async function countGroups(pending: Awaited<ReturnType<typeof taskQueue>>) {
  const settled = await Promise.allSettled(pending.map((p) => p[3]));
  return pending.flatMap(([id, title], i) => {
    const r = settled[i];
    if (PERSONAL.has(id)) return [];
    // the error code only: the message of a database error can quote row values
    if (r.status === "rejected") console.error(`[hub/accounting] group '${id}' skipped:`, /^[A-Za-z0-9_]{1,24}$/.test(String(r.reason?.code)) ? r.reason.code : "error");
    return r.status === "fulfilled" && r.value ? [{ id, title, total: r.value.total }] : [];
  });
}

/**
 * The organisation counted: HUB_ORG_ID when set; else the only organisation in the database; else the organisation of the one
 * active website connection, as the hub's blog gate picks it. null (404) when that does not name exactly one, never a guess.
 */
export async function hubOrg(): Promise<string | null> {
  const wanted = process.env.HUB_ORG_ID || null;
  const orgs = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Organization" WHERE ${wanted}::text IS NULL OR "id"=${wanted} LIMIT 2`;
  if (orgs.length === 1) return orgs[0].id;
  if (wanted) return null;
  const sites = await prisma.$queryRaw<{ id: string }[]>`SELECT DISTINCT "organizationId" AS "id" FROM "WebsiteSite" WHERE "isActive"=TRUE LIMIT 2`;
  return sites.length === 1 ? sites[0].id : null;
}

/** First line of the report a screen sends by itself when it crashes (apps/mobile/src/components/ScreenErrorBoundary.tsx). */
const AUTO = "App tự gửi khi màn gặp lỗi.";
const CATEGORIES = new Set(["BUG", "FEEDBACK", "ACCOUNT", "OTHER"]);
const DAY = 86400000;

/** An error line the app wrote, values masked: a link, an e-mail, quoted text or a number can carry someone's data. */
export function maskError(line: string) {
  return line.replace(/https?:\/\/\S+/g, "<link>").replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>").replace(/(["'`])(?:(?!\1).){0,200}\1|“[^”]{0,200}”/g, "'…'")
    .replace(/\d+/g, "#").replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * Reports grouped for the hub: a crash report by screen and masked error line, a report a person wrote by its category only (its
 * text is theirs and never leaves). Counts and the distinct people per group; never a name, a user id or the text of a report.
 */
export function groupAppErrors(rows: { actorUserId: string; metadata: string | null; timestamp: Date }[]) {
  const groups = new Map<string, { id: string; kind: string; screen?: string; error?: string; category?: string; reports: number; users: Set<string>; first: Date; last: Date; versions: Set<string> }>();
  for (const row of rows) {
    let meta: any = {};
    try { meta = JSON.parse(row.metadata || "{}") ?? {}; } catch { /* unreadable metadata counts as a report of category OTHER */ }
    const lines = String(meta.message ?? "").split("\n");
    const auto = lines[0] === AUTO;
    const screen = auto ? (/^Nơi lỗi: (.+?) ·/.exec(lines[1] ?? "")?.[1] ?? "").replace(/[^\p{L}\p{M}\p{N} ._-]/gu, "").slice(0, 40) || "?" : undefined;
    const error = auto ? maskError(lines[2] ?? "") || "?" : undefined;
    const category = auto ? undefined : CATEGORIES.has(meta.category) ? meta.category : "OTHER";
    const id = auto ? "auto-" + createHash("sha256").update(`${screen}\n${error}`).digest("hex").slice(0, 12) : "user-" + category;
    const g = groups.get(id) ?? { id, kind: auto ? "auto" : "user", screen, error, category, reports: 0, users: new Set<string>(), first: row.timestamp, last: row.timestamp, versions: new Set<string>() };
    g.reports += 1;
    g.users.add(row.actorUserId);
    if (row.timestamp < g.first) g.first = row.timestamp;
    if (row.timestamp > g.last) g.last = row.timestamp;
    const version = String(meta.appVersion ?? "").split("·")[0].replace(/[^\w.-]/g, "").slice(0, 20);     // "1.0.8 · OTA … · channel": the install
    if (version && g.versions.size < 3) g.versions.add(version);
    groups.set(id, g);
  }
  return [...groups.values()].sort((a, b) => b.last.getTime() - a.last.getTime()).slice(0, 50)
    .map(({ users, versions, first, last, ...g }) => ({ ...g, users: users.size, first: first.toISOString(), last: last.toISOString(), versions: [...versions] }));
}

router.use((req, res, next) => {
  const start = Date.now();
  res.setHeader("Cache-Control", "no-store");
  // route pattern only: never the query string, never a header
  res.on("finish", () => console.log(requestLine(req, res.statusCode, Date.now() - start)));
  next();
});

router.use((_req, res, next) => (gateKey() ? next() : notFound(res)));

// Trying wrong keys is cheap, so a client that keeps failing is slowed down. Successful calls do not count.
router.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Quá nhiều yêu cầu. Vui lòng thử lại sau.", code: "RATE_LIMIT" },
  }),
);

router.use((req, res, next) => {
  const given = /^Bearer (.+)$/.exec(req.header("authorization") ?? "")?.[1] ?? "";
  // hashed first: timingSafeEqual needs equal lengths, and the length of the key must not leak either
  if (!timingSafeEqual(sha(given), sha(gateKey()))) return res.status(401).json({ error: "Khóa không hợp lệ.", code: "HUB_KEY_INVALID" });
  next();
});

router.get("/", async (req, res) => {
  try {
    const org = await hubOrg();
    if (!org) return notFound(res);
    // nobody's own records are left out ("" is no user's id) and every group is asked for, as the SUPER_ADMIN's list does
    const groups = await countGroups(await taskQueue("", org, "SUPER_ADMIN"));
    return res.json({ v: 1, at: new Date().toISOString(), groups });
  } catch (error) {
    logUnexpected("hub", req, error);
    return res.status(503).json({ error: "Chưa xác nhận xử lý. Vui lòng thử lại." });
  }
});

// B249: the app's error reports since ?since= (default the last day, never more than 7 days back), grouped by groupAppErrors
router.get("/app-errors", async (req, res) => {
  try {
    const org = await hubOrg();
    if (!org) return notFound(res);
    const asked = Date.parse(String(req.query.since ?? ""));
    const since = new Date(Math.max(Number.isFinite(asked) ? asked : Date.now() - DAY, Date.now() - 7 * DAY));
    const rows = await prisma.auditLog.findMany({
      where: { organizationId: org, action: "SUPPORT_REPORT", timestamp: { gte: since } },
      select: { actorUserId: true, metadata: true, timestamp: true },
      orderBy: { timestamp: "desc" },
      take: 2000,
    });
    return res.json({ v: 1, at: new Date().toISOString(), since: since.toISOString(), groups: groupAppErrors(rows) });
  } catch (error) {
    logUnexpected("hub", req, error);
    return res.status(503).json({ error: "Chưa xác nhận xử lý. Vui lòng thử lại." });
  }
});

// GET only, and nothing falls through to the logged-in API behind this gate
router.use((_req, res) => notFound(res));

export default router;
