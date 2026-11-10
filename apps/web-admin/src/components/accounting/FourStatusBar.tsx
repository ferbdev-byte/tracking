import { Entry } from "./types";
import { recordState, moneyState, checkState, advanceState, type Tone } from "./overviewLogic";
import "../calm/calm-primitives.css";

/**
 * The states of one record (see docs/financial-audit/15), one chip per dimension. Never merged into one label:
 * "Đã ghi nhận" does not mean the money moved, and money that moved is not necessarily matched to a bank statement line.
 * Bank matching is not known on a record, so the last chip only speaks about the record's own check ("đối chiếu hồ sơ").
 * Calm Enterprise: each state is a light StatusChip (calm-chip), never a large colour block. Each chip explains itself on hover
 * and to screen readers.
 */
const tones: Record<Tone, string> = {
  ok: "calm-chip calm-chip--ok",
  wait: "calm-chip calm-chip--warn",
  neutral: "calm-chip calm-chip--mute",
  bad: "calm-chip calm-chip--danger",
};
const mark: Record<Tone, string> = { ok: "✓", wait: "…", neutral: "–", bad: "!" };

function Chip({ dimension, label, tone, help, compact }: { dimension: string; label: string; tone: Tone; help: string; compact: boolean }) {
  return (
    <li className={`${tones[tone]} inline-flex items-center gap-1.5${compact ? "" : " px-3 py-1"}`} style={{ whiteSpace: "normal" }} title={help}>
      <span style={{ opacity: 0.75, fontWeight: 400 }}>{dimension}</span>
      <span className="font-semibold">
        <span aria-hidden="true">{mark[tone]} </span>
        {label}
      </span>
      <span className="sr-only">. {help}</span>
    </li>
  );
}

export default function FourStatusBar({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const r = recordState(entry), m = moneyState(entry), c = checkState(entry), adv = advanceState(entry);
  return (
    <ul aria-label="Trạng thái của hồ sơ" className={compact ? "flex flex-col items-start gap-1" : "flex flex-wrap gap-2"} style={{ margin: 0, padding: 0, listStyle: "none" }}>
      <Chip compact={compact} dimension="Hồ sơ" label={r.label} tone={r.tone} help={r.help} />
      <Chip compact={compact} dimension="Tiền" label={m.label} tone={m.tone} help={m.help} />
      {adv && <Chip compact={compact} dimension="Tạm ứng" label={adv.label} tone={adv.tone} help={adv.help} />}
      {(entry.bankMatched ?? 0) > 0 && <Chip compact={compact} dimension="Ngân hàng" label="Đã đối soát" tone="ok" help="Lần thu/chi này đã khớp với một dòng sao kê ngân hàng." />}
      {entry.pendingAdjustments > 0 && <Chip compact={compact} dimension="Điều chỉnh" label="Đang chờ duyệt" tone="wait" help="Có yêu cầu sửa sai sót đang chờ người khác duyệt." />}
      {!compact && c.tone === "ok" && <Chip compact={compact} dimension="Đối chiếu hồ sơ" label={c.label} tone={c.tone} help={c.help} />}
    </ul>
  );
}
