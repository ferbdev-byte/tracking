import assert from "node:assert/strict";
import { COMPANY_WEB_ORIGINS, allowedWebOrigins } from "../src/utils/corsOrigins";

// no CORS_ORIGIN at all: the callers keep treating that as "allow all"
assert.equal(allowedWebOrigins(undefined), null);
assert.equal(allowedWebOrigins(""), null);

// the listed addresses stay (lower-cased, trimmed) and the company's own web admin address is always added
const listed = allowedWebOrigins(" https://Fieldpulse-Baolong.vercel.app , http://localhost:3000 ,, ");
assert.ok(listed);
assert.ok(listed!.includes("https://fieldpulse-baolong.vercel.app"));
assert.ok(listed!.includes("http://localhost:3000"));
assert.ok(listed!.includes("https://admin.baolongscrap.vn"));
assert.equal(listed!.length, 3, "no empty entries");

// it is not listed twice when CORS_ORIGIN already has it, and "*" keeps its meaning
assert.equal(allowedWebOrigins("https://admin.baolongscrap.vn").length, 1);
assert.ok(allowedWebOrigins("*")!.includes("*"));

// only the exact address is allowed: a look-alike or another subdomain is not
for (const origin of COMPANY_WEB_ORIGINS) assert.match(origin, /^https:\/\/[a-z0-9.-]+$/);
for (const bad of ["https://admin.baolongscrap.vn.evil.example", "http://admin.baolongscrap.vn", "https://evil-admin.baolongscrap.vn", "https://baolongscrap.vn"]) {
  assert.ok(!allowedWebOrigins("https://fieldpulse-baolong.vercel.app")!.includes(bad), bad);
}

console.log("PASS: cors origins (listed addresses kept, the company's web admin address added once, only exact matches)");
