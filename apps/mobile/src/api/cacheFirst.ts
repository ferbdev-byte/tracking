// Cache-first reads (owner 06/11/2026: "nhẹ, mượt, không delay"): a screen shows the last answer at once and refreshes in
// the background, and two screens asking for the same thing share one request. Memory only, keyed per signed-in user and
// never written to disk, so company money figures do not stay on the phone after the app closes.
type Entry<T> = { at: number; value: T };
const store = new Map<string, Entry<unknown>>();
const running = new Map<string, Promise<unknown>>();

/** The last good answer for this key and when it arrived, or undefined. */
export function peek<T>(key: string): Entry<T> | undefined {
  return store.get(key) as Entry<T> | undefined;
}

/** Runs `load` once per key at a time (callers share the request) and keeps a good answer for the next screen. */
export function share<T>(key: string, load: () => Promise<T>): Promise<T> {
  const current = running.get(key) as Promise<T> | undefined;
  if (current) return current;
  const next = load().then(value => { store.set(key, { at: Date.now(), value }); return value; });
  running.set(key, next);
  const done = () => { running.delete(key); };
  next.then(done, done);
  return next;
}

/** Drops kept answers whose key starts with `prefix` (all of them when empty), e.g. after a decision changes a list. */
export function forget(prefix = '') {
  for (const key of Array.from(store.keys())) if (key.startsWith(prefix)) store.delete(key);
}
