import type { Entry } from "./types";
import { today } from "./types";
import { listState } from "./ledgerState";
import "../calm/calm-primitives.css";

const TONE = { ok: "calm-chip calm-chip--ok", wait: "calm-chip calm-chip--warn", neutral: "calm-chip calm-chip--mute", bad: "calm-chip calm-chip--danger" } as const;

/** The one state word of a record in a list; the explanation shows on hover and to screen readers. */
export default function ListStateChip({ entry }: { entry: Entry }) {
  const s = listState(entry, today());
  return (
    <span className={TONE[s.tone]} title={s.help} style={{ whiteSpace: "normal" }}>
      {s.label}
      <span className="sr-only">. {s.help}</span>
    </span>
  );
}
