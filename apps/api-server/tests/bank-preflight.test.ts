import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { evaluate, redactUrl, REQUIRED, type Facts } from "../scripts/lib/bankPreflightRules";

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };
const key = () => randomBytes(32).toString("base64");
const goodEnv = () => ({ DATABASE_URL: "postgresql://app:supersecret@stg-db.example.com:5432/tracking_staging", BANK_PREFLIGHT_PRODUCTION_HOSTS: "prod-db.example.com", BANK_SECRETS_KEY: key(), JWT_SECRET: "x".repeat(40), NODE_ENV: "production", CORS_ORIGIN: "https://staging.example.com", BANK_POLL_SECONDS: "45" });
const goodFacts = (): Facts => ({
  columns: Object.fromEntries(Object.entries(REQUIRED.columns).map(([t, c]) => [t, [...c, "id"]])),
  indexes: [...REQUIRED.indexes], constraints: [...REQUIRED.constraints], rls: Object.fromEntries(REQUIRED.rlsTables.map((t) => [t, true])),
  activeLive: 0, activeSandbox: 1, unencryptedSecrets: 0,
});
const failing = (cs: ReturnType<typeof evaluate>) => cs.filter((c) => !c.ok && c.severity === "FAIL").map((c) => c.id);

test("a correct staging passes with no blocking problem; the database password never appears anywhere in the output", () => {
  const cs = evaluate({ env: goodEnv(), facts: goodFacts(), mode: "SANDBOX_ONLY" });
  assert.deepEqual(failing(cs), []);
  assert.ok(!JSON.stringify(cs).includes("supersecret"), "no password in any message");
  assert.equal(redactUrl(goodEnv().DATABASE_URL), "postgresql://app:***@stg-db.example.com:5432/tracking_staging");
  assert.ok(!redactUrl(goodEnv().DATABASE_URL).includes("supersecret"));
});
test("a production database host is refused before anything is read", () => {
  const env = { ...goodEnv(), DATABASE_URL: "postgresql://u:p@prod-db.example.com:5432/tracking" };
  assert.ok(failing(evaluate({ env, facts: null, mode: "SANDBOX_ONLY" })).includes("DB_NOT_PRODUCTION"));
  assert.ok(!failing(evaluate({ env: goodEnv(), facts: null, mode: "SANDBOX_ONLY" })).includes("DB_NOT_PRODUCTION"));
});
test("secrets: a missing or short key, a weak JWT secret and enabled webhooks all block", () => {
  for (const [over, id] of [[{ BANK_SECRETS_KEY: undefined }, "SECRETS_KEY"], [{ BANK_SECRETS_KEY: Buffer.alloc(16).toString("base64") }, "SECRETS_KEY"], [{ JWT_SECRET: "short" }, "JWT_SECRET"], [{ BANK_WEBHOOKS_ENABLED: "true" }, "WEBHOOKS_OFF"]] as const) {
    assert.ok(failing(evaluate({ env: { ...goodEnv(), ...over } as any, facts: goodFacts(), mode: "SANDBOX_ONLY" })).includes(id), id);
  }
  const same = key();
  const w = evaluate({ env: { ...goodEnv(), BANK_SECRETS_KEY: same, BANK_SECRETS_KEY_PREVIOUS: same }, facts: goodFacts(), mode: "SANDBOX_ONLY" });
  assert.ok(w.some((c) => c.id === "SECRETS_KEY_ROTATION" && !c.ok), "the same key twice is flagged");
});
test("a sandbox-only staging blocks if the Live switch is on or any Live connection is active; the rehearsal mode needs the switch, a recorded owner consent, and at most one Live connection", () => {
  assert.ok(failing(evaluate({ env: { ...goodEnv(), BANK_LIVE_ENABLED: "true" }, facts: goodFacts(), mode: "SANDBOX_ONLY" })).includes("LIVE_OFF"));
  assert.ok(failing(evaluate({ env: goodEnv(), facts: { ...goodFacts(), activeLive: 1 }, mode: "SANDBOX_ONLY" })).includes("NO_ACTIVE_LIVE"));
  const r = (env: any, facts = goodFacts()) => failing(evaluate({ env: { ...goodEnv(), ...env }, facts, mode: "LIVE_REHEARSAL" }));
  assert.deepEqual(r({}).sort(), ["LIVE_ON_FOR_REHEARSAL", "OWNER_CONSENT_ACK"]);
  assert.deepEqual(r({ BANK_LIVE_ENABLED: "true", BANK_LIVE_OWNER_CONSENT: "recorded" }), []);
  assert.deepEqual(r({ BANK_LIVE_ENABLED: "true", BANK_LIVE_OWNER_CONSENT: "recorded" }, { ...goodFacts(), activeLive: 2 }), ["ONE_LIVE_AT_MOST"]);
});
test("the schema must have every column, index, constraint and row level security the integration relies on; plain-text secrets block", () => {
  const f = goodFacts();
  f.columns.BankConnection = f.columns.BankConnection.filter((c) => c !== "syncFloorAt");
  f.indexes = f.indexes.filter((i) => i !== "AccountingBankTransaction_conn_apitxn_uq");
  f.constraints = f.constraints.filter((c) => c !== "BankConnection_polling_token_chk");
  f.rls.BankConnection = false; f.unencryptedSecrets = 2;
  const ids = failing(evaluate({ env: goodEnv(), facts: f, mode: "SANDBOX_ONLY" }));
  for (const id of ["COLUMNS_BankConnection", "INDEX_AccountingBankTransaction_conn_apitxn_uq", "CONSTRAINT_BankConnection_polling_token_chk", "RLS_BankConnection", "NO_PLAINTEXT_SECRETS"]) assert.ok(ids.includes(id), id);
  assert.ok(failing(evaluate({ env: goodEnv(), facts: null, mode: "SANDBOX_ONLY", dbError: "connect ECONNREFUSED" })).includes("DB_REACHABLE"));
});
test("polling interval and staging naming are warnings for a person, never silent", () => {
  const cs = evaluate({ env: { ...goodEnv(), BANK_POLL_SECONDS: "5", DATABASE_URL: "postgresql://u:p@db.example.com/tracking" }, facts: goodFacts(), mode: "SANDBOX_ONLY" });
  assert.ok(cs.some((c) => c.id === "POLL_SECONDS" && !c.ok && c.severity === "WARN"));
  assert.ok(cs.some((c) => c.id === "DB_LOOKS_LIKE_STAGING" && !c.ok && c.severity === "WARN"));
  assert.deepEqual(failing(cs), []);
});

console.log(`\n${passed} tests passed (bank preflight rules)`);
