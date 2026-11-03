import { Entry, paymentLabel, statuses } from "./types";
import "../calm/calm-primitives.css";

/**
 * Four independent states of one record (see docs/financial-audit/15). Never merge them into one
 * label: "Đã duyệt" does not mean the money was paid, and a paid record is not necessarily matched
 * to a bank statement line. Only facts the Entry already carries are shown; bank matching is not
 * known here, so the reconciliation chip speaks only about the record's own balance check.
 * Calm Enterprise: mỗi trạng thái là một StatusChip (calm-chip) nhạt màu, không bao giờ là màu lớn.
 */
type Tone = "ok" | "wait" | "neutral" | "bad";
const tones: Record<Tone, string> = {
  ok: "calm-chip calm-chip--ok",
  wait: "calm-chip calm-chip--warn",
  neutral: "calm-chip calm-chip--mute",
  bad: "calm-chip calm-chip--danger",
};
const mark: Record<Tone, string> = { ok: "✓", wait: "…", neutral: "–", bad: "!" };

function Chip({ dimension, label, tone, compact }: { dimension: string; label: string; tone: Tone; compact: boolean }) {
  return (
    <li className={`${tones[tone]} inline-flex items-center gap-1.5${compact ? "" : " px-3 py-1"}`} style={{ whiteSpace: "normal" }}>
      <span style={{ opacity: 0.75, fontWeight: 400 }}>{dimension}</span>
      <span className="font-semibold">
        <span aria-hidden="true">{mark[tone]} </span>
        {label}
      </span>
    </li>
  );
}

export default function FourStatusBar({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const approved = entry.status === "APPROVED";
  const paid = BigInt(entry.paid || "0");
  const recordTone: Tone = approved ? "ok" : entry.status === "REJECTED" ? "bad" : entry.status === "CANCELLED" ? "neutral" : "wait";
  const payTone: Tone = !approved ? "neutral" : BigInt(entry.remaining) === BigInt(0) ? "ok" : paid > BigInt(0) ? "wait" : "wait";
  const ledgerLabel = entry.pendingAdjustments > 0 ? "Chờ duyệt điều chỉnh" : paid > BigInt(0) ? "Đã ghi nhận tiền" : "Chưa có bản ghi tiền";
  const ledgerTone: Tone = entry.pendingAdjustments > 0 ? "wait" : paid > BigInt(0) ? "ok" : "neutral";
  const reconciled = entry.reconciledVersion !== null && entry.reconciledVersion === entry.version;
  return (
    <ul aria-label="Bốn trạng thái của hồ sơ" className={compact ? "flex flex-col items-start gap-1" : "flex flex-wrap gap-2"} style={{ margin: 0, padding: 0, listStyle: "none" }}>
      <Chip compact={compact} dimension="Hồ sơ" label={statuses[entry.status] ?? entry.status} tone={recordTone} />
      <Chip compact={compact} dimension="Thanh toán" label={paymentLabel(entry)} tone={payTone} />
      <Chip compact={compact} dimension="Ghi sổ" label={ledgerLabel} tone={ledgerTone} />
      <Chip compact={compact}
        dimension="Đối chiếu hồ sơ"
        label={reconciled ? "Đã đối chiếu phiên bản này" : approved ? "Chưa đối chiếu" : "Chưa áp dụng"}
        tone={reconciled ? "ok" : approved ? "wait" : "neutral"}
      />
    </ul>
  );
}
