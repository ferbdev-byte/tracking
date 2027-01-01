/**
 * B266-2 (owner 31/12/2026 11:30): the contract reader, run on the Host, not on Render. Render holds no Claude key; the API queues
 * each file (records.claim) and this process takes it through the Host's gate, reads it with the same code the API used
 * (services/contracts/reader.ts: Haiku fast reading, Sonnet check, Opus second reading for photos and scans), and sends back the
 * papers. The API puts them through its own rules again and decides green or yellow.
 * Money: every call goes into the Host's shared ledger (ai-chi-phi.jsonl, task "doc"); a file is not read when this month's "doc"
 * spend is at READER_MONTH_USD (default 5) or the ledger says stop (han-muc-api.mjs). Keys are read from files here and never printed.
 *
 * Env: READER_API (https://...), READER_GATE_KEY_FILE (the Host's hub key), READER_CLAUDE_ENV (a file with ANTHROPIC_API_KEY=...),
 *      READER_LEDGER_DIR (folder of ai-chi-phi-nhat-ky.mjs and han-muc-api.mjs), READER_MONTH_USD, READER_AT_ONCE (default 3).
 *      Test runs (READER_KEY=thu, --once, or a local API): READER_TEST_KEY_FILE (default C:/Orca/bi-mat/claude-test.key) instead of
 *      READER_CLAUDE_ENV, sent to READER_TEST_BASE_URL or the address in READER_TEST_URL_FILE (default C:/Orca/bi-mat/claude-test.url);
 *      Sonnet and Haiku only. Ledger lines carry khoa "thu" or "van_hanh".
 * Bundled for the Host with esbuild (one .cjs file, see the B266-2 report); `--once` takes one file and stops (for a check).
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { CHECK_MODEL, FAST_MODEL, SECOND_MODEL, aDown, readCheck, readFast, readSecond, type Bill } from "../src/services/contracts/reader";

const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`missing ${k}`); process.exit(2); } return v; };
const API = need("READER_API").replace(/\/+$/, "") + "/api/v1/assistant/contracts/reader";
if (!/^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) { console.error("READER_API must be https"); process.exit(2); }
const ONCE = process.argv.includes("--once");
// owner 31/12/2026 12:24: real reading uses the operating key; a try, test or scoring run (--once, READER_KEY=thu, a local API)
// uses the test key file only and stops when it is missing, never falling back to the operating key
const TEST = ONCE || process.env.READER_KEY === "thu" || /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API);
const KIND = TEST ? "thu" : "van_hanh";
// owner 31/12 12:58: the test key never takes a real upload; a test run reads only from an API on this machine
if (TEST && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) { console.error("test run: only against a local API; real uploads are read with the operating key"); process.exit(2); }
const keyFile = TEST ? process.env.READER_TEST_KEY_FILE || "C:/Orca/bi-mat/claude-test.key" : need("READER_CLAUDE_ENV");
if (!fs.existsSync(keyFile)) { console.error(TEST ? "test run: the test key file is missing; not using the operating key" : "the Claude key file is missing"); process.exit(2); }
const GATE = fs.readFileSync(need("READER_GATE_KEY_FILE"), "utf8").trim();
const raw = fs.readFileSync(keyFile, "utf8");
// a KEY=value file (anthropic.env) or a file holding the key alone (claude-test.key)
const CLAUDE = (raw.split(/\r?\n/).find((l) => /^\s*ANTHROPIC_API_KEY\s*=/.test(l))?.split("=").slice(1).join("=") ?? raw).trim();
if (GATE.length < 32 || CLAUDE.length < 20) { console.error("a key file is empty or too short"); process.exit(2); }
if (TEST) {
  // the test key works through its own endpoint, with Sonnet and Haiku only (owner 31/12/2026 12:31)
  // the address B265a-1 confirmed with one call and wrote next to the key (owner 31/12 12:31), unless the caller gives one
  const urlFile = process.env.READER_TEST_URL_FILE || "C:/Orca/bi-mat/claude-test.url";
  const base = (process.env.READER_TEST_BASE_URL || (fs.existsSync(urlFile) ? fs.readFileSync(urlFile, "utf8") : "")).trim();
  if (!/^https:\/\/[^\s]+$/.test(base)) { console.error("test run: no test key address (READER_TEST_BASE_URL or claude-test.url, https)"); process.exit(2); }
  if ([FAST_MODEL, CHECK_MODEL, SECOND_MODEL].some((m) => !/sonnet|haiku/.test(m))) { console.error("test run: the test key takes Sonnet and Haiku only; set CONTRACT_SECOND_MODEL"); process.exit(2); }
  // owner 31/12 12:31: a test run that finds the operating key (copied into the test file by mistake) stops and says so
  const opFile = process.env.READER_CLAUDE_ENV || "C:/Orca/bi-mat/anthropic.env";
  const op = fs.existsSync(opFile) ? fs.readFileSync(opFile, "utf8").split(/\r?\n/).find((l) => /^\s*ANTHROPIC_API_KEY\s*=/.test(l))?.split("=").slice(1).join("=").trim() : "";
  if (op && op === CLAUDE) { console.error("test run: the test key file holds the operating key; stopped"); process.exit(2); }
  process.env.ANTHROPIC_BASE_URL = base;
} else delete process.env.ANTHROPIC_BASE_URL; // the operating key goes to api.anthropic.com only
process.env.ANTHROPIC_API_KEY = CLAUDE;
const MONTH_USD = Number(process.env.READER_MONTH_USD || 5);
const AT_ONCE = Math.max(1, Number(process.env.READER_AT_ONCE || 3));
const esm = new Function("s", "return import(s)") as (s: string) => Promise<any>;
const ledgerDir = need("READER_LEDGER_DIR").replace(/[\\/]+$/, "");
const ledger = Promise.all([esm(pathToFileURL(`${ledgerDir}/ai-chi-phi-nhat-ky.mjs`).href), esm(pathToFileURL(`${ledgerDir}/han-muc-api.mjs`).href)]);
// a test run also counts against the test key's own book, shared with B265a-1 (ngan-sach.mjs: 100 USD a key, owner 31/12 12:31)
const testBook = TEST ? esm(pathToFileURL(`${ledgerDir}/ngan-sach.mjs`).href) : null;
const bookFile = process.env.READER_TEST_BOOK || undefined; // a replay keeps its pretend spend out of the real book

const at = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 19);
const say = (s: string) => console.log(`${at()} ${s}`);
const gate = (path: string, body?: unknown) =>
  fetch(API + path, { method: "POST", headers: { authorization: `Bearer ${GATE}`, "content-type": "application/json", "user-agent": "DocHopDong/1" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(60_000) });

/** May one more file be read: this month's contract reading under the cap, and the shared ledger not stopping every call. */
async function allowed() {
  const [log, cap] = await ledger;
  const month = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  // real calls only: an estimated line (uoc) is spend from before the ledger, already in its balance; han-muc-api leaves it out too
  let spent = 0;
  for (const line of (fs.existsSync(log.TEP) ? fs.readFileSync(log.TEP, "utf8") : "").split("\n")) {
    let x: any;
    try { x = JSON.parse(line); } catch { continue; }
    // each key has its own month (lines from before the split are the operating key's)
    if (x?.viec === "doc" && !x.uoc && (x.khoa ?? "van_hanh") === KIND && Number.isFinite(x.usd) && Number.isFinite(Date.parse(x.t)) && new Date(Date.parse(x.t) + 7 * 3600e3).toISOString().slice(0, 7) === month) spent += x.usd;
  }
  return { ok: spent < MONTH_USD && cap.choPhep("doc").ok === true && (!testBook || (await testBook).conThu(undefined, bookFile) === true), spent };
}

async function readOne(job: { id: string; type: string; once: boolean; text: string; file: string }) {
  const id = job.id.slice(0, 8);
  const t0 = Date.now();
  const { ghiNhatKy } = (await ledger)[0];
  const bill: Bill = { usd: 0, log: (model, usage) => ghiNhatKy("doc", model, usage, { ghi_chu: "B266 doc hop dong", khoa: KIND }) };
  // owner 01/01/2027 15:09: A out of money is not asked again for 30 minutes; the API reads the file by machine (B) meanwhile
  if (Date.now() < aOffUntil) {
    say(`${id} not read: A off until ${new Date(aOffUntil + 7 * 3600e3).toISOString().slice(11, 16)} (out of money), B reads it`);
    await gate(`/${job.id}/check`, { failed: "A_DOWN", why: "CREDIT" }).catch(() => undefined);
    return;
  }
  const okay = await allowed();
  if (!okay.ok) {
    say(`${id} not read: month ${okay.spent.toFixed(2)} USD at the cap or the ledger says stop, B reads it`);
    await gate(`/${job.id}/check`, { failed: "BUDGET" }).catch(() => undefined);
    return;
  }
  const buf = Buffer.from(job.file, "base64");
  const down = (e: unknown) => { const why = aDown(e); if (why === "CREDIT") aOffUntil = Date.now() + 30 * 60_000; return why; };
  // the fast reading first, so the admin shows it while the two careful readings run; A failing or slower than 15 s: B at once
  let fastFailed = false;
  const fast = readFast(buf, job.type, bill, job.type === "application/pdf" ? job.text : undefined)
    .then((papers) => gate(`/${job.id}/fast`, { papers }).then((r) => say(`${id} fast by A ${((Date.now() - t0) / 1000).toFixed(1)} s (${r.status})`)))
    .catch(async (e) => {
      const why = down(e);
      fastFailed = true;
      say(`${id} fast failed (${why}${/^reader \d+$/.test(String(e?.message)) ? `, ${e.message}` : ""}), B reads it`);
      await gate(`/${job.id}/check`, { failed: "A_DOWN", why }).catch(() => undefined);
    });
  try {
    const [main, other] = await Promise.all([readCheck(buf, job.type, bill, job.text), job.once ? Promise.resolve(null) : readSecond(buf, job.type, bill)]);
    await fast;
    const r = await gate(`/${job.id}/check`, { main, second: other?.papers ?? null, text: other ? other.text : job.text });
    say(`${id} checked by A ${((Date.now() - t0) / 1000).toFixed(1)} s, ${bill.usd.toFixed(3)} USD (${r.status}${fastFailed ? ", B had it" : ""})`);
  } catch (e: any) {
    await fast;
    const why = down(e);
    say(`${id} check failed (${why}${/^check \d+$/.test(String(e?.message)) ? `, ${e.message}` : ""})`);
    if (!fastFailed) await gate(`/${job.id}/check`, { failed: "ERROR", why }).catch(() => undefined);
  }
  if (testBook && bill.usd > 0) (await testBook).ghiTieuThu(bill.usd, bookFile);
}

let busy = 0;
let aOffUntil = 0;
async function loop() {
  say(`reader up: ${FAST_MODEL} / ${CHECK_MODEL} / ${SECOND_MODEL}, ${AT_ONCE} at once, cap ${MONTH_USD} USD a month, key ${KIND}`);
  for (;;) {
    if (busy >= AT_ONCE) { await new Promise((r) => setTimeout(r, 500)); continue; }
    let r: Response;
    try { r = await gate("/claim?wait=25"); } catch { await new Promise((ok) => setTimeout(ok, 15_000)); continue; }
    if (r.status === 204) { if (ONCE) return; continue; }
    if (r.status !== 200) { say(`gate answered ${r.status}`); await new Promise((ok) => setTimeout(ok, 60_000)); continue; }
    const job = (await r.json()).data;
    busy++;
    // an error outside the reading itself (the ledger, say) still answers, so the file does not wait out the 5 minutes
    const run = readOne(job)
      .catch(() => { say(`${String(job.id).slice(0, 8)} not read: error`); return gate(`/${job.id}/check`, { failed: "ERROR" }).catch(() => undefined); })
      .finally(() => { busy--; });
    if (ONCE) { await run; return; }
  }
}
void loop().then(() => process.exit(0));
