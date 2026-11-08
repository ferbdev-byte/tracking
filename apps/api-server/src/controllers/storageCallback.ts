/**
 * Google sends the SUPER_ADMIN's browser back here after "Kết nối Google Drive" (Kế toán › Thiết lập › Lưu trữ). The route is
 * public because the browser arrives without our token: the signed, 10-minute state says who asked and for which company, and
 * `finish` checks that this person is still an active SUPER_ADMIN there. The browser is then sent back to the web page with
 * only "ok" or an error code — never the Google code or any token in the address.
 */
import { Request, Response } from "express";
import { prisma } from "../db";
import * as fileStore from "../services/storage/fileStore";
import { AccountingError } from "../services/accounting/rules";
import { logUnexpected } from "../utils/safeErrorLog";

const FALLBACK_WEB = "https://fieldpulse-baolong.vercel.app";
/** The web app's address: the first https origin allowed by CORS (else a local test web, localhost first), else production. */
export const webOrigin = () => {
  const origins = (process.env.CORS_ORIGIN || "").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter((s) => /^https?:\/\/[^*\s]+$/.test(s));
  return origins.find((s) => s.startsWith("https://")) || origins.find((s) => s.startsWith("http://localhost:")) || origins[0] || FALLBACK_WEB;
};

export async function googleDriveCallback(req: Request, res: Response) {
  let to = "drive=ok";
  try {
    await fileStore.finish(prisma, req.query);
  } catch (error) {
    const code = error instanceof AccountingError ? String(error.extra?.code || "DRIVE_ERROR") : "DRIVE_UNAVAILABLE";
    if (!(error instanceof AccountingError)) logUnexpected("storage", req, error);
    to = `drive=error&code=${encodeURIComponent(code)}`;
  }
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.redirect(302, `${webOrigin()}/accounting/accounts?${to}#luu-tru`);
}
