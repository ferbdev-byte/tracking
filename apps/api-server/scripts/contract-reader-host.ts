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
 * Bundled for the Host with esbuild (one .cjs file, see the B266-2 report); `--once` takes one file and stops (for a check).
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { CHECK_MODEL, FAST_MODEL, SECOND_MODEL, readCheck, readFast, readSecond, type Bill } from "../src/services/contracts/reader";

const need = (k: string) => { const v = process.env[k]; if (!v) { console.error(`missing ${k}`); process.exit(2); } return v; };
const API = need("READER_API").replace(/\/+$/, "") + "/api/v1/assistant/contracts/reader";
if (!/^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API)) { console.error("READER_API must be https"); process.exit(2); }
const GATE = fs.readFileSync(need("READER_GATE_KEY_FILE"), "utf8").trim();
const CLAUDE = fs.readFileSync(need("READER_CLAUDE_ENV"), "utf8").split(/\r?\n/).find((l) => /^\s*ANTHROPIC_API_KEY\s*=/.test(l))?.split("=").slice(1).join("=").trim() ?? "";
if (GATE.length < 32 || CLAUDE.length < 20) { console.error("a key file is empty or too short"); process.exit(2); }
process.env.ANTHROPIC_API_KEY = CLAUDE;
const MONTH_USD = Number(process.env.READER_MONTH_USD || 5);
const AT_ONCE = Math.max(1, Number(process.env.READER_AT_ONCE || 3));
const ONCE = process.argv.includes("--once");
const esm = new Function("s", "return import(s)") as (s: string) => Promise<any>;
const ledgerDir = need("READER_LEDGER_DIR").replace(/[\\/]+$/, "");
const ledger = Promise.all([esm(pathToFileURL(`${ledgerDir}/ai-chi-phi-nhat-ky.mjs`).href), esm(pathToFileURL(`${ledgerDir}/han-muc-api.mjs`).href)]);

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
  for (const line of fs.readFileSync(log.TEP, "utf8").split("\n")) {
    let x: any;
    try { x = JSON.parse(line); } catch { continue; }
    if (x?.viec === "doc" && !x.uoc && Number.isFinite(x.usd) && Number.isFinite(Date.parse(x.t)) && new Date(Date.parse(x.t) + 7 * 3600e3).toISOString().slice(0, 7) === month) spent += x.usd;
  }
  return { ok: spent < MONTH_USD && cap.choPhep("doc").ok === true, spent };
}

async function readOne(job: { id: string; type: string; once: boolean; text: string; file: string }) {
  const id = job.id.slice(0, 8);
  const t0 = Date.now();
  const { ghiNhatKy } = (await ledger)[0];
  const bill: Bill = { usd: 0, log: (model, usage) => ghiNhatKy("doc", model, usage, { ghi_chu: "B266 doc hop dong" }) };
  const okay = await allowed();
  if (!okay.ok) {
    say(`${id} not read: month ${okay.spent.toFixed(2)} USD at the cap or the ledger says stop`);
    await gate(`/${job.id}/check`, { failed: "BUDGET" }).catch(() => undefined);
    return;
  }
  const buf = Buffer.from(job.file, "base64");
  // the fast reading first, so the admin shows it while the two careful readings run
  const fast = readFast(buf, job.type, bill, job.type === "application/pdf" ? job.text : undefined)
    .then((papers) => gate(`/${job.id}/fast`, { papers }).then((r) => say(`${id} fast ${((Date.now() - t0) / 1000).toFixed(1)} s (${r.status})`)))
    .catch((e) => say(`${id} fast failed: ${/^reader \d+$/.test(String(e?.message)) ? e.message : "error"}`));
  try {
    const [main, other] = await Promise.all([readCheck(buf, job.type, bill), job.once ? Promise.resolve(null) : readSecond(buf, job.type, bill)]);
    await fast;
    const r = await gate(`/${job.id}/check`, { main, second: other?.papers ?? null, text: other ? other.text : job.text });
    say(`${id} checked ${((Date.now() - t0) / 1000).toFixed(1)} s, ${bill.usd.toFixed(3)} USD (${r.status})`);
  } catch (e: any) {
    await fast;
    say(`${id} check failed: ${/^check \d+$/.test(String(e?.message)) ? e.message : "error"}`);
    await gate(`/${job.id}/check`, { failed: "ERROR" }).catch(() => undefined);
  }
}

let busy = 0;
async function loop() {
  say(`reader up: ${FAST_MODEL} / ${CHECK_MODEL} / ${SECOND_MODEL}, ${AT_ONCE} at once, cap ${MONTH_USD} USD a month`);
  for (;;) {
    if (busy >= AT_ONCE) { await new Promise((r) => setTimeout(r, 500)); continue; }
    let r: Response;
    try { r = await gate("/claim?wait=25"); } catch { await new Promise((ok) => setTimeout(ok, 15_000)); continue; }
    if (r.status === 204) { if (ONCE) return; continue; }
    if (r.status !== 200) { say(`gate answered ${r.status}`); await new Promise((ok) => setTimeout(ok, 60_000)); continue; }
    const job = (await r.json()).data;
    busy++;
    const run = readOne(job).catch(() => undefined).finally(() => { busy--; });
    if (ONCE) { await run; return; }
  }
}
void loop().then(() => process.exit(0));
