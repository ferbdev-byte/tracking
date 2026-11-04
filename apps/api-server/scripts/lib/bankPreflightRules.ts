/** Pure rules of the staging pre-flight: no I/O, so they can be tested. Nothing here ever returns or prints a secret. */
export type Severity = "FAIL" | "WARN";
export type Check = { id: string; ok: boolean; severity: Severity; message: string };
export type Facts = {
  columns: Record<string, string[]>;
  indexes: string[];
  constraints: string[];
  rls: Record<string, boolean>;
  activeLive: number | null;
  activeSandbox: number | null;
  unencryptedSecrets: number | null;
};
export type Mode = "SANDBOX_ONLY" | "LIVE_REHEARSAL";

export const redactUrl = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.username ? u.username + ":***@" : ""}${u.host}${u.pathname}`;
  } catch {
    return url ? "(unreadable URL)" : "(DATABASE_URL is not set)";
  }
};
const hostOf = (url: string) => { try { return new URL(url).hostname.toLowerCase(); } catch { return ""; } };

/** What the migrations must have created before any connection is activated. */
export const REQUIRED = {
  columns: {
    BankConnection: ["ingestMode", "nextSyncAt", "syncFailures", "syncCursorAt", "syncFloorAt", "syncLeaseUntil", "syncLeaseBy", "apiTokenEnc", "apiVerifiedAt", "accountNumberHash", "providerAccountRef", "shareScope", "environment"],
    AccountingBankTransaction: ["apiTxnId", "webhookTxnId", "scope", "verification", "isSandbox", "visibility", "classification", "classificationNote", "movementId"],
    AccountingEntry: ["createdFromBankTxId", "postedDirectly"],
    AccountingMovement: ["accountId"],
  } as Record<string, string[]>,
  indexes: ["AccountingBankTransaction_conn_apitxn_uq", "AccountingEntry_createdFromBankTxId_key"],
  constraints: ["BankConnection_polling_token_chk", "BankConnection_live_proof_chk", "AccountingBankTransaction_class_chk", "AccountingEntry_direct_not_payroll_chk"],
  rlsTables: ["BankConnection", "BankWebhookInbox", "AccountingFundingTransfer"],
};

export function evaluate(input: { env: Record<string, string | undefined>; facts: Facts | null; mode: Mode; dbError?: string | null }): Check[] {
  const { env, facts, mode } = input;
  const out: Check[] = [];
  const add = (id: string, ok: boolean, message: string, severity: Severity = "FAIL") => out.push({ id, ok, severity, message });

  const prodHosts = String(env.BANK_PREFLIGHT_PRODUCTION_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  const url = env.DATABASE_URL ?? "";
  const host = hostOf(url);
  add("DB_SET", Boolean(url) && Boolean(host), "DATABASE_URL is set and readable.");
  add("PROD_HOSTS_DECLARED", prodHosts.length > 0, "BANK_PREFLIGHT_PRODUCTION_HOSTS lists the production database host(s), so this check can refuse them (set it before using this script).", "WARN");
  add("DB_NOT_PRODUCTION", !(host && prodHosts.includes(host)), `The target database host is NOT one of the declared production hosts (${prodHosts.length} declared).`);
  // looks at the host and database name only (the scheme "postgresql" itself contains "stg")
  const where = (() => { try { const u = new URL(url); return `${u.hostname}${u.pathname}`; } catch { return ""; } })();
  add("DB_LOOKS_LIKE_STAGING", /stag|stg|test|rehears/i.test(where), "The database name or host says staging/test.", "WARN");

  const key = env.BANK_SECRETS_KEY ? Buffer.from(env.BANK_SECRETS_KEY, "base64") : Buffer.alloc(0);
  add("SECRETS_KEY", key.length === 32, "BANK_SECRETS_KEY is a 32-byte base64 key (provider tokens can be stored encrypted).");
  const prev = env.BANK_SECRETS_KEY_PREVIOUS ? Buffer.from(env.BANK_SECRETS_KEY_PREVIOUS, "base64") : null;
  add("SECRETS_KEY_ROTATION", !prev || (prev.length === 32 && !prev.equals(key)), "BANK_SECRETS_KEY_PREVIOUS, if set, is a different valid 32-byte key.", "WARN");
  add("JWT_SECRET", String(env.JWT_SECRET ?? "").length >= 32, "JWT_SECRET is at least 32 characters.");
  add("NODE_ENV", env.NODE_ENV === "production", "NODE_ENV=production (staging should behave like production).", "WARN");
  add("CORS_HTTPS", /^https:\/\//i.test(String(env.CORS_ORIGIN ?? "")), "CORS_ORIGIN is an https:// address of the staging web app.", "WARN");

  const poll = Number(env.BANK_POLL_SECONDS ?? 45);
  add("POLL_SECONDS", Number.isFinite(poll) && poll >= 30 && poll <= 60, "BANK_POLL_SECONDS is between 30 and 60 (SePay allows 3 requests per second).", "WARN");
  add("POLLING_ON", env.BANK_POLLING_ENABLED !== "false", "BANK_POLLING_ENABLED is not 'false' (otherwise nothing is ever synced).", "WARN");
  add("WEBHOOKS_OFF", env.BANK_WEBHOOKS_ENABLED !== "true", "BANK_WEBHOOKS_ENABLED is off: polling is the chosen path and the webhook endpoint must not be reachable.");

  if (mode === "SANDBOX_ONLY") add("LIVE_OFF", env.BANK_LIVE_ENABLED !== "true", "BANK_LIVE_ENABLED is OFF: this staging can only use SePay Test mode.");
  else {
    add("LIVE_ON_FOR_REHEARSAL", env.BANK_LIVE_ENABLED === "true", "BANK_LIVE_ENABLED=true (required to activate ONE real connection on staging).");
    add("OWNER_CONSENT_ACK", env.BANK_LIVE_OWNER_CONSENT === "recorded", "BANK_LIVE_OWNER_CONSENT=recorded: a person confirms the account OWNER agreed (the written evidence is entered in Tracking when the connection is activated).");
  }

  if (!facts) {
    add("DB_REACHABLE", false, input.dbError ? `Could not read the database schema (${input.dbError}).` : "The database schema was not read.");
    return out;
  }
  add("DB_REACHABLE", true, "The database schema was read (catalog tables only, no business data).");
  for (const [table, cols] of Object.entries(REQUIRED.columns)) {
    const have = new Set(facts.columns[table] ?? []);
    const missing = cols.filter((c) => !have.has(c));
    add(`COLUMNS_${table}`, missing.length === 0, missing.length ? `${table} is missing column(s): ${missing.join(", ")}. Apply the migrations in order.` : `${table} has every column the bank integration needs.`);
  }
  const idx = new Set(facts.indexes), con = new Set(facts.constraints);
  for (const i of REQUIRED.indexes) add(`INDEX_${i}`, idx.has(i), idx.has(i) ? `Index ${i} exists (duplicate protection).` : `Index ${i} is missing: duplicates would not be blocked by the database.`);
  for (const c of REQUIRED.constraints) add(`CONSTRAINT_${c}`, con.has(c), con.has(c) ? `Constraint ${c} exists.` : `Constraint ${c} is missing.`);
  for (const t of REQUIRED.rlsTables) add(`RLS_${t}`, facts.rls[t] === true, facts.rls[t] === true ? `Row level security is on for ${t}.` : `Row level security is NOT on for ${t}.`);
  add("NO_PLAINTEXT_SECRETS", facts.unencryptedSecrets === 0, facts.unencryptedSecrets === 0 ? "No stored token or secret is in plain text." : `${facts.unencryptedSecrets ?? "?"} stored token/secret value(s) are not encrypted.`);
  if (mode === "SANDBOX_ONLY") add("NO_ACTIVE_LIVE", facts.activeLive === 0, facts.activeLive === 0 ? "No LIVE connection is active on this staging database." : `${facts.activeLive} LIVE connection(s) are ACTIVE on a staging that must stay on Test mode.`);
  else add("ONE_LIVE_AT_MOST", (facts.activeLive ?? 0) <= 1, `At most ONE LIVE connection is active for the rehearsal (found ${facts.activeLive}).`);
  return out;
}
