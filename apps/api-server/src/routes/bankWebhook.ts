import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../db";
import { receiveWebhook, processInbox, verifyAllPending } from "../services/bank/ingest";

/**
 * PUBLIC endpoint for bank providers. It is mounted BEFORE the JSON body parser because the signature is computed over
 * the raw bytes. Nothing is stored unless the request authenticates against the secret of that specific connection.
 */
const router = Router();
// INACTIVE BY DEFAULT. The webhook path is kept as a fallback to polling; it only answers when an operator sets BANK_WEBHOOKS_ENABLED=true.
// Until then the endpoint does not exist as far as any caller can tell, and no polling connection ever needs it.
export const webhooksEnabled = () => process.env.BANK_WEBHOOKS_ENABLED === "true";
router.use((_req, res, next) => (webhooksEnabled() ? next() : void res.status(404).json({ success: false })));
router.post(
  "/:connectionId",
  rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false, keyGenerator: (req) => String(req.params.connectionId), message: { success: false } }),
  express.raw({ type: () => true, limit: "256kb" }),
  async (req, res) => {
    try {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const result = await receiveWebhook(prisma, req.params.connectionId, body, req.headers as Record<string, string>);
      res.status(result.status).json(result.body);
      // answer first, process right after: the provider only needs to know we received it
      if (result.status === 200) setImmediate(() => void processInbox(prisma, { limit: 10 }).then(() => verifyAllPending(prisma)).catch(() => undefined));
    } catch {
      res.status(503).json({ success: false });
    }
  },
);
export default router;
