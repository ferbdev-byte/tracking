/**
 * Đợt nạp (B116 GĐ1): display rules for one round of money put on the accountant's ACB account. Pure (no React) so the words and
 * the sum shown on screen can be tested without a browser. The figures come from GET /accounting/rounds (services/bank/rounds.ts).
 */
import { money, dateLabel } from "./types";

export type Round = {
  from: string; to: string; funded: string; fundLines: number; carried: string | null; otherIn: string; spent: string; otherOut: string;
  remaining: string | null; bank: string | null; bankAt: string | null; difference: string | null; state: "MATCH" | "MISMATCH" | "UNKNOWN"; reason: string | null;
  groups: { key: string; label: string; amount: string; lines: number }[];
  unexplained: { count: number; amount: string; items: { id: string; date: string; amount: string; description: string }[] };
};
export type RoundAccount = { account: { id: string; name: string; last4: string | null }; current: Round | null; previous: Round[] };

const positive = (s: string) => BigInt(s) > BigInt(0);

/** The sum the screen writes out, top to bottom, so anyone can add it up by hand. Rows of zero "other" money are left out. */
export function roundRows(r: Round): { label: string; value: string | null; sign: "" | "+" | "−" }[] {
  return [
    { label: "Còn từ đợt trước", value: r.carried, sign: "" as const },
    { label: r.fundLines > 1 ? `Nạp trong đợt (${r.fundLines} lần)` : "Nạp trong đợt", value: r.funded, sign: "+" as const },
    ...(positive(r.otherIn) ? [{ label: "Tiền vào khác", value: r.otherIn, sign: "+" as const }] : []),
    { label: "Đã chi", value: r.spent, sign: "−" as const },
    ...(positive(r.otherOut) ? [{ label: "Tiền ra khác (chưa rõ, chuyển nội bộ, khoản riêng)", value: r.otherOut, sign: "−" as const }] : []),
  ];
}

/** Khớp / Lệch / Chưa so được, with one plain sentence. */
export function roundState(r: Round): { tone: "ok" | "danger" | "mute"; label: string; text: string } {
  if (r.state === "MATCH") return { tone: "ok", label: "Khớp số dư ACB", text: `Số còn lại bằng số dư ACB ngày ${dateLabel(r.bankAt)}.` };
  if (r.state === "MISMATCH" && r.difference !== null) {
    const d = BigInt(r.difference);
    const gap = money((d < BigInt(0) ? -d : d).toString());
    return { tone: "danger", label: `Lệch ${gap}`, text: `ACB báo ${d < BigInt(0) ? "ít" : "nhiều"} hơn số cộng trừ ${gap}. Có thể sao kê còn thiếu dòng: nhập sao kê đủ các ngày rồi xem lại.` };
  }
  return { tone: "mute", label: "Chưa so được", text: r.reason ?? "Chưa đủ số dư ACB để so." };
}

export const roundTitle = (r: Round, running: boolean) =>
  running ? `Đợt đang chạy, từ ${dateLabel(r.from)}` : `Đợt ${dateLabel(r.from)} đến ${dateLabel(r.to)}`;
