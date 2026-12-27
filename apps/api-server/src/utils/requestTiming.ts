import { AsyncLocalStorage } from 'async_hooks';
import type { NextFunction, Request, Response } from 'express';

// B255: Server-Timing on signed-in API answers (browser DevTools > Network > Timing): total = server ms for the request,
// db = ms during which at least one of its Prisma calls was open (calls side by side overlap, so it never exceeds total) and
// the count of those calls (db.ts adds them here). Anonymous answers (login, public routes) get no header, so the call count
// cannot tell whether an account exists.
// shortcut: one Prisma call with `include` may send more than one SQL statement; count calls, not statements.
export const dbTiming = new AsyncLocalStorage<{ calls: number; ms: number; open: number; since: number }>();

export function serverTiming(req: Request, res: Response, next: NextFunction) {
  const start = performance.now();
  const store = { calls: 0, ms: 0, open: 0, since: 0 };
  const writeHead = res.writeHead as (...args: unknown[]) => Response;
  res.writeHead = function (this: Response, ...args: unknown[]) {
    if ((req as { authUser?: unknown }).authUser && !res.headersSent) {
      res.setHeader('Server-Timing', `total;dur=${(performance.now() - start).toFixed(1)}, db;dur=${store.ms.toFixed(1)};desc="queries=${store.calls}"`);
    }
    return writeHead.apply(this, args);
  } as Response['writeHead'];
  dbTiming.run(store, next);
}
