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
