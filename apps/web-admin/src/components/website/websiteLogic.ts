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

// ---- Phase 2: blog posts and the market-price list the public site shows ----

export type PostStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export const POST_STATUS_ORDER: PostStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];
export const POST_STATUS_LABEL: Record<PostStatus, string> = { DRAFT: "Bản nháp", PUBLISHED: "Đang hiển thị", ARCHIVED: "Đã ẩn" };
export const POST_STATUS_TONE: Record<PostStatus, ChipTone> = { DRAFT: "warn", PUBLISHED: "ok", ARCHIVED: "mute" };

export interface PostRow {
  id: string; slug: string; title: string; description: string; image: string | null; author: string; tags: string[]; status: PostStatus;
  publishedAt: string | null; version: number; createdAt: string; updatedAt: string; content?: string;
}
export interface PostList { rows: PostRow[]; hasMore: boolean; counts: Record<PostStatus, number> }

export function postsPath(status: PostStatus | "ALL", page: number): string {
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 0;
  return `/posts?status=${status}&page=${safePage}`;
}

/** "Hướng dẫn tiêu hủy hồ sơ" → "huong-dan-tieu-huy-ho-so": the address a post gets from its title (the screen shows it and lets it be edited). */
export function slugify(title: string): string {
  return title
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** "tiêu hủy, tài liệu" → ["tiêu hủy", "tài liệu"]: blanks dropped, repeats dropped (any letter case), at most 12, each at most 40 characters. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    if (out.length === 12) break;
  }
  return out;
}
export const tagsText = (tags: string[]): string => tags.join(", ");

/** Where a post lives on the public site (the owner opens it from the screen to see it). */
export function postUrl(siteUrl: string, slug: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/blogs/${slug}`;
}

export type Trend = "up" | "down" | "stable";
export const TREND_ORDER: Trend[] = ["up", "stable", "down"];
export const TREND_LABEL: Record<Trend, string> = { up: "Tăng", stable: "Ổn định", down: "Giảm" };
export interface PriceRow { id: string; category: string; material: string; priceMin: number; priceMax: number; unit: string; trend: Trend; isActive: boolean; version: number; createdAt: string; updatedAt: string }
export interface PriceHistory { id: string; action: "CREATED" | "PRICE" | "TREND" | "ACTIVE" | "TEXT"; detail: Record<string, any>; createdAt: string; actorId: string | null; actorName: string | null }

/** 6000 → "6.000" (thousands with a dot, the Vietnamese way). */
export const vnd = (n: number): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
export const priceRange = (min: number, max: number): string => (min === max ? vnd(min) : `${vnd(min)} – ${vnd(max)}`);

/** What a person typed in a money box ("6.000", "6 000", "6000") → a whole number, or null when it is not one. */
export function parseMoney(text: string): number | null {
  const digits = text.replace(/[.\s,]/g, "");
  if (!/^\d{1,10}$/.test(digits)) return null;
  const n = Number(digits);
  return n <= 2_000_000_000 ? n : null;
}

export function describePriceHistory(h: Pick<PriceHistory, "action" | "detail" | "actorName">): string {
  const who = h.actorName ? `${h.actorName}: ` : "";
  const d = h.detail ?? {};
  if (h.action === "CREATED") return `${who}thêm dòng giá ${priceRange(d.priceMin ?? 0, d.priceMax ?? 0)}`;
  if (h.action === "PRICE") return `${who}${priceRange(d.from?.priceMin ?? 0, d.from?.priceMax ?? 0)} → ${priceRange(d.to?.priceMin ?? 0, d.to?.priceMax ?? 0)}`;
  if (h.action === "TREND") return `${who}xu hướng ${TREND_LABEL[d.from as Trend] ?? d.from} → ${TREND_LABEL[d.to as Trend] ?? d.to}`;
  if (h.action === "ACTIVE") return `${who}${d.to ? "bật hiển thị trên web" : "ẩn khỏi web"}`;
  return `${who}đổi tên hoặc đơn vị`;
}

// ---- Phase 3: document-destruction jobs a customer looks up by code ----

export type JobStatus = "RECEIVED" | "PROCESSING" | "DESTROYED" | "COMPLETED";
export const JOB_STATUS_ORDER: JobStatus[] = ["RECEIVED", "PROCESSING", "DESTROYED", "COMPLETED"];
export const JOB_STATUS_LABEL: Record<JobStatus, string> = {
  RECEIVED: "Đã tiếp nhận", PROCESSING: "Đang tiêu hủy", DESTROYED: "Đã tiêu hủy, chờ giấy chứng nhận", COMPLETED: "Hoàn tất",
};
export const JOB_STATUS_TONE: Record<JobStatus, ChipTone> = { RECEIVED: "mute", PROCESSING: "info", DESTROYED: "warn", COMPLETED: "ok" };
/** The two services the old screen offered; any other name may still be typed. */
export const SERVICE_SUGGESTIONS = ["Tiêu hủy giấy", "Xử lý chất thải nguy hại"];

export interface JobRow {
  id: string; code: string; clientName: string; serviceType: string; status: JobStatus; videoUrl: string | null; certificateUrl: string | null;
  version: number; createdAt: string; updatedAt: string;
}
export interface JobList { rows: JobRow[]; hasMore: boolean; counts: Record<JobStatus, number> }

export function jobsPath(status: JobStatus | "ALL", page: number, q: string): string {
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 0;
  const search = q.trim() ? `&q=${encodeURIComponent(q.trim().slice(0, 60))}` : "";
  return `/destruction?status=${status}&page=${safePage}${search}`;
}

/** The usual next step, offered as the main button. */
export function nextJobStatus(status: JobStatus): JobStatus | null {
  return ({ RECEIVED: "PROCESSING", PROCESSING: "DESTROYED", DESTROYED: "COMPLETED", COMPLETED: null } as Record<JobStatus, JobStatus | null>)[status];
}

/** A link the customer will be sent to: https only, no spaces. Empty is fine (no link). */
export function httpsLinkProblem(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  if (t.length > 600 || /\s/.test(t) || !/^https:\/\/[^/\s]+/i.test(t)) return "Đường dẫn phải bắt đầu bằng https:// và không có khoảng trắng.";
  return null;
}

/** "Hoàn tất" is only offered once the certificate link is there. */
export const canComplete = (certificateUrl: string): boolean => certificateUrl.trim() !== "" && httpsLinkProblem(certificateUrl) === null;

/** Shown once, with the key; it tells the owner exactly what to do with it. */
export const KEY_INSTRUCTIONS = [
  "Sao chép khóa này ngay: chỉ hiện một lần, hệ thống không lưu bản đọc được.",
  "Trong Vercel của web, thêm biến môi trường TRACKING_SITE_KEY bằng khóa này, và TRACKING_API_URL bằng địa chỉ API của tracking.",
  "Việc nối web vào khóa này do bước sau của kế hoạch làm; cho tới lúc đó khóa chưa có tác dụng.",
];
