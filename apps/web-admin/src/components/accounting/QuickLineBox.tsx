"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { money, dateLabel, today, inputStyle, buttonStyle, primaryStyle } from "./types";
import { accountChoice, type CatalogAccount } from "./paymentAccount";
import { planQuickLine, lineContext, KIND_CHOICES, type Answers } from "./quickLineDraft";
import type { Draft } from "./entryForm";
import type { LineParty } from "./quickLine";

type Req = (path: string, options?: RequestInit) => Promise<Response>;
type Named = { id: string; name: string };
type Duplicate = { id: string; title: string; amount: string; date: string; creatorName: string };

const EXAMPLES = [
  "chi 350k mua dầu máy cắt sắt tiền mặt",
  "thu 5tr Hòa Bình chuyển khoản",
  "nợ Minh Phát 5tr4 vật tư hạn 30/11",
  "ứng 2tr cho An đi công trình tiền mặt",
];

/**
 * "Ghi nhanh" (làm lại Kế toán, đợt 1): the accountant types one line as they would say it; the box shows what it
 * understood and asks at most one question at a time, with one-tap answers. It never writes anything itself: a ready line
 * is handed to the workspace as the one-screen form's own Draft and saved with the form's steps (same ids, checks, server
 * rules, progress and resume). Only reads here: partners, employees and bank accounts for understanding the line.
 */
export default function QuickLineBox({ request, onRecord, onOpenForm, onSalaryAdvance }: {
  request: Req;
  /** Save this Draft now with the form's steps (create → record → one payment line when the money moved). */
  onRecord: (draft: Omit<Draft, "id">) => void;
  /** Open the full one-screen form with what was understood, for details the line cannot carry. */
  onOpenForm: (draft: Omit<Draft, "id">) => void;
  onSalaryAdvance: () => void;
}) {
  const uid = useId();
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  const [parties, setParties] = useState<LineParty[]>([]);
  const [people, setPeople] = useState<Named[]>([]);
  const [accounts, setAccounts] = useState<CatalogAccount[] | null>(null);
  const [dups, setDups] = useState<Duplicate[]>([]);
  const [sent, setSent] = useState("");
  const loaded = useRef(false);

  // what the line is understood against: loaded once, on first use (reads only)
  const loadContext = () => {
    if (loaded.current) return;
    loaded.current = true;
    // partners with how money last moved with them (đợt 4); the plain partner list if that is not available
    request("/quick/context").then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => setParties(Array.isArray(d.parties) ? d.parties : []))
      .catch(() => request("/parties?limit=50").then((r) => r.json()).then((d) => setParties(Array.isArray(d.data) ? d.data.map((p: Named) => ({ id: p.id, name: p.name })) : [])).catch(() => undefined));
    request("/salary-advances/employees").then((r) => r.json()).then((d) => setPeople(Array.isArray(d.data) ? d.data.map((p: Named) => ({ id: p.id, name: p.name })) : [])).catch(() => undefined);
    request("/accounts").then((r) => r.json()).then((d) => setAccounts(Array.isArray(d.data) ? d.data : [])).catch(() => setAccounts([]));
  };

  const plan = useMemo(
    () => planQuickLine(text, lineContext(parties, people), answers, accountChoice(accounts), today()),
    [text, answers, parties, people, accounts],
  );
  const ready = plan.state === "ready" ? plan : null;

  // "Có thể đã nhập rồi": the form's own duplicate check, a warning only
  useEffect(() => {
    const d = ready?.draft;
    if (!d || !(d.partyId || d.party)) { setDups([]); return; }
    let live = true;
    const qs = new URLSearchParams({ amount: d.amount, date: d.date });
    if (d.partyId) qs.set("partyId", d.partyId); else qs.set("party", d.party);
    const t = setTimeout(() => request(`/entries/duplicate-check?${qs}`).then((r) => r.json()).then((x) => live && setDups(x.data || [])).catch(() => undefined), 300);
    return () => { live = false; clearTimeout(t); };
  }, [ready?.draft.amount, ready?.draft.date, ready?.draft.partyId, ready?.draft.party, request]);

  const change = (value: string) => { setText(value); setAnswers({}); setSent(""); };
  const record = () => {
    if (!ready || sent === text) return; // one press per line: the workspace shows the steps from here
    setSent(text);
    onRecord(ready.draft);
    setText("");
    setAnswers({});
  };
  const kindLabel = (k: string | null) => KIND_CHOICES.find((c) => c.kind === k)?.label;
  const line = plan.state === "empty" ? null : plan.line;
  const amount = line?.amount ? money(line.amount) : null;

  return (
    <section className="acct-card acct-quickline" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`} className="acct-h2">Ghi nhanh</h2>
      <p className="acct-hint" style={{ margin: "2px 0 12px" }}>Gõ như khi nói. Hệ thống điền phần còn lại; bạn xem lại rồi bấm Ghi.</p>
      <form className="acct-quickline-row" onSubmit={(e) => { e.preventDefault(); record(); }}>
        <label htmlFor={`${uid}-in`} className="sr-only">Ghi nhanh một khoản</label>
        <input id={`${uid}-in`} value={text} onFocus={loadContext} onChange={(e) => change(e.target.value)} autoComplete="off" maxLength={300}
          placeholder="Ví dụ: chi 350k mua dầu máy cắt sắt tiền mặt" className={`${inputStyle} acct-input--big`} aria-describedby={`${uid}-out`} />
        <button type="submit" className={primaryStyle} disabled={!ready}>{ready ? `Ghi ${money(ready.draft.amount)}` : "Ghi"}</button>
      </form>
      {!text && (
        <div className="acct-chips" role="group" aria-label="Câu mẫu" style={{ marginTop: 10 }}>
          {EXAMPLES.map((x) => <button key={x} type="button" className={`${buttonStyle} acct-btn--sm acct-btn--ghost`} onClick={() => { loadContext(); change(x); }}>{x}</button>)}
        </div>
      )}

      <div id={`${uid}-out`} aria-live="polite">
        {plan.state === "salary-advance" && (
          <div className="acct-quickline-card">
            <p style={{ margin: 0 }}><strong>Ứng lương</strong>{plan.person ? ` cho ${plan.person.name}` : ""}{plan.amount ? ` · ${money(plan.amount)}` : ""}</p>
            <p className="acct-hint" style={{ margin: "4px 0 10px" }}>Ứng lương có màn riêng: chọn nhân viên, nhập tiền, xác nhận một lần; tự trừ vào lương.</p>
            <button type="button" className={primaryStyle} onClick={onSalaryAdvance}>Mở Ứng lương</button>
          </div>
        )}
        {(plan.state === "ask" || plan.state === "ready") && (
          <div className="acct-quickline-card">
            <p className="acct-quickline-top">
              {kindLabel(plan.kind) && <span className="acct-quickline-kind">{kindLabel(plan.kind)}</span>}
              <span className="acct-quickline-amount acct-num">{amount ?? "— đ"}</span>
            </p>
            {plan.state === "ready" && (
              <dl className="acct-quickline-facts">
                {plan.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            )}
            {plan.state === "ask" && (
              <div className="acct-quickline-ask">
                <p className="acct-warn-text" style={{ margin: 0, fontWeight: 600 }}>{plan.question.text}</p>
                {plan.question.choices.length > 0 && (
                  <div className="acct-chips" role="group" aria-label={plan.question.text}>
                    {plan.question.choices.map((c) => (
                      <button key={c.label} type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => setAnswers({ ...answers, ...c.answer })}>{c.label}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {dups.length > 0 && (
              <p role="alert" className="acct-warn" style={{ margin: "10px 0 0" }}>
                Có thể đã nhập rồi: {dups.map((d) => `${d.title} (${money(d.amount)}, ${dateLabel(d.date)}, ${d.creatorName})`).join("; ")}. Nếu là khoản khác, vẫn ghi được.
              </p>
            )}
            {plan.state === "ready" && (
              <p className="acct-hint" style={{ margin: "10px 0 0" }}>
                {plan.learned.length > 0 && <>Tự điền: {plan.learned.join(", ")}. </>}
                Bấm Ghi hoặc Enter: hệ thống lưu, ghi nhận{plan.draft.paidNow === "yes" ? " và ghi tiền" : ""} như biểu mẫu thường. Chưa có chứng từ thì khoản hiện “thiếu chứng từ”, bổ sung sau.{" "}
                <button type="button" className="acct-link" onClick={() => onOpenForm(plan.draft)}>Thêm chi tiết</button>
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
