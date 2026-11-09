import type { ChipTone } from "../calm/Chip";

/** Website admin, phase 1: requests for advice sent from the public site. Pure helpers, no network. */
export type LeadStatus = "NEW" | "CONTACTED" | "QUOTED" | "WON" | "LOST" | "SPAM";
export type StatusFilter = "ALL" | LeadStatus;

export const STATUS_ORDER: LeadStatus[] = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST", "SPAM"];
export const STATUS_LABEL: Record<LeadStatus, string> = { NEW: "Mới", CONTACTED: "Đã liên hệ", QUOTED: "Đã báo giá", WON: "Thành công", LOST: "Mất", SPAM: "Thư rác" };
export const STATUS_TONE: Record<LeadStatus, ChipTone> = { NEW: "warn", CONTACTED: "info", QUOTED: "info", WON: "ok", LOST: "mute", SPAM: "danger" };

export interface Lead {
  id: string; name: string; phone: string | null; email: string | null; company: string | null; service: string | null; message: string;
  source: string; status: LeadStatus; assignedTo: string | null; assignedName: string | null; note: string; version: number; createdAt: string; updatedAt: string;
}
export interface LeadHistory { id: string; action: "CREATED" | "STATUS" | "ASSIGN" | "NOTE"; detail: Record<string, any>; createdAt: string; actorId: string | null; actorName: string | null }
export interface LeadList { rows: Lead[]; hasMore: boolean; counts: Record<LeadStatus, number> }
export interface Site { id: string; name: string; keyPrefix: string; isActive: boolean; createdAt: string; rotatedAt: string | null; lastUsedAt: string | null }

export const SOURCE_LABEL: Record<string, string> = { FORM: "Form trên web", ZALO: "Zalo", OTHER: "Khác" };

/** Path (after /api/v1/website) of the list call. A bad page is clamped to the first one. */
export function leadsPath(status: StatusFilter, page: number): string {
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 0;
  return `/leads?status=${status}&page=${safePage}`;
}

/** 0901234567 → 0901 234 567 (the usual way a Vietnamese number is read); anything else is shown as it is. */
export function phoneLabel(phone: string): string {
  const digits = phone.replace(/\s+/g, "");
  if (/^0\d{9}$/.test(digits)) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  if (/^0\d{10}$/.test(digits)) return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
  return phone;
}

/** How to reach the visitor: the phone number if there is one, otherwise the e-mail (the site's forms allow either). */
export function contactLine(lead: Pick<Lead, "phone" | "email">): string {
  return lead.phone ? phoneLabel(lead.phone) : lead.email || "Chưa có cách liên hệ";
}

export function sinceLabel(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return "vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
}

/** The one step that usually comes next, offered as the main button; every status stays reachable. */
export function nextStatus(status: LeadStatus): LeadStatus | null {
  return ({ NEW: "CONTACTED", CONTACTED: "QUOTED", QUOTED: "WON", WON: null, LOST: null, SPAM: null } as Record<LeadStatus, LeadStatus | null>)[status];
}

const label = (s: string) => STATUS_LABEL[s as LeadStatus] ?? s;
export function describeHistory(h: Pick<LeadHistory, "action" | "detail" | "actorName">): string {
  const who = h.actorName ? `${h.actorName}: ` : "";
  if (h.action === "CREATED") return "Khách gửi yêu cầu từ " + (SOURCE_LABEL[h.detail?.source] ?? "web").toLowerCase();
  if (h.action === "STATUS") return `${who}${label(h.detail?.from)} → ${label(h.detail?.to)}`;
  if (h.action === "ASSIGN") return `${who}${h.detail?.to ? "giao người phụ trách" : "bỏ người phụ trách"}`;
  return `${who}cập nhật ghi chú`;
}

/** Shown once, with the key; it tells the owner exactly what to do with it. */
export const KEY_INSTRUCTIONS = [
  "Sao chép khóa này ngay: chỉ hiện một lần, hệ thống không lưu bản đọc được.",
  "Trong Vercel của web, thêm biến môi trường TRACKING_SITE_KEY bằng khóa này, và TRACKING_API_URL bằng địa chỉ API của tracking.",
  "Việc nối web vào khóa này do bước sau của kế hoạch làm; cho tới lúc đó khóa chưa có tác dụng.",
];
