import { GoogleGenAI } from "@google/genai";
import { AccountingError } from "./rules";
export interface ScanResult {
  kind: "TRANSFER_RECEIPT" | "BALANCE_ALERT" | "INVOICE" | "OTHER";
  direction: "IN" | "OUT" | null;
  amount: string | null;
  date: string | null;
  reference: string | null;
  note: string | null;
  bankBalanceAfter: string | null;
  /** B116 GĐ1: the seller's name printed on a purchase invoice (hóa đơn); null for the other kinds. */
  seller: string | null;
}
const KINDS = ["TRANSFER_RECEIPT", "BALANCE_ALERT", "INVOICE", "OTHER"] as const;
const nullable = { anyOf: [{ type: "string" }, { type: "null" }] };
const SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string", enum: KINDS },
    direction: nullable,
    amount: nullable,
    date: nullable,
    reference: nullable,
    note: nullable,
    bankBalanceAfter: nullable,
    seller: nullable,
  },
  required: ["kind", "direction", "amount", "date", "reference", "note", "bankBalanceAfter", "seller"],
  additionalProperties: false,
};
const PROMPT = `Ảnh là biên lai chuyển khoản, tin nhắn/thông báo biến động số dư của ngân hàng Việt Nam (thường là ACB), hoặc hóa đơn mua hàng. Đọc và trả JSON:
- kind: TRANSFER_RECEIPT nếu là biên lai/màn hình chuyển khoản thành công; BALANCE_ALERT nếu là tin nhắn/thông báo biến động số dư; INVOICE nếu là hóa đơn, phiếu bán hàng, biên nhận của người bán; OTHER nếu không phải ba loại trên.
- direction: IN nếu tiền vào tài khoản (nhận tiền, dấu +); OUT nếu tiền ra (chuyển đi, dấu -); null nếu không rõ.
- amount: số tiền giao dịch (với hóa đơn: tổng tiền phải trả), VND, chỉ gồm chữ số, không dấu, không phân cách (VD 1500000).
- date: ngày giao dịch (với hóa đơn: ngày in trên hóa đơn) dạng YYYY-MM-DD.
- reference: mã giao dịch / số tham chiếu / số bút toán / số hóa đơn, đúng như in trên ảnh.
- note: nội dung chuyển khoản / diễn giải.
- bankBalanceAfter: số dư sau giao dịch, VND, chỉ chữ số (có dấu - nếu âm). Chỉ điền khi ảnh ghi rõ số dư sau giao dịch.
- seller: tên người bán / cửa hàng in trên hóa đơn. Chỉ điền khi kind là INVOICE.
Ô nào không thấy trên ảnh, bị che, mờ, hoặc bạn không chắc chắn từng chữ số thì để null. Không suy đoán, không tự tính.`;
const EMPTY = {
  direction: null,
  amount: null,
  date: null,
  reference: null,
  note: null,
  bankBalanceAfter: null,
  seller: null,
};
// Kiểm lại kết quả của mô hình: giá trị sai dạng thì để trống, không sửa hộ.
export function parseScan(raw: unknown, today: string): ScanResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
      string,
      unknown
    >,
    str = (v: unknown) => (typeof v === "string" ? v.trim() : ""),
    kind = KINDS.find((k) => k === r.kind) ?? "OTHER";
  if (kind === "OTHER") return { kind, ...EMPTY };
  const amount = str(r.amount).replace(/^-/, ""),
    day = str(r.date),
    reference = str(r.reference),
    note = str(r.note),
    balance = str(r.bankBalanceAfter),
    seller = str(r.seller),
    validDay =
      /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      new Date(day + "T00:00:00Z").toISOString().startsWith(day) &&
      day <= today;
  return {
    kind,
    direction: r.direction === "IN" || r.direction === "OUT" ? r.direction : null,
    amount: /^[1-9]\d{0,11}$/.test(amount) ? amount : null,
    date: validDay ? day : null,
    reference: reference && reference.length <= 100 ? reference : null,
    note: note ? note.slice(0, 500) : null,
    // Biên lai chuyển khoản không có số dư sau giao dịch; chỉ tin nhắn biến động mới có.
    bankBalanceAfter:
      kind === "BALANCE_ALERT" && /^-?(0|[1-9]\d{0,11})$/.test(balance)
        ? balance
        : null,
    seller: kind === "INVOICE" && seller ? seller.slice(0, 200) : null,
  };
}
let client: GoogleGenAI | null = null;
export const scanEnabled = () => Boolean(process.env.GEMINI_API_KEY);
export async function scanReceipt(
  content: Buffer,
  mime: string,
  today: string,
): Promise<ScanResult> {
  if (!scanEnabled())
    throw new AccountingError("Chưa bật đọc ảnh chứng từ.", 503);
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  // Lỗi Gemini (hết hạn mức, quá giờ) phải báo rõ để người dùng nhập tay, không bị coi là "chưa xác nhận xử lý".
  const res = await client.models
    .generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: mime, data: content.toString("base64") } },
            { text: PROMPT },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: SCHEMA,
        httpOptions: { timeout: 30000 },
      },
    })
    .catch((error: { status?: number; message?: string }) => {
      console.error("[receiptScan]", error?.status, String(error?.message).slice(0, 200));
      throw new AccountingError("Chưa đọc được ảnh. Nhập tay.", 502);
    });
  try {
    return parseScan(JSON.parse(res.text ?? ""), today);
  } catch {
    return { kind: "OTHER", ...EMPTY };
  }
}

// ---- B252b, Chụp giấy tờ: one paper of one or more pages, any of the company's paper kinds, with how sure the machine is ----
export const PAPER_KINDS = ["INVOICE", "RECEIPT", "PAYMENT", "BANK_SLIP", "CONTRACT", "MINUTES", "OTHER"] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];
export const PAPER_FIELDS = ["date", "number", "party", "amount", "content"] as const;
export type PaperField = (typeof PAPER_FIELDS)[number];
export interface PaperReading {
  kind: PaperKind;
  direction: "IN" | "OUT" | null;
  /** date YYYY-MM-DD, amount digits only; null when the paper does not show it */
  values: Record<PaperField, string | null>;
  /** drawn yellow and never saved without a person's look: below SURE, a value that failed its check, or an unreadable field */
  unsure: PaperField[];
}
/** shortcut: one threshold for every field; tune it after a month of real papers. */
export const SURE = 0.8;
const PAPER_SCHEMA = {
  type: "object",
  properties: {
    kind: { type: "string", enum: PAPER_KINDS },
    direction: nullable,
    ...Object.fromEntries(PAPER_FIELDS.map((f) => [f, nullable])),
    confidence: {
      type: "object",
      properties: Object.fromEntries(PAPER_FIELDS.map((f) => [f, { type: "number" }])),
      required: [...PAPER_FIELDS],
      additionalProperties: false,
    },
  },
  required: ["kind", "direction", ...PAPER_FIELDS, "confidence"],
  additionalProperties: false,
};
const PAPER_PROMPT = `Các ảnh là các trang của MỘT tờ giấy tờ kế toán của một công ty Việt Nam, theo thứ tự trang. Đọc và trả JSON:
- kind: INVOICE nếu là hóa đơn; RECEIPT nếu là phiếu thu; PAYMENT nếu là phiếu chi; BANK_SLIP nếu là ủy nhiệm chi hoặc giấy nộp tiền vào tài khoản; CONTRACT nếu là hợp đồng hoặc phụ lục hợp đồng; MINUTES nếu là biên bản (giao nhận, nghiệm thu, thanh lý...); OTHER nếu là giấy khác.
- direction: OUT nếu giấy ghi tiền công ty trả ra (hóa đơn mua vào, phiếu chi, ủy nhiệm chi); IN nếu tiền vào công ty (phiếu thu, giấy nộp tiền); null nếu giấy không có tiền hoặc không rõ.
- date: ngày ghi trên giấy, dạng YYYY-MM-DD.
- number: số của giấy (số hóa đơn, số phiếu, số hợp đồng, số biên bản), đúng như in.
- party: bên kia của công ty: người bán trên hóa đơn, người nộp trên phiếu thu, người nhận trên phiếu chi, đơn vị nhận trên ủy nhiệm chi, bên kia trên hợp đồng hoặc biên bản.
- amount: tổng số tiền, VND, chỉ gồm chữ số, không dấu, không phân cách (VD 1250000). null nếu giấy không có số tiền.
- content: nội dung, lý do hoặc tên hàng, ngắn gọn.
- confidence: với mỗi ô trên, độ chắc từ 0 đến 1. Dưới 0.8 nếu chữ viết tay khó đọc, mờ, bị che hoặc bạn đoán. Ô để null: 1 nếu chắc giấy không có ô đó, 0 nếu có mà không đọc được.
Không suy đoán, không tự tính. Ô nào không thấy hoặc không chắc từng chữ số thì để null.`;
const isDay = (s: string, max: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s) && s >= "2000-01-01" && s <= max;
const PAPER_CHECK: Record<PaperField, (s: string, today: string) => string | null> = {
  date: (s, today) => (isDay(s, today) ? s : null),
  number: (s) => (s.length <= 100 ? s : null),
  party: (s) => s.slice(0, 200),
  amount: (s) => (/^[1-9]\d{0,11}$/.test(s.replace(/^-/, "")) ? s.replace(/^-/, "") : null),
  content: (s) => s.slice(0, 500),
};
// Kiểm lại kết quả của mô hình: giá trị sai dạng thì bỏ và tô vàng, không sửa hộ.
export function parsePaper(raw: unknown, today: string): PaperReading {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sure = (r.confidence && typeof r.confidence === "object" ? r.confidence : {}) as Record<string, unknown>;
  const values = {} as Record<PaperField, string | null>, unsure: PaperField[] = [];
  for (const f of PAPER_FIELDS) {
    const given = typeof r[f] === "string" ? (r[f] as string).trim() : "";
    values[f] = given ? PAPER_CHECK[f](given, today) : null;
    const c = typeof sure[f] === "number" ? (sure[f] as number) : NaN;
    if ((given && values[f] === null) || !(c >= SURE)) unsure.push(f);
  }
  return {
    kind: PAPER_KINDS.find((k) => k === r.kind) ?? "OTHER",
    direction: r.direction === "IN" || r.direction === "OUT" ? r.direction : null,
    values,
    unsure,
  };
}
/** Read every page of one paper in one request (they are one document). A failure says so; the pages are kept by the caller. */
export async function readPaper(pages: { content: Buffer; mime: string }[], today: string): Promise<PaperReading> {
  if (!scanEnabled()) throw new AccountingError("Chưa bật máy đọc giấy.", 503);
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const res = await client.models
    .generateContent({
      model: "gemini-3.5-flash",
      contents: [
        {
          role: "user",
          parts: [...pages.map((p) => ({ inlineData: { mimeType: p.mime, data: p.content.toString("base64") } })), { text: PAPER_PROMPT }],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: PAPER_SCHEMA,
        httpOptions: { timeout: 45000 },
      },
    })
    .catch((error: { status?: number; message?: string }) => {
      console.error("[paperRead]", error?.status, String(error?.message).slice(0, 200));
      throw new AccountingError("Máy chưa đọc được giấy này.", 502);
    });
  try {
    return parsePaper(JSON.parse(res.text ?? ""), today);
  } catch {
    return parsePaper({}, today); // an answer that is not JSON: every field yellow, a person reads the paper
  }
}
