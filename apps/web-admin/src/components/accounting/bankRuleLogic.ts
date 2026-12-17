/**
 * Đợt 5 — quy tắc cho dòng sao kê lặp lại, phía web. Pure helpers: which labels a rule may give (never PERSONAL), the words
 * suggested from a line, and the text that says a rule labelled a line. The server checks everything again.
 */

/** Same list as the server: a rule never says PERSONAL (each personal line needs the person's own confirmation). */
export const RULE_LABELS = ["FUNDING", "REVENUE", "EXPENSE", "PURCHASE", "ADVANCE", "INTERNAL_TRANSFER", "ADVANCE_RETURN"];
export const canRule = (label: string) => RULE_LABELS.includes(label);

/** Accent-free lower-case words, exactly as the server compares them. */
export const fold = (s: string) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Whole words in order, as the server matches: "phi sms" fits "PHI SMS BANKING T10". */
export const ruleFits = (pattern: string, description: string) => {
  const p = fold(pattern);
  return p.length > 0 && ` ${fold(description)} `.includes(` ${p} `);
};

/** Words of the account's own name (bank, holder): they sit on almost every line of that account, so never a rule by themselves. */
const ownWords = (accountName?: string | null) => new Set(fold(accountName ?? "").split(" ").filter(Boolean));

/** The words offered for a new rule: up to three words standing next to each other in the content that carry no number (dates,
 *  ids change each time) and are not the account's own name (an account in a person's name carries company business and the
 *  holder's own money). Words picked across a gap would never fit (ruleFits matches whole words in order), so a run of two
 *  words or more is taken first, else the first single word. Same rule as the server's suggestPattern. */
export const suggestPattern = (description: string, accountName?: string | null) => {
  const own = ownWords(accountName);
  const runs: string[][] = [[]];
  for (const w of fold(description).split(" ")) {
    if (w && !/\d/.test(w) && !own.has(w)) runs[runs.length - 1].push(w);
    else if (runs[runs.length - 1].length) runs.push([]);
  }
  const best = runs.find((r) => r.length >= 2) ?? runs.find((r) => r.join(" ").length >= 4) ?? [];
  return best.slice(0, 3).join(" ");
};

/** What stops "save as a rule", in plain words, or "" when it can be sent. The server checks the same, and the holder note too. */
export function ruleProblem(pattern: string, description: string, accountName?: string | null): string {
  const p = fold(pattern);
  if (p.length < 4) return "Ghi cụm chữ có trong nội dung, ít nhất 4 ký tự (ví dụ: phi sms).";
  if (p.length > 120) return "Cụm chữ tối đa 120 ký tự.";
  if (!ruleFits(p, description)) return "Nội dung giao dịch này không có cụm chữ đó.";
  const own = ownWords(accountName);
  if (own.size && p.split(" ").every((w) => own.has(w))) return "Cụm chữ này chỉ là tên tài khoản hoặc tên chủ tài khoản. Thêm chữ nói nội dung giao dịch.";
  return "";
}

export const ruleCaption = (pattern: string | null | undefined) => `Tự phân loại theo quy tắc “${pattern ?? ""}”.`;
export const directionText = (direction: string) => (direction === "IN" ? "Tiền vào" : "Tiền ra");
