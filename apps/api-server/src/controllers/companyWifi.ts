import { Response } from 'express';
import { prisma } from '../db';
import { AuthorizedRequest } from '../middleware/authorization';
import * as wifi from '../services/companyWifi';

/** B254: /admin/company-wifi. The role (SUPER_ADMIN, IT, ADMIN) is checked in the service; every query carries the caller's organisation. */
function run(fn: (req: AuthorizedRequest) => Promise<unknown>) {
  return async (req: AuthorizedRequest, res: Response) => {
    try {
      res.json(await fn(req));
    } catch (error: any) {
      if (error instanceof wifi.WifiError) return res.status(error.status).json({ error: error.message, code: error.code });
      console.error('[company-wifi] failed:', error?.message || error);
      res.status(500).json({ error: 'Chưa làm được. Thử lại sau.' });
    }
  };
}

const actor = (req: AuthorizedRequest) => ({ id: req.authUser!.id, organizationId: req.authUser!.organizationId, role: wifi.roleCode(req) });

export const listCompanyWifi = run((req) => wifi.listWifi(prisma, actor(req)));
export const saveCompanyWifi = run((req) => prisma.$transaction((tx) => wifi.saveWifi(tx, actor(req), req.body)));
export const removeCompanyWifi = run((req) => prisma.$transaction((tx) => wifi.removeWifi(tx, actor(req), String(req.params.id))));
