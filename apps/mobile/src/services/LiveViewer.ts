/**
 * B239 "someone is watching" mode. While an admin has this employee's page open the server says so (socket `live_viewer`,
 * or `liveViewerMs` in the answer to a location batch) and each new fix is uploaded at once instead of every 5 s.
 * It never starts tracking: it only changes how fast points that are already being collected leave the phone.
 */
export const LIVE_VIEWER_MAX_MS = 2 * 60 * 1000; // the mode ends by itself, whatever the server sent
export const LIVE_SYNC_MIN_INTERVAL_MS = 1000;
// The only upload rhythms the app takes from the server: 1 s gap while one employee's page is open, and 5 s for the
// dashboard, which is the normal rhythm. The app does not trust any other number.
export const LIVE_TEAM_INTERVAL_MS = 5000;
// The gap the app keeps between uploads while an employee's page is open (owner's rule: every 2-3 s). Kept apart from the
// server's 1 s signal above so old servers keep working; also keeps a 15-minute watch far below the server's location budget.
export const LIVE_UPLOAD_GAP_MS = 2500;

let viewerUntil = 0;
let signalUntil = 0; // any accepted viewer signal (page or dashboard) is current until then

/**
 * False for a message the app does not accept (unknown rhythm, junk duration): everything stays as it was.
 * The dashboard rhythm changes nothing and never shortens a faster one that is still running.
 */
export const noteLiveViewer = (ttlMs: unknown, everyMs: unknown, now = Date.now()): boolean => {
  const ms = Number(ttlMs);
  if (!Number.isFinite(ms) || ms <= 0 || (everyMs !== LIVE_SYNC_MIN_INTERVAL_MS && everyMs !== LIVE_TEAM_INTERVAL_MS)) return false;
  if (everyMs === LIVE_SYNC_MIN_INTERVAL_MS) viewerUntil = now + Math.min(ms, LIVE_VIEWER_MAX_MS);
  return true;
};

export const liveViewerActive = (now = Date.now()): boolean => {
  if (viewerUntil - now > LIVE_VIEWER_MAX_MS) viewerUntil = 0; // the phone clock went back: the mode ends instead of stretching
  return now < viewerUntil;
};

/** True only for the first accepted signal after nobody was watching: the phone then answers once with a fresh position. */
export const isNewViewer = (ttlMs: unknown, now = Date.now()): boolean => {
  const fresh = now >= signalUntil || signalUntil - now > LIVE_VIEWER_MAX_MS;
  signalUntil = now + Math.min(Number(ttlMs) || 0, LIVE_VIEWER_MAX_MS);
  return fresh;
};

export type LiveFix = { latitude: number; longitude: number; accuracy: number; time: number };

const POOR_ACCURACY_M = 50;
const POOR_AFTER_GOOD_MS = 10000;
const MAX_SPEED_MPS = 160 / 3.6;

let lastGood: LiveFix | null = null;
let rejected: LiveFix | null = null; // the last accurate fix that was dropped, to tell a wrong anchor from a single jump

const metersBetween = (a: LiveFix, b: LiveFix): number => {
  const rad = Math.PI / 180, dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

/**
 * False for a fix that would make the dot jump: accuracy worse than 50 m within 10 s of a good fix, or a move faster than 160 km/h
 * from the last good fix. Fixes are dropped, never moved, so nothing lags (B228). A wrong anchor (a coarse network fix far off
 * when tracking starts) costs one fix: two dropped accurate fixes in a row that agree with each other move the anchor.
 */
export const keepLiveFix = (fix: LiveFix): boolean => {
  const prev = lastGood;
  const accurate = fix.accuracy <= POOR_ACCURACY_M;
  if (prev && fix.time > prev.time) {
    const elapsedMs = fix.time - prev.time;
    if (!accurate && elapsedMs < POOR_AFTER_GOOD_MS) return false;
    if (metersBetween(prev, fix) / (elapsedMs / 1000) > MAX_SPEED_MPS) {
      const before = rejected;
      const agrees = accurate && before !== null && fix.time > before.time
        && metersBetween(before, fix) / ((fix.time - before.time) / 1000) <= MAX_SPEED_MPS;
      if (!agrees) {
        if (accurate) rejected = fix;
        return false;
      }
    }
  }
  rejected = null;
  if (accurate && (!prev || fix.time > prev.time)) lastGood = fix;
  return true;
};

export const resetLiveViewerForTest = (): void => { viewerUntil = 0; signalUntil = 0; lastGood = null; rejected = null; };
