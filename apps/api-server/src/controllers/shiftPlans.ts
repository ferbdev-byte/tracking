import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import * as plans from '../services/shiftPlans';

/** B116 GĐ2: /admin/shift-plans. Permission schedule.manage is checked on the route; every query carries the caller's organisation. */
function run(fn: (req: AuthorizedRequest) => Promise<unknown>) {
  return async (req: AuthorizedRequest, res: Response) => {
    try {
      res.json(await fn(req));
    } catch (error: any) {
      if (error instanceof plans.ShiftPlanError) return res.status(error.status).json({ error: error.message, code: error.code });
      console.error('[shift-plans] failed:', error?.message || error);
      res.status(500).json({ error: 'Chưa lưu được ca làm. Thử lại sau.' });
    }
  };
}

const actor = (req: AuthorizedRequest) => ({ id: req.authUser!.id, organizationId: req.authUser!.organizationId });

export const listShiftPlans = run((req) => plans.list(prisma, actor(req)));
export const createShiftPlan = run((req) => prisma.$transaction((tx) => plans.create(tx, actor(req), req.body)));
export const updateShiftPlan = run((req) => prisma.$transaction((tx) => plans.update(tx, actor(req), String(req.params.id), req.body)));
export const assignShiftPlan = run((req) => prisma.$transaction((tx) => plans.assign(tx, actor(req), req.body)));
