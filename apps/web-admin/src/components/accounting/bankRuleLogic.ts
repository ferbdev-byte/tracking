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

/** The words offered for a new rule: the first three words of the content that carry no number (dates, ids change each time). */
export const suggestPattern = (description: string) =>
  fold(description).split(" ").filter((w) => w && !/\d/.test(w)).slice(0, 3).join(" ");

/** What stops "save as a rule", in plain words, or "" when it can be sent. */
export function ruleProblem(pattern: string, description: string): string {
  const p = fold(pattern);
  if (p.length < 4) return "Ghi cụm chữ có trong nội dung, ít nhất 4 ký tự (ví dụ: phi sms).";
  if (p.length > 120) return "Cụm chữ tối đa 120 ký tự.";
  if (!ruleFits(p, description)) return "Nội dung giao dịch này không có cụm chữ đó.";
  return "";
}

export const ruleCaption = (pattern: string | null | undefined) => `Tự phân loại theo quy tắc “${pattern ?? ""}”.`;
export const directionText = (direction: string) => (direction === "IN" ? "Tiền vào" : "Tiền ra");
