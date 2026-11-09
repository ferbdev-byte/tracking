/**
 * Per-user, per-device memory of which guide topics were shown (Phase 1: localStorage only; a
 * server-side progress table is Phase 6). Pure functions so the "never nag" rule is testable.
 *
 * Rule: a topic opens automatically AT MOST ONCE per (user, topic, version). Showing it records
 * that immediately, so reloading, navigating away or ignoring it never opens it again. The
 * Guide button reopens it on demand, always.
 */
export interface GuideRecord {
  seenVersion: number;
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const guideKey = (user: string, topicId: string) => `fp_guide_v1:${user || "anonymous"}:${topicId}`;

export function readRecord(storage: StorageLike | null, key: string): GuideRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuideRecord>;
    return typeof parsed.seenVersion === "number" ? { seenVersion: parsed.seenVersion } : null;
  } catch {
    return null;
  }
}

export function writeRecord(storage: StorageLike | null, key: string, version: number): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify({ seenVersion: version }));
  } catch {
    /* storage may be blocked (private mode): the guide then simply does not auto-open */
  }
}

/**
 * True only when storage works AND the user has never seen this topic at all. A newer version of a
 * topic already seen does NOT reopen it (that would be nagging): see hasNewerVersion for the hint.
 */
export function shouldAutoOpen(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false; // cannot remember ⇒ never auto-open (would nag on every visit)
  return readRecord(storage, key) === null;
}

/** True when the user saw an older version: show a small "Mới" hint, never open by itself. */
export function hasNewerVersion(storage: StorageLike | null, key: string, version: number): boolean {
  const record = readRecord(storage, key);
  return !!record && record.seenVersion < version;
}
