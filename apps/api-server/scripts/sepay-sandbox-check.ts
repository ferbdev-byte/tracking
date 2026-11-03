/**
 * SePay TEST MODE compatibility check — run by whoever owns the SePay account. It proves (or disproves) that the REAL SePay
 * sandbox API and webhooks match what Tracking's SePay adapter assumes. It has NOT been run by the developer: no SePay account
 * or Test-mode token was available. Fake `fetch` in the unit tests is NOT evidence of integration; this script is.
 *
 * SAFETY
 *  - Talks ONLY to https://userapi-sandbox.sepay.vn (hard-coded). A Live token is rejected there. Never edit this to point at the
 *    production host.
 *  - Only issues GET. Touches no database, stores nothing, never prints the token.
 *  - The Test-mode token has FULL access to the Test-mode data (SePay cannot restrict tokens). Keep it in an environment variable
 *    of YOUR terminal; never paste it into chat, a file or a commit.
 *
 * USAGE with a TEST-MODE API token from my.sepay.vn → Test mode → API Access:
 *   PowerShell:  $env:SEPAY_SANDBOX_TOKEN = Read-Host "token"   (typing is hidden only with -AsSecureString; see doc 24)
 *   then:        npx tsx scripts/sepay-sandbox-check.ts api
 *   Optional:    SEPAY_ACCOUNT_LAST4=1234 additionally runs Tracking's own account proof (verifyAccount) against the sandbox.
 *
 * Webhook check (needs a Test-mode webhook with HMAC-SHA256 pointing at a public HTTPS tunnel to this listener):
 *   SEPAY_WEBHOOK_SECRET=... PORT=4545 npx tsx scripts/sepay-sandbox-check.ts webhook
 *   then in my.sepay.vn Test mode → Mô phỏng giao dịch. The listener answers {"success": true} and prints whether the
 *   signature/timestamp verified, how the payload parsed and whether the id is an integer.
 */
import http from "node:http";
import { sepay, isUuid } from "../src/services/bank/providers";

const SANDBOX = "https://userapi-sandbox.sepay.vn";
const mode = process.argv[2];
let failures = 0;
const ok = (m: string) => console.log(`✅ ${m}`);
const bad = (m: string) => { failures++; console.log(`❌ ${m}`); };
const info = (m: string) => console.log(`ℹ️  ${m}`);
const check = (cond: boolean, good: string, wrong: string) => (cond ? ok(good) : bad(wrong));

async function api() {
  const token = process.env.SEPAY_SANDBOX_TOKEN;
  if (!token) return console.error("Set SEPAY_SANDBOX_TOKEN to a Test-mode API token (see the header of this file). Nothing was called.");
  const get = async (path: string) => {
    const res = await fetch(`${SANDBOX}${path}`, { method: "GET", headers: { Authorization: `Bearer ${token}` } });
    let body: any = null;
    try { body = await res.json(); } catch { /* not json */ }
    return { status: res.status, body };
  };
  console.log(`Host: ${SANDBOX} (sandbox only, GET only)\n`);

  // ---- bank accounts (documented v2 shape: status, data[], meta.pagination; fields id UUID, account_number, active, bank_short_name…)
  const accounts = await get("/v2/bank-accounts?per_page=100");
  check(accounts.status === 200, "GET /v2/bank-accounts → 200", `GET /v2/bank-accounts → ${accounts.status} (a Live token is rejected here by design)`);
  check(accounts.body?.status === "success", 'envelope.status === "success"', `envelope.status is ${JSON.stringify(accounts.body?.status)}`);
  const list: any[] = Array.isArray(accounts.body?.data) ? accounts.body.data : [];
  check(Array.isArray(accounts.body?.data), "envelope has data[]", "response has no data[]: the adapter's verifyAccount() assumes it");
  // An empty list proves NOTHING about the content: it is reported as NOT VERIFIED, never as a pass.
  const expectedBank = process.env.SEPAY_EXPECTED_BANK ?? "ACB";
  if (list.length === 0) bad("NOT VERIFIED: the account list is EMPTY — create a Test-mode bank account first (field-level checks cannot run)");
  else {
    ok(`${list.length} account(s) returned`);
    info(`account fields present: ${Object.keys(list[0]).join(", ")}`);
    for (const f of ["id", "account_number", "active", "bank_short_name"]) check(list.every((a) => a?.[f] !== undefined && a?.[f] !== null), `every account has "${f}"`, `some account lacks "${f}" (the adapter reads it)`);
    check(list.every((a) => isUuid(a?.id)), "account ids are UUIDs", "an account id is NOT a UUID: the adapter refuses it");
    info(`active: ${[...new Set(list.map((a) => `${typeof a?.active} ${JSON.stringify(a?.active)}`))].join(", ")}`);
    check(list.every((a) => ["0", "1", 0, 1, true, false].includes(a?.active)), 'active is "1"/"0" (the real sandbox returns a string; the adapter accepts 1/"1"/true as active)', "active has an unexpected value: the adapter treats it as INACTIVE");
    check(list.every((a) => typeof a?.account_number === "string" && /^\d{4,}$/.test(a.account_number)), "account_number is a numeric string", "account_number has an unexpected format");
    info(`bank_short_name values: ${[...new Set(list.map((a) => a.bank_short_name))].join(", ")}`);
    check(list.every((a) => String(a.bank_short_name).toLowerCase() === expectedBank.toLowerCase()), `every account is ${expectedBank}`, `an account is not ${expectedBank} (set SEPAY_EXPECTED_BANK to change the expectation)`);
    check(new Set(list.map((a) => a.id)).size === list.length, "account ids are unique", "duplicate account ids");
    const byLast4 = new Map<string, number>();
    for (const a of list) byLast4.set(String(a.account_number).slice(-4), (byLast4.get(String(a.account_number).slice(-4)) ?? 0) + 1);
    const shared = [...byLast4].filter(([, n]) => n > 1).map(([k]) => k);
    shared.length && info(`last-4 digits shared by several accounts: ${shared.join(", ")} — Tracking then REQUIRES the provider account UUID`);
  }

  const last4 = process.env.SEPAY_ACCOUNT_LAST4;
  if (last4) {
    const proof = await sepay.verifyAccount!({ token, environment: "SANDBOX", last4, expectedBank, providerAccountRef: process.env.SEPAY_ACCOUNT_UUID ?? null, fetchImpl: fetch });
    proof.ok ? ok(`Tracking's account proof passed: provider account id ${proof.providerAccountRef}, bank ${proof.bankName ?? "?"} (number not printed)`) : bad(`Tracking's account proof FAILED: ${proof.reason}`);
  } else info("Set SEPAY_ACCOUNT_LAST4 (and SEPAY_ACCOUNT_UUID if several accounts share it) to also run Tracking's own account proof.");

  // ---- transactions: every field the adapter reads, then a field-by-field reconciliation of adapter output against the raw item
  const txs = await get("/v2/transactions?per_page=100");
  check(txs.status === 200, "GET /v2/transactions → 200", `GET /v2/transactions → ${txs.status}`);
  check(txs.body?.status === "success", 'envelope.status === "success"', `envelope.status is ${JSON.stringify(txs.body?.status)}`);
  const items: any[] = Array.isArray(txs.body?.data) ? txs.body.data : [];
  check(Array.isArray(txs.body?.data), "envelope has data[]", "no data[] in the transaction list");
  if (items.length === 0) bad("NOT VERIFIED: the transaction list is EMPTY — simulate transactions in Test mode first (field-level checks cannot run)");
  else {
    ok(`${items.length} transaction(s) returned`);
    const expected = ["id", "transaction_date", "account_number", "transfer_type", "amount_in", "amount_out", "accumulated", "transaction_content", "reference_number", "bank_brand_name", "bank_account_id"];
    for (const f of expected) check(items.every((i) => i?.[f] !== undefined), `field "${f}" present on every transaction`, `field "${f}" MISSING on some transaction — the adapter reads it`);
    check(items.some((i) => i.transfer_type === "in") && items.some((i) => i.transfer_type === "out"), "both directions present (in and out)", "only one direction present: simulate BOTH a money-in and a money-out transaction");
    check(items.every((i) => isUuid(i.id)), "transaction ids are UUIDs", "a transaction id is not a UUID");
    check(new Set(items.map((i) => i.id)).size === items.length, "transaction ids are unique", "duplicate transaction ids");
    check(items.every((i) => ["in", "out"].includes(i.transfer_type)), "transfer_type is in|out", "unexpected transfer_type value");
    check(items.every((i) => (i.transfer_type === "in") === (Number(i.amount_in) > 0) && (i.transfer_type === "out") === (Number(i.amount_out) > 0)), "transfer_type agrees with amount_in/amount_out", "transfer_type disagrees with the amounts");
    check(items.every((i) => Number.isInteger(i.amount_in) && Number.isInteger(i.amount_out)), "amounts are integers (VND)", "an amount is not an integer");
    check(items.every((i) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(String(i.transaction_date))), 'transaction_date is "YYYY-MM-DD HH:mm:ss"', "transaction_date has an unexpected format");
    const accountIds = new Set(list.map((a) => a.id));
    check(items.every((i) => accountIds.has(i.bank_account_id)), "every bank_account_id is one of the listed account ids (UUID link works)", "a transaction points to an account id that is not in the account list");
    const accountNumberById = new Map(list.map((a) => [a.id, a.account_number]));
    check(items.every((i) => accountNumberById.get(i.bank_account_id) === i.account_number), "transaction.account_number equals the linked account's number", "account_number differs from the linked account");
    check(items.every((i) => String(i.reference_number ?? "").length > 0), "every transaction has a reference_number", "some transactions have NO reference_number (Tracking then derives a content-based key)");
    info(`all transaction fields: ${Object.keys(items[0]).join(", ")}`);
    info(`bank_brand_name values: ${[...new Set(items.map((i) => i.bank_brand_name))].join(", ")}`);

    let parsed = 0, mismatched = 0, suspected = 0;
    for (const it of items) {
      try {
        const t = sepay.parse(it);
        parsed++;
        if (t.suspectedTest) suspected++;
        const amount = it.transfer_type === "in" ? it.amount_in : it.amount_out;
        const when = new Date(`${it.transaction_date.replace(" ", "T")}+07:00`).getTime();
        const same = t.idKind === "API_UUID" && t.providerTxnId === it.id && t.reference === String(it.reference_number ?? "").trim().slice(0, 120)
          && t.direction === (it.transfer_type === "in" ? "IN" : "OUT") && String(t.amount) === String(amount) && t.occurredAt.getTime() === when && t.bankAccountId === it.bank_account_id;
        if (!same) { mismatched++; bad(`adapter output differs from the raw item ${it.id}`); }
      } catch (e: any) { bad(`adapter.parse failed on id ${it?.id}: ${e.message}`); }
    }
    check(parsed === items.length && mismatched === 0, `adapter parsed ${parsed}/${items.length} and every UUID, reference, direction, amount, time (+07:00) and account link equals the raw API value`, "the adapter does not reproduce the API values — fix before any connection");
    check(suspected === items.length, `all ${items.length} Test-mode transactions carry the documented simulation marker (referenceCode "SB…")`, `${items.length - suspected} Test-mode transaction(s) do NOT carry the 'SB' marker: the marker alone is NOT reliable; Tracking then relies on the Live API existence check`);
    const balances = items.filter((i) => Number(i.accumulated) > 0).length;
    info(`${balances}/${items.length} transactions report a balance (accumulated > 0). Test data says nothing about whether ACB reports one on Live.`);
    // facts: Test-mode ids and references must not be mistaken for webhook ids
    info("The API id is a UUID; the webhook id (checked by the 'webhook' mode) is an integer. They are never compared.");
  }
  console.log("\nPagination:", JSON.stringify(txs.body?.meta?.pagination ?? null));
  console.log("Documented limits: 3 requests/second per IP (HTTP 429); tokens cannot be restricted to read-only.");
  const empty = list.length === 0 || items.length === 0;
  console.log(failures ? `\n❌ ${failures} check(s) failed or could not run${empty ? " (empty data: NOT VERIFIED)" : ""} — nothing here may be reported as a pass.` : "\n✅ All checks passed against the REAL SePay sandbox with non-empty data.");
  process.exitCode = failures ? 1 : 0;
}

/**
 * Read-only diagnosis when the lists are empty. Prints ONLY counts and key names (never values, never the token): which
 * resources the token can see, so we can tell "token sees nothing" from "dashboard data is not exposed by the sandbox API".
 */
async function diagnose() {
  const token = process.env.SEPAY_SANDBOX_TOKEN;
  if (!token) return console.error("Set SEPAY_SANDBOX_TOKEN first. Nothing was called.");
  const paths = ["/v2/bank-accounts", "/v2/transactions", "/v2/virtual-accounts", "/v2/bank-accounts?per_page=1&page=1", "/v2/transactions?per_page=1&page=1"];
  console.log(`Host: ${SANDBOX} (sandbox only, GET only). Counts and key names only.
`);
  for (const path of paths) {
    const res = await fetch(`${SANDBOX}${path}`, { method: "GET", headers: { Authorization: `Bearer ${token}` } });
    let body: any = null;
    try { body = await res.json(); } catch { /* not json */ }
    const n = Array.isArray(body?.data) ? body.data.length : "n/a";
    console.log(`${res.status} ${path}
   keys: ${body && typeof body === "object" ? Object.keys(body).join(", ") : "(not an object)"}; data length: ${n}; pagination.total: ${body?.meta?.pagination?.total ?? "n/a"}${res.status >= 400 ? `; error_code: ${body?.error_code ?? body?.message ?? "n/a"}` : ""}`);
  }
  console.log("\nReading guide: if EVERY count is 0, this token sees no Test-mode data at all (wrong company, token created in another context, or the sandbox API does not expose dashboard-created Test data).");
}

/**
 * Verify a webhook captured from the REAL SePay Test mode (e.g. copied from webhook.site) against YOUR secret, offline.
 * The capture file holds headers + body only (no secret). Usage (the secret stays in your terminal):
 *   $env:SEPAY_WEBHOOK_SECRET = "<the whsec_… secret of that Test-mode webhook>"
 *   npx tsx scripts/sepay-sandbox-check.ts verify-file <capture.json>
 * The replay window is evaluated at the capture's own timestamp, so an old capture still verifies.
 */
function verifyFile(path?: string) {
  const secret = process.env.SEPAY_WEBHOOK_SECRET;
  if (!secret || !path) return console.error("Usage: set SEPAY_WEBHOOK_SECRET, then: verify-file <capture.json>. Nothing was verified.");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const cap = JSON.parse(require("node:fs").readFileSync(path, "utf8"));
  const raw = Buffer.from(JSON.stringify(cap.body), "utf8");
  check(!cap.contentLengthHeader || raw.length === cap.contentLengthHeader, `reconstructed body is ${raw.length} bytes, equal to the Content-Length header`, `reconstructed body is ${raw.length} bytes but Content-Length was ${cap.contentLengthHeader}: the raw bytes differ, so the signature cannot be checked this way`);
  const at = new Date(Number(cap.headers["x-sepay-timestamp"]) * 1000);
  const verdict = sepay.verify({ rawBody: raw, headers: cap.headers, secret, authMode: "HMAC", now: at });
  check(verdict.ok, "HMAC-SHA256 over `${timestamp}.${raw body}` verified exactly as Tracking verifies it", `verification FAILED: ${verdict.ok ? "" : verdict.reason} (wrong secret, or the body bytes differ)`);
  const t = sepay.parse(cap.body);
  info(`parsed: ${t.idKind} id ${t.providerTxnId}, ${t.direction} ${t.amount} VND, reference "${t.reference}", bank ${t.bankName}, account hash input length ${t.accountNumber.length}, balance ${t.balanceAfter ?? "not reported"}, simulation marker: ${t.suspectedTest ?? "none"}`);
  process.exitCode = failures ? 1 : 0;
}

function webhook() {
  const secret = process.env.SEPAY_WEBHOOK_SECRET;
  if (!secret) return console.error("Set SEPAY_WEBHOOK_SECRET (the HMAC secret configured on the Test-mode webhook).");
  const port = Number(process.env.PORT || 4545);
  http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, v as string]));
      console.log(`\n--- ${new Date().toISOString()} ${req.method} ${req.url} (${raw.length} bytes)`);
      console.log("auth headers:", JSON.stringify({ "x-sepay-signature": headers["x-sepay-signature"] ? "present" : "absent", "x-sepay-timestamp": headers["x-sepay-timestamp"] ?? "absent", authorization: headers["authorization"] ? "present" : "absent" }));
      const verdict = sepay.verify({ rawBody: raw, headers, secret, authMode: "HMAC", now: new Date() });
      check(verdict.ok, "HMAC-SHA256 + timestamp verified exactly as Tracking verifies it", `verification failed: ${verdict.ok ? "" : verdict.reason}`);
      try {
        const body = JSON.parse(raw.toString("utf8"));
        check(Number.isInteger(Number(body.id)), `webhook id is an integer (${body.id}) — a different kind of id than the API v2 UUID`, `webhook id is not an integer: ${JSON.stringify(body.id)}`);
        info(`payload keys: ${Object.keys(body).join(", ")}`);
        const t = sepay.parse(body);
        ok(`parsed: ${t.direction} ${t.amount} VND, reference "${t.reference}", bank ${t.bankName ?? "?"}, at ${t.occurredAt.toISOString()}, balance ${t.balanceAfter ?? "not reported"}`);
        console.log(`simulation marker: ${t.suspectedTest ?? "none detected"}`);
      } catch (e: any) { bad(`payload did not parse: ${e.message}`); }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ success: true }));
    });
  }).listen(port, () => console.log(`Listening on :${port}. Expose it over HTTPS, set it as the Test-mode webhook URL (auth: HMAC-SHA256), then simulate a transaction.`));
}

if (mode === "api") void api();
else if (mode === "webhook") webhook();
else if (mode === "diagnose") void diagnose();
else if (mode === "verify-file") verifyFile(process.argv[3]);
else console.error("Usage: sepay-sandbox-check.ts api | diagnose | webhook | verify-file <file>");
