import { z } from 'zod';
import { prisma } from '../db';

/**
 * B250: the network a phone reports with each GPS batch. Kept as one row per person ("LocationNetwork", raw SQL like
 * "UserTotp"): the admin page shows the last upload only, so no history grows. No IP address is read or stored.
 * Bad or missing network info never fails a batch: parseUploadNetwork gives null and the batch is stored as before.
 */
export const uploadNetworkSchema = z.object({
  type: z.string().trim().min(1).max(20),
  cellularGeneration: z.string().trim().max(10).nullish(),
  carrier: z.string().trim().max(60).nullish(),
  isInternetReachable: z.boolean().nullish(),
  appState: z.enum(['foreground', 'background']).nullish(),
});
export type UploadNetwork = z.infer<typeof uploadNetworkSchema>;

export const parseUploadNetwork = (raw: unknown): UploadNetwork | null => {
  const parsed = uploadNetworkSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

/** Writes the last-upload row. Never throws and never blocks the answer to the phone. An older batch never overwrites a newer one. */
export async function saveUploadNetwork(organizationId: string, userId: string, network: UploadNetwork, deviceTimes: Date[], now = new Date()): Promise<void> {
  try {
    if (deviceTimes.length === 0) return;
    const newest = new Date(Math.max(...deviceTimes.map(d => d.getTime())));
    if (Number.isNaN(newest.getTime())) return;
    const lagMs = Math.max(0, Math.min(2147483647, now.getTime() - newest.getTime()));
    await prisma.$executeRaw`
      INSERT INTO "LocationNetwork" ("userId", "organizationId", "netType", "cellularGeneration", "carrier", "isInternetReachable", "appState", "lagMs", "batchSize", "deviceTime", "receivedAt")
      VALUES (${userId}, ${organizationId}, ${network.type}, ${network.cellularGeneration ?? null}, ${network.carrier ?? null}, ${network.isInternetReachable ?? null}, ${network.appState ?? null}, ${lagMs}, ${deviceTimes.length}, ${newest}, ${now})
      ON CONFLICT ("userId") DO UPDATE SET
        "netType" = EXCLUDED."netType", "cellularGeneration" = EXCLUDED."cellularGeneration", "carrier" = EXCLUDED."carrier",
        "isInternetReachable" = EXCLUDED."isInternetReachable", "appState" = EXCLUDED."appState", "lagMs" = EXCLUDED."lagMs",
        "batchSize" = EXCLUDED."batchSize", "deviceTime" = EXCLUDED."deviceTime", "receivedAt" = EXCLUDED."receivedAt"
      WHERE "LocationNetwork"."deviceTime" <= EXCLUDED."deviceTime" AND "LocationNetwork"."organizationId" = EXCLUDED."organizationId"`;
  } catch {
    console.error('[LocationNetwork] Could not save the upload network');
  }
}

const percentile = (sorted: number[], p: number) => sorted[Math.ceil(sorted.length * p) - 1];

/** GPS lag (server time minus device time) per person: p50 and p95, slowest p95 first. Negative lags (phone clock ahead) are left out. */
export function lagByUser(rows: Array<{ userId: string; deviceTime: Date; serverTime: Date }>, limit = 8) {
  const byUser = new Map<string, number[]>();
  for (const row of rows) {
    const ms = row.serverTime.getTime() - row.deviceTime.getTime();
    if (ms < 0) continue;
    const list = byUser.get(row.userId);
    if (list) list.push(ms); else byUser.set(row.userId, [ms]);
  }
  return [...byUser.entries()]
    .map(([userId, list]) => { list.sort((a, b) => a - b); return { userId, sampleCount: list.length, p50Ms: percentile(list, 0.5), p95Ms: percentile(list, 0.95) }; })
    .sort((a, b) => b.p95Ms - a.p95Ms)
    .slice(0, limit);
}

export type LastUploadNetwork = {
  type: string | null; cellularGeneration: string | null; carrier: string | null; isInternetReachable: boolean | null;
  appState: string | null; lagMs: number | null; batchSize: number; deviceTime: string; receivedAt: string;
};

/** The last upload's network for one person of this organisation, or null (none yet, or the table is not there). */
export async function readLastUploadNetwork(organizationId: string, userId: string): Promise<LastUploadNetwork | null> {
  try {
    const rows = await prisma.$queryRaw<Array<{ netType: string | null; cellularGeneration: string | null; carrier: string | null; isInternetReachable: boolean | null; appState: string | null; lagMs: number | null; batchSize: number; deviceTime: Date; receivedAt: Date }>>`
      SELECT "netType", "cellularGeneration", "carrier", "isInternetReachable", "appState", "lagMs", "batchSize", "deviceTime", "receivedAt"
      FROM "LocationNetwork" WHERE "userId" = ${userId} AND "organizationId" = ${organizationId}`;
    const r = rows[0];
    if (!r) return null;
    return { type: r.netType, cellularGeneration: r.cellularGeneration, carrier: r.carrier, isInternetReachable: r.isInternetReachable,
      appState: r.appState, lagMs: r.lagMs, batchSize: r.batchSize, deviceTime: r.deviceTime.toISOString(), receivedAt: r.receivedAt.toISOString() };
  } catch {
    return null;
  }
}
