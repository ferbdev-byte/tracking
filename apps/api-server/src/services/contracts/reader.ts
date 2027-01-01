/**
 * B266 phase 2: the contract reader, on the server. A port of the fast reader B266-doc measured on 29 made-up papers
 * (C:/Orca/_tam/b266/doc/doc-nhanh.mjs + doc-hop-dong.mjs): fields filled p95 2.1 s, 0 invented values.
 *  1. A PDF with a text layer: the text is pulled out here (pdfjs) and rules take the number, dates, partner and value; the fields
 *     the rules are not sure of go to Haiku on that text (no image sent).
 *  2. A scanned PDF or a photo: Haiku reads it streamed, in two calls side by side (the dates / the rest).
 *  3. Owner 31/12/2026 06:25 (accuracy first, speed second): the fast reading only pre-fills, greyed, and Lưu waits. Two readings run
 *     in the background: Sonnet with the measured prompt (`readCheck`, the result) and Opus on its own with another prompt
 *     (`readSecond`), which also copies out the words of a paper that has no text layer. A field is green only when both readings
 *     agree exactly (tone marks count) and its quote is found word for word in the PDF text or that copy (`verify`).
 * Hard rules, in code (`afterCheck`): a field not on the paper stays empty, a value without the words it was read from is dropped,
 * a date or amount that is not in those words is marked unsure, a term must be written on the paper; an end date worked out from
 * start date + term, or a term worked out from the two dates when the paper writes none, is always yellow. Nothing here writes to the database.
 * The prompts are the measured ones, word for word; change them only with a new measurement.
 */
import { pathToFileURL } from "url";

export const FAST_MODEL = process.env.CONTRACT_FAST_MODEL || "claude-haiku-5-5";
export const CHECK_MODEL = process.env.CONTRACT_CHECK_MODEL || "claude-sonnet-5-5";
export const SECOND_MODEL = process.env.CONTRACT_SECOND_MODEL || "claude-opus-5-5";
export const readerEnabled = () => (process.env.ANTHROPIC_API_KEY ?? "").length >= 20;

// ---- the reader's own field names (as in the prompts) and the admin's ----
export const TRUONG = ["ten", "so_hd", "doi_tac", "ngay_ky", "ngay_hieu_luc", "ngay_ket_thuc", "thoi_han", "gia_tri"] as const;
type Truong = (typeof TRUONG)[number];
export const FIELDS = ["title", "number", "party", "signedDate", "startDate", "term", "endDate", "value"] as const;
export type Field = (typeof FIELDS)[number];
const TO_FIELD: Record<Truong, Field> = { ten: "title", so_hd: "number", doi_tac: "party", ngay_ky: "signedDate", ngay_hieu_luc: "startDate", ngay_ket_thuc: "endDate", thoi_han: "term", gia_tri: "value" };
type Sure = "cao" | "vua" | "thap";
type Term = { so: number; don_vi: "ngay" | "thang" | "nam" };
type O = { gia_tri: any; do_chac: Sure; trich: string | null; tu_tinh?: boolean };
export interface Checked { loai: "hop_dong" | "khac"; khong_co_so: boolean; ket_thuc_tu_tinh: boolean; ghi_chu: string; truong: Record<Truong, O>; canh_bao: string[]; can_kiem: { truong: string; ly: string }[] }

/** What the admin shows: '' for a field the paper does not give; dates YYYY-MM-DD, value digits, term in words ("12 tháng"). */
export interface Reading {
  values: Record<Field, string>;
  /** yellow: read without being sure, worked out, or missing where it matters */
  unsure: Field[];
  /** the words on the paper each value was read from */
  quotes: Partial<Record<Field, string>>;
  endComputed: boolean;
  /** the paper gives both dates and no term: the term was worked out from them */
  termComputed: boolean;
  /** the paper does not look like a contract */
  notContract: boolean;
  /** contracts found in the file; above 1 the first one is filled in */
  count: number;
}

const THU: Record<string, number> = { cao: 3, vua: 2, thap: 1 };
const thapHon = (a: Sure, b: Sure): Sure => ((THU[a] ?? 1) <= (THU[b] ?? 1) ? a : b);

export function fileType(buf: Buffer): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | "heic" | null {
  if (buf.subarray(0, 4).toString("latin1") === "%PDF") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (buf.subarray(4, 12).toString("latin1").startsWith("ftyp")) return "heic";
  return null;
}

// ---- hard checks after the model answers ----
const ngayHopLe = (s: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
function ngayTrongTrich(t: string | null) {
  const ra: string[] = [];
  for (const m of String(t ?? "").matchAll(/(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})/g)) ra.push(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  for (const m of String(t ?? "").matchAll(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/gi)) ra.push(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`);
  return ra;
}
const soTrongTrich = (t: string | null) => [...String(t ?? "").matchAll(/\d{1,3}(?:[.,\s]\d{3})+|\d+/g)].map((m) => Number(m[0].replace(/[.,\s]/g, "")));
function congThang(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = m - 1 + n;
  const yy = y + Math.floor(t / 12);
  const mm = ((t % 12) + 12) % 12;
  const cuoi = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(d, cuoi)).padStart(2, "0")}`;
}
/** End date = start date + term (same day of the month, or its last day). null when it cannot be worked out. */
export function endFromTerm(start: string, th: Term | null): string | null {
  if (!ngayHopLe(start) || !th || !Number.isInteger(th.so) || th.so <= 0) return null;
  if (th.don_vi === "thang") return congThang(start, th.so);
  if (th.don_vi === "nam") return congThang(start, 12 * th.so);
  if (th.don_vi === "ngay") {
    const d = new Date(start + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + th.so);
    return d.toISOString().slice(0, 10);
  }
  return null;
}
/** Term = whole months from start to end (or to the day after it, "đến hết"); otherwise the days between. null when the end is not after the start. */
export function termFromDates(start: string, end: string): Term | null {
  if (!ngayHopLe(start) || !ngayHopLe(end) || end <= start) return null;
  const e = dayNumber(end);
  for (let n = 1; n <= 1200; n++) {
    const m = dayNumber(congThang(start, n));
    if (m === e || m === e + 1) return { so: n, don_vi: "thang" };
    if (m > e + 1) break;
  }
  return { so: e - dayNumber(start), don_vi: "ngay" };
}

export function afterCheck(raw: any): Checked {
  const canhBao: string[] = [];
  // only "hop_dong" or "khac" leave here; an annex (or anything else) is "khac"
  const loai = raw?.loai === "hop_dong" || (raw?.loai === undefined && raw?.la_hop_dong === true) ? "hop_dong" : "khac";
  const kq: Checked = { loai, khong_co_so: false, ket_thuc_tu_tinh: false, ghi_chu: String(raw?.ghi_chu ?? ""), truong: {} as Record<Truong, O>, canh_bao: canhBao, can_kiem: [] };
  for (const k of TRUONG) {
    const r = raw?.truong?.[k] ?? {};
    let v: any = r.gia_tri ?? null;
    let dc: Sure = THU[r.do_chac] ? r.do_chac : "thap";
    let trich: string | null = r.trich ? String(r.trich).trim() : null;
    if (loai !== "hop_dong") v = null;
    if (typeof v === "string" && !v.trim()) v = null;
    if (v !== null && !trich) { canhBao.push(`${k}: no quote, dropped`); v = null; }
    if (v !== null) {
      if (k.startsWith("ngay_")) {
        if (!ngayHopLe(v)) { canhBao.push(`${k}: not a day, dropped`); v = null; }
        else {
          const nt = ngayTrongTrich(trich);
          // start "from the day it is signed", equal to the signing day read: the paper says so, no lower confidence
          if (k === "ngay_hieu_luc" && kq.truong.ngay_ky?.gia_tri === v && /(kể từ|tính từ|từ)\s+ngày\s+ký/i.test(trich ?? "")) { /* kept */ }
          else if (nt.length && !nt.includes(v)) { canhBao.push(`${k}: date not in quote`); dc = "thap"; }
          else if (!nt.length) dc = thapHon(dc, "vua");
        }
      } else if (k === "gia_tri") {
        if (!Number.isInteger(v) || v <= 0) { canhBao.push("gia_tri: not a positive whole number, dropped"); v = null; }
        else { const ns = soTrongTrich(trich); if (!ns.length) dc = thapHon(dc, "vua"); else if (!ns.includes(v)) { canhBao.push("gia_tri: not in quote"); dc = "thap"; } }
      } else if (k === "thoi_han") {
        if (!v || !Number.isInteger(v.so) || v.so <= 0 || !["ngay", "thang", "nam"].includes(v.don_vi)) { canhBao.push("thoi_han: wrong shape, dropped"); v = null; }
        else {
          // the term must be written on the paper (its number in the quote, "1 năm 6 tháng" = 18, or in words); worked out from two dates is invented
          const ns = soTrongTrich(trich);
          const gh = /(\d+)\s*năm\s*(?:và\s*)?(\d+)\s*tháng/i.exec(trich ?? "");
          const khop = ns.includes(v.so) || (gh && v.don_vi === "thang" && v.so === 12 * Number(gh[1]) + Number(gh[2])) || /(?<![\p{L}])(một|hai|ba|bốn|sáu|bảy|tám|chín|mười)(?![\p{L}])/iu.test(trich ?? "");
          if (!khop) { canhBao.push("thoi_han: number not in quote, dropped"); v = null; }
          else v = { so: v.so, don_vi: v.don_vi };
        }
      } else {
        v = String(v).trim();
        const chuan = (x: unknown) => String(x ?? "").normalize("NFC").toLowerCase().replace(/\s+/g, " ");
        if (!chuan(trich).includes(chuan(v))) { canhBao.push(`${k}: value not in quote`); dc = "thap"; }
      }
    }
    if (v === null) { dc = "cao"; trich = null; }
    kq.truong[k] = { gia_tri: v, do_chac: dc, trich, tu_tinh: false };
  }
  const T = kq.truong;
  kq.khong_co_so = loai === "hop_dong" && T.so_hd.gia_tri === null;
  if (loai === "hop_dong" && T.ngay_ket_thuc.gia_tri === null && T.thoi_han.gia_tri && T.ngay_hieu_luc.gia_tri) {
    const het = endFromTerm(T.ngay_hieu_luc.gia_tri, T.thoi_han.gia_tri);
    if (het) { T.ngay_ket_thuc = { gia_tri: het, do_chac: "vua", trich: T.thoi_han.trich, tu_tinh: true }; kq.ket_thuc_tu_tinh = true; }
  } else if (loai === "hop_dong" && T.thoi_han.gia_tri === null && T.ngay_hieu_luc.gia_tri && T.ngay_ket_thuc.gia_tri) {
    // owner 30/12/2026 23:29: no term on the paper but both dates: the term is worked out from them, always yellow
    const th = termFromDates(T.ngay_hieu_luc.gia_tri, T.ngay_ket_thuc.gia_tri);
    const from = [...new Set([T.ngay_hieu_luc.trich, T.ngay_ket_thuc.trich].filter(Boolean))].join(" … ");
    if (th) T.thoi_han = { gia_tri: th, do_chac: "vua", trich: from || null, tu_tinh: true };
  }
  const them = (truong: string, ly: string) => kq.can_kiem.push({ truong, ly });
  if (loai === "khac") them("loai", "not a contract");
  else {
    for (const k of TRUONG) if (T[k].gia_tri !== null && T[k].do_chac !== "cao") them(k, T[k].tu_tinh ? "worked out" : "unsure");
    for (const k of ["ten", "ngay_ket_thuc", "ngay_hieu_luc", "ngay_ky", "doi_tac"] as const) if (T[k].gia_tri === null) them(k, "missing");
  }
  return kq;
}

/**
 * Papers a reader on the Host sent back, put through the same hard rules again: the API decides, not the caller. An end date the
 * rules worked out (from start + term) or a term worked out (from the two dates) is left out so it is worked out again here, and
 * marked so, as on the first pass.
 */
export function fromHost(list: unknown): Checked[] {
  if (!Array.isArray(list) || list.length < 1 || list.length > 10) throw new Error("papers");
  const own = (o: any) => (o?.tu_tinh ? null : o);
  return list.map((c: any) => afterCheck({ ...c, truong: { ...c?.truong, ngay_ket_thuc: own(c?.truong?.ngay_ket_thuc), thoi_han: own(c?.truong?.thoi_han) } }));
}

const TERM_WORD = { ngay: "ngày", thang: "tháng", nam: "năm" } as const;
/** The checked reading in the admin's shape. */
export function toReading(list: Checked[]): Reading {
  const c = list[0];
  const values = Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>;
  const quotes: Partial<Record<Field, string>> = {};
  for (const k of TRUONG) {
    const o = c.truong[k];
    const f = TO_FIELD[k];
    if (o.gia_tri === null) continue;
    values[f] = k === "thoi_han" ? `${o.gia_tri.so} ${TERM_WORD[o.gia_tri.don_vi as Term["don_vi"]]}` : String(o.gia_tri);
    if (o.trich) quotes[f] = o.trich.slice(0, 300);
  }
  const unsure = [...new Set(c.can_kiem.map((x) => TO_FIELD[x.truong as Truong]).filter(Boolean))];
  return { values, unsure, quotes, endComputed: c.ket_thuc_tu_tinh, termComputed: !!c.truong.thoi_han.tu_tinh, notContract: c.loai !== "hop_dong", count: list.filter((x) => x.loai === "hop_dong").length };
}

// ---- rules on the text of a PDF ----
const iso = (d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
const DMY = "(\\d{1,2})\\s*[\\/.-]\\s*(\\d{1,2})\\s*[\\/.-]\\s*(\\d{4})";
const DMY_CHU = "(\\d{1,2})\\s*tháng\\s*(\\d{1,2})\\s*năm\\s*(\\d{4})";
const kDon: Record<string, Term["don_vi"]> = { "tháng": "thang", "năm": "nam", "ngày": "ngay" };
type RuleO = { gia_tri: any; trich?: string };

/** The fields the rules are sure of; a missing one goes to Haiku. null when the text is not exactly one contract. */
export function textRules(chu: string): Partial<Record<Truong, RuleO>> | null {
  const dong = chu.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const gop = dong.join(" ");
  const ra: Partial<Record<Truong, RuleO>> = {};
  const laTieuDe = (l: string) => /^HỢP ĐỒNG\b/.test(l) && l === l.toUpperCase();
  const tieuDe = dong.slice(0, 15).filter(laTieuDe);
  if (tieuDe.length !== 1 || dong.filter(laTieuDe).length !== 1) return null;
  ra.ten = { gia_tri: tieuDe[0], trich: tieuDe[0] };
  const so = dong.slice(0, 15).map((l) => /^Số\s*:\s*(.+)$/.exec(l)).find(Boolean);
  if (so) ra.so_hd = /^[.\s…_-]+$/.test(so[1]) ? { gia_tri: null } : { gia_tri: so[1].trim(), trich: so[0] };
  const ben = dong.map((l) => /^BÊN [AB]\s*:\s*(.+)$/i.exec(l)).filter(Boolean) as RegExpExecArray[];
  if (ben.length === 2 && ben.filter((m) => /BẢO LONG/i.test(m[1])).length === 1) { const k = ben.find((m) => !/BẢO LONG/i.test(m[1]))!; ra.doi_tac = { gia_tri: k[1].trim(), trich: k[0] }; }
  const kyDau = new RegExp("Hôm nay,?\\s*ngày\\s*" + DMY_CHU, "i").exec(gop);
  const kyCuoi = new RegExp("(?:^|[,\\s])ngày\\s*" + DMY_CHU + "\\s*$", "i").exec(dong[dong.length - 1]);
  const kyTrong = /Hôm nay,?\s*ngày\s*[.…_\s]*tháng/i.test(gop);
  if (kyDau) ra.ngay_ky = { gia_tri: iso(kyDau[1], kyDau[2], kyDau[3]), trich: kyDau[0] };
  else if (kyCuoi) ra.ngay_ky = { gia_tri: iso(kyCuoi[1], kyCuoi[2], kyCuoi[3]), trich: kyCuoi[0].replace(/^[,\s]+/, "") };
  else if (kyTrong) ra.ngay_ky = { gia_tri: null };
  const ky = ra.ngay_ky?.gia_tri ?? null;
  const gt = /Tổng giá trị[^.]{0,40}?\s(?:là|:)\s*(\d{1,3}(?:\.\d{3})+)\s*(?:đồng|đ|VNĐ|VND)/i.exec(gop);
  if (gt) ra.gia_tri = { gia_tri: Number(gt[1].replace(/\./g, "")), trich: gt[0] };
  let m: RegExpExecArray | null;
  if ((m = new RegExp("có hiệu lực kể từ\\s*" + DMY + "\\s*đến hết\\s*" + DMY, "i").exec(gop))) {
    ra.ngay_hieu_luc = { gia_tri: iso(m[1], m[2], m[3]), trich: m[0] }; ra.ngay_ket_thuc = { gia_tri: iso(m[4], m[5], m[6]), trich: m[0] }; ra.thoi_han = { gia_tri: null };
  } else if ((m = new RegExp("có hiệu lực kể từ\\s*ngày\\s*" + DMY_CHU + "\\s*đến hết\\s*ngày\\s*" + DMY_CHU, "i").exec(gop))) {
    ra.ngay_hieu_luc = { gia_tri: iso(m[1], m[2], m[3]), trich: m[0] }; ra.ngay_ket_thuc = { gia_tri: iso(m[4], m[5], m[6]), trich: m[0] }; ra.thoi_han = { gia_tri: null };
  } else if (ky && (m = new RegExp("có hiệu lực kể từ\\s*ngày ký[^.]{0,30}?đến hết\\s*" + DMY, "i").exec(gop))) {
    ra.ngay_hieu_luc = { gia_tri: ky, trich: m[0] }; ra.ngay_ket_thuc = { gia_tri: iso(m[1], m[2], m[3]), trich: m[0] }; ra.thoi_han = { gia_tri: null };
  } else if (ky && (m = /Thời hạn hợp đồng là\s*(\d+)\s*(tháng|năm|ngày)\s*,?\s*kể từ ngày ký/i.exec(gop))) {
    ra.thoi_han = { gia_tri: { so: Number(m[1]), don_vi: kDon[m[2].toLowerCase()] }, trich: m[0] }; ra.ngay_hieu_luc = { gia_tri: ky, trich: m[0] }; ra.ngay_ket_thuc = { gia_tri: null };
  } else if ((m = new RegExp("Thời hạn hợp đồng là\\s*(\\d+)\\s*(tháng|năm|ngày)\\s*,?\\s*tính từ ngày hợp đồng có hiệu lực là\\s*" + DMY, "i").exec(gop))) {
    ra.thoi_han = { gia_tri: { so: Number(m[1]), don_vi: kDon[m[2].toLowerCase()] }, trich: m[0] }; ra.ngay_hieu_luc = { gia_tri: iso(m[3], m[4], m[5]), trich: m[0] }; ra.ngay_ket_thuc = { gia_tri: null };
  }
  return ra;
}

// pdfjs is an ES module; this keeps tsc's CommonJS output from turning the import into a require
const esm = new Function("s", "return import(s)") as (s: string) => Promise<any>;
let pdfjs: Promise<any> | null = null;
/** The text of a PDF as lines (items on one baseline joined left to right); '' when it has no text layer or cannot be opened. */
export async function pdfText(buf: Buffer): Promise<string> {
  let task: any = null;
  try {
    pdfjs ??= esm(pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href);
    const lib = await pdfjs;
    task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    const doc = await task.promise;
    const lines: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
      const items = (await (await doc.getPage(p)).getTextContent()).items as { str: string; transform: number[] }[];
      const rows = new Map<number, { x: number; s: string }[]>();
      for (const it of items) {
        if (!it.str) continue;
        const y = Math.round(it.transform[5] / 2) * 2;
        rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str }]);
      }
      for (const y of [...rows.keys()].sort((a, b) => b - a)) lines.push(rows.get(y)!.sort((a, b) => a.x - b.x).map((r) => r.s).join(" "));
    }
    return lines.join("\n");
  } catch {
    return "";
  } finally {
    task?.destroy().catch(() => undefined);
  }
}

// ---- Claude ----
const LUAT_NHANH = `Bạn đọc MỘT giấy tờ của Công ty Bảo Long Scrap (viết "Bảo Long", "BAO LONG SCRAP"). Chỉ ghi những gì NHÌN THẤY. Không có trên giấy thì [null,null]. Cấm đoán, cấm bịa; null là đúng.
Mỗi trường là mảng [giá trị, "trích"]. "trích" = đoạn chữ NGUYÊN VĂN trên giấy chứa giá trị, tối đa 12 từ; không trích được nguyên văn thì giá trị null.
Ngày dạng YYYY-MM-DD; thiếu ngày hay để chấm chấm thì null. Ngày khác (nghiệm thu, thanh toán, hóa đơn) không phải ngày ký / hiệu lực / hết hạn.
- loai: "hop_dong" (một hợp đồng) hoặc "khac" (hóa đơn, thư, biên bản, báo giá, phụ lục...; giấy "khac" thì mọi trường [null,null]).
- Tệp có nhiều hợp đồng: mỗi hợp đồng một phần tử trong "cac".
- ten: tiêu đề hợp đồng nguyên văn, không kèm quốc hiệu, không kèm số.
- so_hd: số / ký hiệu sau chữ "Số". Không có hay để trống: null. Không lấy số hóa đơn, mã số thuế, số điện thoại.
- doi_tac: bên KIA (không phải Bảo Long Scrap), tên đầy đủ nguyên văn.
- ngay_ky: ngày ký ("Hôm nay, ngày..." đầu hoặc "..., ngày..." cuối).
- ngay_hieu_luc: ngày bắt đầu hiệu lực; "kể từ ngày ký" / "tính từ ngày ký" thì bằng ngày ký; giấy không nói thì null.
- ngay_ket_thuc: chỉ khi giấy ghi rõ ngày hết hạn; giấy chỉ ghi khoảng thời gian thì null (không tự tính).
- thoi_han: [{"so":N,"don_vi":"ngay"|"thang"|"nam"},"trích"] CHỈ khi giấy GHI khoảng thời gian bằng chữ (vd "12 tháng", "2 năm"); "1 năm 6 tháng" đổi hết ra tháng (so 18, thang). Giấy chỉ có ngày bắt đầu và ngày hết hạn, không ghi khoảng thời gian: [null,null], không tự tính.
- gia_tri: TỔNG giá trị hợp đồng, số nguyên đồng; đơn giá, tiền cọc, giá từng đợt không phải; chỉ viết bằng chữ thì đổi ra số (vd "Ba trăm hai mươi lăm triệu đồng" = 325000000, trích chính câu đó).
Giá trị khác null BẮT BUỘC có trích (chép đúng chữ trên giấy), kể cả khi ảnh mờ; không chép được thì ghi [null,null]. Ví dụ: ["HỢP ĐỒNG THUÊ KHO BÃI","HỢP ĐỒNG THUÊ KHO BÃI"], ["2026-03-25","ngày 25 tháng 03 năm 2026"].
TRẢ VỀ DUY NHẤT JSON một dòng, đúng thứ tự khóa này, không chữ thừa:
{"cac":[{"loai":"hop_dong","truong":{"ten":[..],"so_hd":[..],"doi_tac":[..],"ngay_ky":[..],"ngay_hieu_luc":[..],"ngay_ket_thuc":[..],"thoi_han":[..],"gia_tri":[..]}}]}`;

const LUAT = `Bạn đọc MỘT giấy tờ (PDF chữ, PDF quét hoặc ảnh chụp điện thoại) của Công ty Bảo Long Scrap (viết là "Bảo Long Scrap", "Bảo Long", "BAO LONG SCRAP") để lấy thông tin hợp đồng.
LUẬT CỨNG, KHÔNG ĐƯỢC PHÁ:
1. Chỉ ghi những gì NHÌN THẤY trên giấy. Trường nào không có trên giấy thì gia_tri = null. Cấm đoán, cấm suy từ hiểu biết bên ngoài, cấm lấy từ chỗ khác. null là câu trả lời đúng và tốt; bịa là lỗi nặng nhất.
2. Trường có gia_tri khác null thì BẮT BUỘC "trich" = đoạn chữ NGUYÊN VĂN trên giấy chứa giá trị đó (ngắn, tối đa 30 từ, giữ nguyên chính tả, số, dấu câu). Không trích được nguyên văn thì gia_tri = null.
3. "do_chac": "cao" = đọc rõ từng ký tự; "vua" = đọc được nhưng giấy mờ, nghiêng, chữ viết tay, hoặc phải đổi (số bằng chữ ra số); "thap" = khó đọc, dễ nhầm (số viết tay như 1/7, 4/9, 0/6, vùng mờ). Không chắc thì chọn thấp hơn, đừng khen.
4. Ngày đổi ra dạng YYYY-MM-DD. Chỉ có tháng/năm, thiếu ngày, hoặc để chấm chấm ("ngày .... tháng ...") thì null.
5. Ngày khác (nghiệm thu, hạn thanh toán, ngày hóa đơn, ngày in, ngày sinh) KHÔNG phải ngày ký / hiệu lực / hết hạn.
CÁC TRƯỜNG:
- loai: "hop_dong" | "khac". "hop_dong" = một HỢP ĐỒNG. "khac" = mọi giấy còn lại: hóa đơn, thư mời, biên bản, báo giá, phụ lục... Giấy "khac": mọi trường null và ghi_chu nói đó là giấy gì. Hệ thống chỉ nhận hợp đồng.
- Một tệp có thể chứa NHIỀU hợp đồng (vd 2 trang là 2 hợp đồng khác nhau): trả mỗi hợp đồng một phần tử trong "cac_hop_dong" (hợp đồng và phụ lục cùng tệp cũng tách riêng), không trộn thông tin giữa các giấy.
- ten: tiêu đề hợp đồng nguyên văn trên giấy (vd "HỢP ĐỒNG MUA BÁN PHẾ LIỆU GIẤY"), không kèm quốc hiệu, không kèm số.
- so_hd: số / ký hiệu hợp đồng ghi trên giấy (sau chữ "Số"). KHÔNG lấy số hóa đơn, mã số thuế, số điện thoại, số tài khoản, số điều khoản. Giấy không có số, hay chỗ số để trống chấm chấm: gia_tri = null và khong_co_so = true.
- doi_tac: bên KIA, không phải Bảo Long Scrap (có thể là Bên A hoặc Bên B, xem tên). Ghi tên đầy đủ nguyên văn. Không thấy tên Bảo Long trên giấy: lấy Bên B và do_chac tối đa "vua".
- ngay_ky: ngày ký hợp đồng ("Hôm nay, ngày..." đầu hợp đồng hoặc "..., ngày..." cuối hợp đồng).
- ngay_hieu_luc: ngày bắt đầu có hiệu lực. Giấy ghi "có hiệu lực kể từ ngày ký", "kể từ ngày ký" hay thời hạn "tính từ ngày ký" thì bằng ngày ký (trích câu đó). Giấy không nói gì về lúc bắt đầu: null.
- ngay_ket_thuc: ngày hết hạn do giấy GHI RÕ bằng ngày cụ thể ("đến hết ngày...", "hết hạn ngày..."). Giấy chỉ ghi khoảng thời gian (12 tháng, 2 năm) thì null; đừng tự tính, phần mềm sẽ tính.
- thoi_han: {"so": số nguyên, "don_vi": "ngay" | "thang" | "nam"} khi giấy ghi thời hạn bằng khoảng thời gian; không có thì null. Giấy ghi cả ngày hết hạn lẫn khoảng thời gian thì ghi cả hai. Thời hạn ghép như "1 năm 6 tháng" đổi hết ra tháng (so 18, thang).
- gia_tri: TỔNG giá trị hợp đồng, số nguyên đồng. Chỉ khi giấy ghi tổng giá trị. Đơn giá (đ/kg, đ/chuyến), giá từng đợt, tiền cọc, giá trị hóa đơn kèm theo KHÔNG phải tổng giá trị: null. Giá trị chỉ viết bằng chữ thì đổi ra số và do_chac "vua".
TRẢ VỀ DUY NHẤT một JSON, không chữ thừa, không markdown. Mỗi giấy trong tệp là một phần tử:
{"cac_hop_dong":[{"loai":"hop_dong","khong_co_so":false,"truong":{
 "ten":{"gia_tri":null,"do_chac":"cao","trich":null},
 "so_hd":{"gia_tri":null,"do_chac":"cao","trich":null},
 "doi_tac":{"gia_tri":null,"do_chac":"cao","trich":null},
 "ngay_ky":{"gia_tri":null,"do_chac":"cao","trich":null},
 "ngay_hieu_luc":{"gia_tri":null,"do_chac":"cao","trich":null},
 "ngay_ket_thuc":{"gia_tri":null,"do_chac":"cao","trich":null},
 "thoi_han":{"gia_tri":null,"do_chac":"cao","trich":null},
 "gia_tri":{"gia_tri":null,"do_chac":"cao","trich":null}},
 "ghi_chu":"một câu nếu giấy khó đọc hay có điều lạ, không thì chuỗi rỗng"}]}`;

// the Host's test runs go through the test key's own endpoint (READER_TEST_BASE_URL); Render sets none
const API = () => `${(process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/+$/, "")}/v1/messages`;
const headers = () => ({ "x-api-key": process.env.ANTHROPIC_API_KEY ?? "", "anthropic-version": "2023-06-01", "content-type": "application/json",
  // the test key's endpoint was confirmed with both headers (B265a-2, 31/12 12:46); api.anthropic.com gets x-api-key only
  ...(process.env.ANTHROPIC_BASE_URL ? { authorization: `Bearer ${process.env.ANTHROPIC_API_KEY ?? ""}` } : {}) });
type Block = Record<string, unknown>;
/** A refused call, "reader 400" / "check 429"; `credit` when the account has no money left (a 400 that says so). */
async function aError(step: string, res: Response) {
  const body = await res.text().catch(() => "");
  return Object.assign(new Error(`${step} ${res.status}`), { credit: /credit balance|billing|insufficient.*(credit|fund)/i.test(body) });
}
export type ADown = "CREDIT" | "AUTH" | "BUSY" | "SERVER" | "SLOW" | "NETWORK" | "OTHER";
/** Why A did not answer (owner 01/01/2027 15:09: out of money, 400 credit, 401, 429, 5xx, over 15 seconds): for the log and the 30-minute break. */
export function aDown(e: any): ADown {
  const status = Number(/^(?:reader|check) (\d+)$/.exec(String(e?.message))?.[1] ?? 0);
  if (e?.credit || status === 402) return "CREDIT";
  if (status === 401 || status === 403) return "AUTH";
  if (status === 429) return "BUSY";
  if (status >= 500) return "SERVER";
  if (e?.name === "TimeoutError" || e?.name === "AbortError") return "SLOW";
  if (!status && (e instanceof TypeError || /fetch failed|ECONN|ENOTFOUND|socket/i.test(String(e?.message) + String(e?.cause?.code)))) return "NETWORK";
  return "OTHER";
}
/** The fixed rules, cached (owner 31/12/2026: save API money). Caches are per model, so each model reuses only its own copy. */
const sys = (text: string) => [{ type: "text", text, cache_control: { type: "ephemeral" } }];
/** What the readings of one file cost, in USD, summed by the caller into the month's spend. */
export type Bill = { usd: number; log?: (model: string, usage: any) => void };
/** USD per call from its usage: Haiku 5.5, Sonnet 5.5, else Opus 5.5 prices; cache write 1.25x, cache read 0.1x (an upper bound). */
export function costOf(model: string, u: any): number {
  const [i, o] = /haiku/.test(model) ? [0.1, 0.5] : /sonnet/.test(model) ? [2, 10] : [4, 20];
  return ((u?.input_tokens ?? 0) * i + (u?.cache_creation_input_tokens ?? 0) * i * 1.25 + (u?.cache_read_input_tokens ?? 0) * i * 0.1 + (u?.output_tokens ?? 0) * o) / 1e6;
}
const charge = (bill: Bill | undefined, model: string, u: any, t0?: number) => {
  if (bill) bill.usd += costOf(model, u);
  bill?.log?.(model, u);
  // ms: how long the call took, request to last byte (owner 31/12 13:00: measure each step)
  console.log(`[contracts] ${model} tokens in=${u?.input_tokens ?? 0} cacheRead=${u?.cache_read_input_tokens ?? 0} cacheWrite=${u?.cache_creation_input_tokens ?? 0} out=${u?.output_tokens ?? 0}${t0 ? ` ms=${Date.now() - t0}` : ""}`);
};
const fileBlock = (buf: Buffer, type: string): Block =>
  ({ type: type === "application/pdf" ? "document" : "image", source: { type: "base64", media_type: type, data: buf.toString("base64") } });

/** One finished field "key":[ ... ] in JSON still arriving; brackets inside quoted text are skipped. */
export function fieldInStream(buf: string, k: string): unknown {
  const i = buf.indexOf(`"${k}":[`);
  if (i < 0) return undefined;
  const j = i + k.length + 3;
  let depth = 0, inText = false;
  for (let p = j; p < buf.length; p++) {
    const c = buf[p];
    if (inText) { if (c === "\\") p++; else if (c === '"') inText = false; continue; }
    if (c === '"') inText = true;
    else if (c === "[") depth++;
    else if (c === "]") { depth--; if (depth === 0) { try { return JSON.parse(buf.slice(j, p + 1)); } catch { return undefined; } } }
  }
  return undefined;
}

async function haikuStream(blocks: Block[], wanted: Truong[], bill?: Bill) {
  const ask = wanted.length < TRUONG.length ? `Chỉ cần các trường: ${wanted.join(", ")}. Các trường khác BỎ HẲN khỏi JSON (không ghi ra).` : "Đọc giấy này và trả JSON theo đúng luật.";
  const t0 = Date.now();
  const res = await fetch(API(), {
    method: "POST", headers: headers(),
    body: JSON.stringify({ model: FAST_MODEL, max_tokens: 1500, stream: true, ...(/haiku/.test(FAST_MODEL) ? { thinking: { type: "disabled" } } : {}), system: sys(LUAT_NHANH), messages: [{ role: "user", content: [...blocks, { type: "text", text: ask }] }] }),
    // owner 01/01/2027 15:09: A slower than 15 seconds is A down, the machine reads it instead
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok || !res.body) throw await aError("reader", res);
  const dec = new TextDecoder();
  let rest = "", text = "";
  let usage: any = {};
  for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
    rest += dec.decode(part, { stream: true });
    let n;
    while ((n = rest.indexOf("\n")) >= 0) {
      const line = rest.slice(0, n).trim();
      rest = rest.slice(n + 1);
      if (!line.startsWith("data:")) continue;
      let e: any;
      try { e = JSON.parse(line.slice(5)); } catch { continue; }
      if (e.type === "content_block_delta" && e.delta?.type === "text_delta") text += e.delta.text;
      else if (e.type === "message_start") usage = { ...e.message?.usage };
      else if (e.type === "message_delta" && e.usage) usage = { ...usage, ...e.usage };
    }
  }
  charge(bill, FAST_MODEL, usage, t0);
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("reader: no JSON");
  return JSON.parse(m[0]);
}

const pair = (a: unknown): O => ({ gia_tri: Array.isArray(a) ? (a[0] ?? null) : null, do_chac: "cao", trich: Array.isArray(a) ? (a[1] ?? null) : null });

/** The fast reading: rules on a PDF's text first, then Haiku for what is left. `given`: the PDF's text, pulled out by the API already. */
export async function readFast(buf: Buffer, type: string, bill?: Bill, given?: string): Promise<Checked[]> {
  const raw: { loai: string; truong: Partial<Record<Truong, O>> } = { loai: "hop_dong", truong: {} };
  let blocks: Block[] = [fileBlock(buf, type)];
  if (type === "application/pdf") {
    const text = given ?? (await pdfText(buf));
    if (text.replace(/\s/g, "").length > 400) {
      const rules = textRules(text);
      if (rules) for (const k of TRUONG) if (rules[k]) raw.truong[k] = { gia_tri: rules[k]!.gia_tri ?? null, do_chac: "cao", trich: rules[k]!.trich ?? null };
      blocks = [{ type: "text", text: "CHỮ RÚT TỪ PDF (có thể xáo thứ tự cột):\n" + text.slice(0, 20000) }];
    }
  }
  const left = TRUONG.filter((k) => !(k in raw.truong));
  if (left.length === 0) return [afterCheck(raw)];
  // the fields left, in two Haiku calls side by side: the dates together (the start often is the signing day), the rest together
  const groups = left.length <= 3 ? [left] : [["ngay_ky", "ngay_hieu_luc", "ngay_ket_thuc", "thoi_han"], ["ten", "so_hd", "doi_tac", "gia_tri"]].map((g) => g.filter((k) => left.includes(k as Truong)) as Truong[]).filter((g) => g.length);
  const answers = await Promise.all(groups.map((g) => haikuStream(blocks, g, bill)));
  const lists = answers.map((r) => (Array.isArray(r?.cac) && r.cac.length ? r.cac : [r]));
  const papers = lists[0].map((c: any, j: number) => ({
    loai: c.loai,
    truong: Object.fromEntries(TRUONG.map((k) => [k, (groups.length > 1 && !groups[0].includes(k) ? lists[1][j]?.truong?.[k] : c.truong?.[k]) ?? [null, null]])),
  }));
  if (papers.length === 1) {
    raw.loai = papers[0].loai;
    for (const k of left) raw.truong[k] = pair(papers[0].truong[k]);
    return [afterCheck(raw)];
  }
  return papers.map((p: any) => afterCheck({ loai: p.loai, truong: Object.fromEntries(TRUONG.map((k) => [k, pair(p.truong[k])])) }));
}

/** One answer from a model that is not streamed; busy answers are tried again twice. */
async function askOnce(model: string, system: string, content: Block[], maxTokens: number, ms: number, bill?: Bill, attempt = 0): Promise<string> {
  const t0 = Date.now();
  const res = await fetch(API(), {
    method: "POST", headers: headers(),
    body: JSON.stringify({ model, max_tokens: maxTokens, system: sys(system), messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) {
    if (attempt < 2 && [429, 500, 502, 503, 529].includes(res.status)) { await new Promise((r) => setTimeout(r, 3000 * (attempt + 1))); return askOnce(model, system, content, maxTokens, ms, bill, attempt + 1); }
    throw await aError("check", res);
  }
  const j: any = await res.json();
  charge(bill, model, j?.usage, t0);
  return (j?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
}
const papersOf = (text: string): Checked[] => {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("check: no JSON");
  const raw = JSON.parse(m[0]);
  return (Array.isArray(raw?.cac_hop_dong) && raw.cac_hop_dong.length ? raw.cac_hop_dong : [raw]).map(afterCheck);
};

/** Sonnet reads the whole file with the measured prompt: the result the admin shows. */
/**
 * The check reading. A PDF with text (`text`, the one its quotes are looked for in) is sent as that text, not as page pictures: fewer
 * tokens, a shorter wait (owner 31/12 13:00, idea 3). A text past 60,000 characters is still sent as the file, so nothing is cut off.
 */
export async function readCheck(buf: Buffer, type: string, bill?: Bill, text = ""): Promise<Checked[]> {
  const asText = type === "application/pdf" && text.replace(/\s/g, "").length > 400 && text.length <= 60_000;
  const paper: Block = asText ? { type: "text", text: "CHỮ RÚT TỪ PDF (có thể xáo thứ tự cột):\n" + text } : fileBlock(buf, type);
  return papersOf(await askOnce(CHECK_MODEL, LUAT, [paper, { type: "text", text: "Đọc giấy này và trả JSON theo đúng luật." }], 4000, 90_000, bill));
}

const CHEP = `TRƯỚC KHI đọc các trường: chép lại NGUYÊN VĂN mọi chữ nhìn thấy trên giấy, từ trên xuống dưới, giữ đúng từng dấu tiếng Việt, số và dấu câu; chữ mờ đoán không ra thì ghi [?], không sửa cho "đúng". Đặt bản chép giữa <chu> và </chu>. Sau </chu> mới trả JSON các trường theo luật dưới.\n\n`;
/**
 * The second reading, on its own: another model, another prompt, only for a photo or a scan (a PDF with text is read once, owner
 * 31/12/2026 06:52). It first copies out every word it sees, the text the quotes are looked for in.
 */
export async function readSecond(buf: Buffer, type: string, bill?: Bill): Promise<{ papers: Checked[]; text: string }> {
  const out = await askOnce(SECOND_MODEL, CHEP + LUAT, [fileBlock(buf, type), { type: "text", text: "Chép chữ trên giấy giữa <chu></chu>, rồi trả JSON theo đúng luật." }], 12000, 180_000, bill);
  const copy = /<chu>([\s\S]*?)<\/chu>/.exec(out);
  return { papers: papersOf(copy ? out.slice(copy.index + copy[0].length) : out), text: copy?.[1] ?? "" };
}

// ---- comparing the two readings ----
/** Letters and digits only, tone marks kept, lower case: how two readings, or a quote and the paper's words, are compared. */
const loose = (s: unknown) => String(s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Two readings of one field agree: the same letters and digits with the same tone marks; a number keeps its signs too. */
export function agree(f: Field, a: string, b: string): boolean {
  if (f === "number") return a.normalize("NFC").toLowerCase().replace(/\s+/g, "") === b.normalize("NFC").toLowerCase().replace(/\s+/g, "");
  return loose(a) === loose(b);
}
/** The quote is on the paper word for word (spaces and signs aside). */
export const quoteOnPaper = (quote: string | undefined, text: string) => !!quote && !!loose(quote) && ` ${loose(text)} `.includes(` ${loose(quote)} `);

/**
 * The result: Sonnet's values. A field is yellow when Sonnet was not sure, the second reading (photos and scans only; `null` for a
 * PDF with text) reads it otherwise or finds another count of contracts, its quote is not found in the paper's words, or it does not
 * fit the other fields. Only a field that passes every check stays green.
 */
export function verify(main: Checked[], second: Checked[] | null, text: string): { reading: Reading; differ: Field[]; noQuote: Field[]; logic: Field[] } {
  const a = toReading(main);
  const b = second ? toReading(second) : null;
  const differ = !b ? [] : a.count !== b.count || a.notContract !== b.notContract ? [...FIELDS] : FIELDS.filter((f) => !agree(f, a.values[f], b.values[f]));
  const noQuote = FIELDS.filter((f) => a.values[f] && !quoteOnPaper(a.quotes[f], text));
  const logic = crossCheck(a.values, a.endComputed, a.quotes, text);
  return { reading: { ...a, unsure: FIELDS.filter((f) => a.unsure.includes(f) || differ.includes(f) || noQuote.includes(f) || logic.includes(f)) }, differ, noQuote, logic };
}

// ---- the fields checked against each other (owner 31/12/2026 06:50): a value that does not fit the others turns yellow ----
const SO: Record<string, number> = { "không": 0, "một": 1, "mốt": 1, "hai": 2, "ba": 3, "bốn": 4, "tư": 4, "năm": 5, "lăm": 5, "nhăm": 5, "sáu": 6, "bảy": 7, "tám": 8, "chín": 9 };
const NHAN: Record<string, number> = { "nghìn": 1e3, "ngàn": 1e3, "triệu": 1e6, "tỷ": 1e9, "tỉ": 1e9 };
/** An amount in Vietnamese words ("Ba trăm hai mươi lăm triệu đồng") as a number; null when a word is not a number word. */
export function wordsToNumber(s: string): number | null {
  let total = 0, part = 0, digit = 0, any = false;
  for (const w of s.normalize("NFC").toLowerCase().replace(/[^\p{L}\s]+/gu, " ").split(/\s+/).filter(Boolean)) {
    if (w in SO) { digit = SO[w]; any = true; }
    else if (w === "mười") { part += 10; digit = 0; any = true; }
    else if (w === "mươi") { part += digit * 10; digit = 0; }
    else if (w === "trăm") { part += digit * 100; digit = 0; }
    else if (w === "lẻ" || w === "linh") continue;
    else if (w in NHAN) { total += (part + digit) * NHAN[w]; part = 0; digit = 0; }
    else if (w === "đồng" || w === "chẵn") break;
    else return null;
  }
  return any ? total + part + digit : null;
}
/** The amount written in words after "Bằng chữ", in the value's quote or just after the value on the paper; null when there is none. */
export function valueInWords(value: string, quote: string | undefined, text: string): number | null {
  const after = (s: string) => /bằng chữ\s*:?\s*([^)]{3,200})/iu.exec(s)?.[1] ?? null;
  const grouped = value.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const at = text.indexOf(grouped);
  const words = after(quote ?? "") ?? (at >= 0 ? after(text.slice(at, at + grouped.length + 300)) : null);
  return words ? wordsToNumber(words) : null;
}
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
/**
 * Fields that do not fit together: the start on or after the end; an end date that is not start + term (or the day before, "đến
 * hết"); the value in figures not the value in words; signed more than 30 days after the start; a number with "HD" for "HĐ".
 */
export function crossCheck(v: Record<Field, string>, endComputed: boolean, quotes: Partial<Record<Field, string>>, text: string): Field[] {
  const out = new Set<Field>();
  if (v.startDate && v.endDate && v.startDate >= v.endDate) { out.add("startDate"); out.add("endDate"); }
  const t = /^(\d+)\s*(ngày|tháng|năm)$/.exec(v.term);
  if (t && v.startDate && v.endDate && !endComputed) {
    const end = endFromTerm(v.startDate, { so: Number(t[1]), don_vi: kDon[t[2]] });
    if (end && v.endDate !== end && dayNumber(v.endDate) !== dayNumber(end) - 1) { out.add("endDate"); out.add("term"); }
  }
  if (v.value) { const w = valueInWords(v.value, quotes.value, text); if (w !== null && String(w) !== v.value) out.add("value"); }
  if (v.signedDate && v.startDate && dayNumber(v.signedDate) - dayNumber(v.startDate) > 30) out.add("signedDate");
  // owner 31/12 12:58: "HĐ" read as "HD" (or a look-alike Ð) passed both readings green; a contract number with it is always checked
  if (/H\s*[DÐ]/i.test(v.number)) out.add("number");
  return FIELDS.filter((f) => out.has(f));
}

// ---- B: the reading by machine, no API at all (owner 01/01/2027 15:09), for when A (Claude) is out of money, down or slow ----
/** The words of a photo, read on this server by Tesseract (Vietnamese, the data shipped with the package); '' when it cannot. */
export async function ocrText(buf: Buffer): Promise<string> {
  let w: any = null;
  try {
    // loaded only when the machine reads a photo: the engine is large
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createWorker } = require("tesseract.js");
    const data = require("path").join(require("path").dirname(require.resolve("@tesseract.js-data/vie/package.json")), "4.0.0_best_int");
    // errorHandler: without it a photo the engine cannot open throws outside the promise and stops the whole API
    w = await createWorker("vie", 1, { langPath: data, cachePath: require("os").tmpdir(), gzip: true, errorHandler: () => undefined });
    return String((await w.recognize(buf))?.data?.text ?? "");
  } catch {
    return "";
  } finally {
    await w?.terminate().catch(() => undefined);
  }
}
const NGAY_SO = "(\\d{1,2})[\\s.,]*[\\/.-][\\s.,]*(\\d{1,2})[\\s.,]*[\\/.-][\\s.,]*(\\d{4})(?!\\d)";
const NGAY_CHU = "ng[àa]y\\s*(\\d{1,2})[\\s.,]*th[áa]ng\\s*(\\d{1,2})[\\s.,]*n[ăa]m\\s*(\\d{4})(?!\\d)";
/**
 * Fields taken from a paper's words by patterns alone, lenient with what a photo read by OCR gets wrong (tone marks, stray dots).
 * Every value carries the words it came from; afterCheck then drops a value that does not fit them, as for a model's answer.
 */
export function machineRules(chu: string): Partial<Record<Truong, O>> {
  const dong = chu.normalize("NFC").split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const gop = dong.join(" ");
  const ra: Partial<Record<Truong, O>> = {};
  const put = (k: Truong, v: unknown, trich: string) => { if (v !== null && v !== undefined && v !== "") ra[k] = { gia_tri: v, do_chac: "thap", trich: trich.trim() }; };
  const tieuDe = dong.slice(0, 20).find((l) => /^\W*H[ỢOƠỌỚỜ]P\s*Đ[ỒÒÔOỔỐ]NG(?![\p{L}])/iu.test(l) && l === l.toUpperCase());
  if (tieuDe) put("ten", tieuDe.replace(/^\W+/u, "").replace(/^H\S*P\s*Đ\S*NG/u, "HỢP ĐỒNG"), tieuDe);
  const so = dong.slice(0, 20).map((l) => /^\W*S[ỐOỔÓố]\s*[:.]\s*(\S.{0,60})$/iu.exec(l)).find(Boolean);
  if (so && !/^[.\s…_-]+$/.test(so[1])) put("so_hd", so[1].replace(/[\s.…_,;-]+$/u, ""), so[0]);
  const ben = dong.map((l) => /^.{0,3}?B[ÊỀEÈÉẾỂ]N\s*([AB])\s*[:.;]\s*(.+)$/iu.exec(l)).filter(Boolean) as RegExpExecArray[];
  const kia = ben.filter((m) => !/B[ẢAÁÀ]O\s*LONG/iu.test(m[2]));
  if (ben.length >= 2 && kia.length === 1) put("doi_tac", kia[0][2].replace(/[\s|.,;:–—-]+$/u, ""), kia[0][0]);
  const iso2 = (m: RegExpExecArray, i: number) => iso(m[i], m[i + 1], m[i + 2]);
  const ky = new RegExp("(?:[HhlI]?[ôo]m\\s*nay),?\\s*" + NGAY_CHU, "iu").exec(gop) ?? dong.slice(-6).map((l) => new RegExp(NGAY_CHU + "\\W*$", "iu").exec(l)).find(Boolean);
  if (ky) put("ngay_ky", iso2(ky, 1), ky[0]);
  const TU = "hi[ệe]u\\s*l[ựu]c?\\s*(?:k[ểếe]|t[íi]nh)\\s*t[ừu]\\s*";
  const DEN = "[\\s,.]*đ\\S{0,2}n[\\s,.]*(?:h[ếe]t\\s*)?(?:ngày\\s*)?";
  let m: RegExpExecArray | null;
  if ((m = new RegExp(TU + "(?:ngày\\s*)?" + NGAY_SO + DEN + NGAY_SO, "iu").exec(gop)) || (m = new RegExp(TU + NGAY_CHU + DEN.replace("(?:ngày\\s*)?", "") + NGAY_CHU, "iu").exec(gop))) {
    put("ngay_hieu_luc", iso2(m, 1), m[0]);
    put("ngay_ket_thuc", iso2(m, 4), m[0]);
  } else if (ky && (m = new RegExp(TU + "ngày\\s*k[ýy][^.]{0,30}?" + DEN + NGAY_SO, "iu").exec(gop))) {
    put("ngay_hieu_luc", iso2(ky, 1), m[0]);
    put("ngay_ket_thuc", iso2(m, 1), m[0]);
  } else if ((m = new RegExp(TU + "(?:ngày\\s*)?" + NGAY_SO, "iu").exec(gop)) || (m = new RegExp("hi[ệe]u\\s*l[ựu]c?\\s*l[àa]\\s*" + NGAY_SO, "iu").exec(gop))) put("ngay_hieu_luc", iso2(m, 1), m[0]);
  if ((m = /Th[ờo]i\s*h[ạa]n(?:\s*h[ợo]p\s*đ[ồòô]ng)?\s*(?:l[àa]|:)\s*(\d{1,3})\s*(th[áa]ng|n[ăa]m|ng[àa]y)/iu.exec(gop))) {
    put("thoi_han", { so: Number(m[1]), don_vi: /^th/i.test(m[2]) ? "thang" : /^n/i.test(m[2]) ? "nam" : "ngay" }, m[0]);
    if (!ra.ngay_hieu_luc && ky && /k[ểế]\s*t[ừu]\s*ngày\s*k[ýy]/iu.test(gop.slice(m.index, m.index + m[0].length + 30))) put("ngay_hieu_luc", iso2(ky, 1), gop.slice(m.index, m.index + m[0].length + 30));
  }
  if ((m = /T[ổo]ng\s*gi[áa]\s*tr[ịi][^.]{0,40}?(?:l[àa]|:)\s*(\d{1,3}(?:[.,]\s?\d{3})+)/iu.exec(gop))) put("gia_tri", Number(m[1].replace(/[.,\s]/g, "")), m[0]);
  return ra;
}
/**
 * B: a PDF's text layer (the strict PDF rules first, the lenient ones for what is left), or a photo's words by OCR, then the same
 * hard rules. Every field it fills is yellow: a person checks each one (owner 01/01/2027 15:09). A scan with no text layer gets nothing.
 */
export async function readByMachine(buf: Buffer, type: string, given?: string): Promise<{ reading: Reading; text: string }> {
  const text = type === "application/pdf" ? (given ?? (await pdfText(buf))) : type.startsWith("image/") ? await ocrText(buf) : "";
  const strict = type === "application/pdf" ? textRules(text) : null;
  const raw: { loai: string; truong: Partial<Record<Truong, O>> } = { loai: "hop_dong", truong: {} };
  for (const k of TRUONG) if (strict?.[k]) raw.truong[k] = { gia_tri: strict[k]!.gia_tri ?? null, do_chac: "vua", trich: strict[k]!.trich ?? null };
  const loose = machineRules(text);
  for (const k of TRUONG) if (!(k in raw.truong) && loose[k]) raw.truong[k] = loose[k]!;
  const r = toReading([afterCheck(raw)]);
  return { reading: { ...r, unsure: FIELDS.filter((f) => r.values[f] !== "" || r.unsure.includes(f)) }, text };
}

/** A HEIC photo (iPhone) as a JPEG, for the reader and for the admin to show; null when it cannot be decoded. */
export async function heicToJpeg(buf: Buffer): Promise<Buffer | null> {
  try {
    // loaded only when a HEIC comes in: the decoder is large
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const convert: (o: { buffer: Buffer; format: "JPEG"; quality: number }) => Promise<ArrayBuffer> = require("heic-convert");
    return Buffer.from(await convert({ buffer: buf, format: "JPEG", quality: 0.85 }));
  } catch {
    return null;
  }
}

export type ReadError = "OFF" | "HEIC" | "TOO_BIG" | "TYPE" | "BUDGET";
/** The reading service takes a picture up to 5 MB. */
export const IMAGE_READ_MAX = 5 * 1024 * 1024;
/**
 * Owner 31/12/2026 11:30: Render holds no Claude key. With none here and the Host's gate key set, files wait in a queue and the
 * reader on the Host (scripts/contract-reader-host.ts) reads them with the Host's key, under the Host's money cap.
 */
export const gateKey = (env: NodeJS.ProcessEnv = process.env) =>
  [env.CONTRACTS_ASSISTANT_KEY, env.HUB_WRITE_TOKEN].find((k) => (k ?? "").length >= 32) ?? "";
export const hostReads = () => !readerEnabled() && gateKey() !== "";
export function cannotRead(buf: Buffer): ReadError | null {
  if (!readerEnabled() && !hostReads()) return "OFF";
  const t = fileType(buf);
  if (!t) return "TYPE";
  if (t === "heic") return "HEIC";
  if (t !== "application/pdf" && buf.length > IMAGE_READ_MAX) return "TOO_BIG";
  return null;
}
