/**
 * The web addresses the browser apps may call the API from.
 * CORS_ORIGIN (comma separated) stays the place for any address; the company's own web admin address is also built in, so it keeps
 * working without a change on the hosting dashboard. No CORS_ORIGIN, or "*" in it, still means "allow all" (the callers decide that).
 */
export const COMPANY_WEB_ORIGINS = ["https://admin.baolongscrap.vn"];

export function allowedWebOrigins(corsOriginEnv: string | undefined): string[] | null {
  if (!corsOriginEnv) return null;
  const listed = corsOriginEnv.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return Array.from(new Set([...listed, ...COMPANY_WEB_ORIGINS]));
}
