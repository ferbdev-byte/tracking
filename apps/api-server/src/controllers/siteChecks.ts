import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import * as site from '../services/siteCheck';

/** B116 GĐ2: /admin/site-checks and /admin/site-assignments. Permission is checked on the route; every query carries the caller's organisation. */
function run(fn: (req: AuthorizedRequest) => Promise<unknown>) {
  return async (req: AuthorizedRequest, res: Response) => {
    try {
      res.json(await fn(req));
    } catch (error: any) {
      if (error instanceof site.SiteCheckError) return res.status(error.status).json({ error: error.message, code: error.code });
      console.error('[site-checks] failed:', error?.message || error);
      res.status(500).json({ error: 'Chưa làm được. Thử lại sau.' });
    }
  };
}

const actor = (req: AuthorizedRequest) => ({ id: req.authUser!.id, organizationId: req.authUser!.organizationId });

export const listSiteChecks = run((req) => site.listChecks(prisma, actor(req), { waitingOnly: req.query.waiting === '1' }));
export const reviewSiteCheck = run((req) => prisma.$transaction((tx) => site.review(tx, actor(req), String(req.params.attendanceId), req.body)));
export const listSiteAssignments = run((req) => site.listAssignments(prisma, actor(req)));
export const assignSite = run((req) => prisma.$transaction((tx) => site.assign(tx, actor(req), req.body)));
