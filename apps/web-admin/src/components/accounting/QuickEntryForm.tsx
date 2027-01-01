"use client";
import { useEffect, useId, useState } from "react";
import { money, dateLabel, today, inputStyle, buttonStyle, primaryStyle, purposeGroups } from "./types";
import { useScrap } from "./AccountingShell";
import { Draft, payOf, digitsOnly, groupDigits, validAmount, KINDS_WITHOUT_PARTY } from "./entryForm";
import { CatalogAccount, accountChoice, accountLabel, NO_BANK_ACCOUNT } from "./paymentAccount";
import { needsDocumentToPost, payVerb, recordSteps, MAX_FILES } from "./recordPlan";
import { PartyPicker, FilePicker, type RecordProgress } from "./EntryWizard";
import { quickProblems, QUICK_KIND, type QuickMode } from "./quickEntry";
import { needsOwnerApproval, limitLabel } from "./spendApproval";
import GoodsEditor from "./GoodsEditor";
import { goodsTotal, cashPaymentWarning } from "./goodsForm";

type Req = (path: string, options?: RequestInit) => Promise<Response>;
type Person = { id: string; name: string; employeeCode: string | null; position: string | null };
type Duplicate = { id: string; title: string; amount: string; date: string; creatorName: string };

/**
 * One screen for the everyday jobs (owner, master plan §III): money in/out, a debt, a work advance.
 * Only what the job needs is visible: who, how much, what for, paid or not (and how), a document if there is one.
 * Date, group, place, note and reference are folded under "Thêm chi tiết" with safe defaults (today, auto reference).
 * "Ghi" sends the same server steps as before (save → attach → record → one payment line when paid), each confirmed by the
 * server before the next; no step is reported done before the server says so.
 */
export default function QuickEntryForm({
  mode, draft, setDraft, busy, request, files, setFiles, bankAccounts, people, progress, onRecord, onSave, onCancel, spendLimit = null,
}: {
  /** The owner's "Mức chi phải duyệt" (GET /accounting/context); null while unknown. */
  spendLimit?: string | null;
  mode: QuickMode;
  draft: Draft;
  setDraft: (d: Draft) => void;
  busy: boolean;
  request: Req;
  files: File[];
  setFiles: (f: File[]) => void;
  bankAccounts: CatalogAccount[] | null;
  /** Employees of the organisation (work advance only). */
  people: Person[] | null;
  progress: RecordProgress | null;
  onRecord: () => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const uid = useId();
  const [showErrors, setShowErrors] = useState(false);
  const [dups, setDups] = useState<Duplicate[]>([]);
  // what is typed in the party search box but not chosen yet
  const [partyText, setPartyText] = useState("");
  const scrap = useScrap() === true; // B242: goods and the "Kinh doanh / mua hàng" group only while the scrap trade is on
  const pay = payOf(draft);
  const bank = accountChoice(bankAccounts);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const locked = !!progress && progress.done.length > 0;
  const problems = quickProblems(mode, draft, bank, partyText);
  const v = payVerb(draft.kind);
  const kinds = QUICK_KIND[mode];
  const incoming = ["INCOME", "RECEIVABLE"].includes(draft.kind);
  const goods = mode === "advance" ? [] : draft.goods ?? [];
  const byGoods = goods.length > 0;
  const cashWarning = pay.paidNow === "yes" ? cashPaymentWarning(draft.kind, pay.payMethod, draft.amount) : null;

  // "Có thể đã nhập rồi": same amount, person and dates around — a warning, never a block (existing server check)
  useEffect(() => {
    if (!validAmount(draft.amount) || !draft.date || !(draft.partyId || draft.party)) { setDups([]); return; }
    let live = true;
    const qs = new URLSearchParams({ amount: draft.amount, date: draft.date });
    if (draft.partyId) qs.set("partyId", draft.partyId); else qs.set("party", draft.party);
    const t = setTimeout(() => request(`/entries/duplicate-check?${qs}`).then((r) => r.json()).then((d) => live && setDups(d.data || [])).catch(() => undefined), 300);
    return () => { live = false; clearTimeout(t); };
  }, [draft.amount, draft.date, draft.partyId, draft.party, request]);

  const submit = () => {
    if (problems.length) { setShowErrors(true); return; }
    onRecord();
  };
  const err = (k: string) => (showErrors ? problems.find((p) => p.field === k)?.text : undefined);
  const ask = needsOwnerApproval(draft.kind, draft.amount, spendLimit);
  const steps = recordSteps(draft.kind, files.length, pay, ask);

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) submit(); }} className="grid gap-4">
      {kinds.length > 1 && (
        <div className="acct-seg" role="group" aria-label="Loại khoản">
          {kinds.map((k) => (
            <button key={k.kind} type="button" aria-pressed={draft.kind === k.kind} disabled={busy || locked}
              onClick={() => set({ kind: k.kind, paidNow: k.paidByDefault ? (draft.paidNow || "") : "no", noParty: KINDS_WITHOUT_PARTY.includes(k.kind) ? draft.noParty : false })}>
              {k.label}
            </button>
          ))}
        </div>
      )}
      <p className="acct-hint" style={{ margin: 0 }}>{kinds.find((k) => k.kind === draft.kind)?.help}</p>

      {mode === "advance" ? (
        <div>
          <label htmlFor={`${uid}-emp`} className="acct-label">Nhân viên nhận tiền ứng</label>
          <select id={`${uid}-emp`} className={inputStyle} disabled={busy || locked || people === null} value={people?.find((p) => p.name === draft.party)?.id ?? ""} aria-invalid={err("party") ? true : undefined}
            onChange={(e) => { const p = people?.find((x) => x.id === e.target.value); set({ party: p?.name ?? "", partyId: "", noParty: false }); }}>
            <option value="">{people === null ? "Đang tải danh sách nhân viên…" : "Chọn nhân viên…"}</option>
            {(people ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{p.employeeCode ? ` · ${p.employeeCode}` : ""}{p.position ? ` · ${p.position}` : ""}</option>)}
          </select>
          {err("party") && <p className="acct-error">{err("party")}</p>}
        </div>
      ) : (
        <PartyPicker draft={draft} set={set} request={request} error={err("party")} uid={uid} onQuery={setPartyText} />
      )}

      {mode !== "advance" && scrap && (
        <div>
          <GoodsEditor kind={draft.kind} rows={goods} disabled={busy || locked} uid={uid} showErrors={showErrors} request={request}
            onChange={(rows) => set({ goods: rows, amount: rows.length ? goodsTotal(rows) ?? "" : draft.amount })} />
          {err("goods") && <p className="acct-error">{err("goods")}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-amount`} className="acct-label">Số tiền (đồng){byGoods ? " — tự tính từ hàng hóa" : ""}</label>
          <input id={`${uid}-amount`} inputMode="numeric" autoComplete="off" placeholder="Ví dụ: 1.500.000" disabled={busy || locked} readOnly={byGoods}
            aria-invalid={err("amount") ? true : undefined} value={groupDigits(draft.amount)} maxLength={16}
            onChange={(e) => set({ amount: digitsOnly(e.target.value).slice(0, 12) })} className={`${inputStyle} acct-input--big`} />
          <p className={err("amount") ? "acct-error" : "acct-hint acct-navy"}>{err("amount") || (validAmount(draft.amount) ? money(draft.amount) : "Chỉ cần gõ số, dấu chấm tự thêm.")}</p>
        </div>
        {mode === "debt" && (
          <div>
            <label htmlFor={`${uid}-due`} className="acct-label">Hạn thanh toán</label>
            <input id={`${uid}-due`} type="date" value={draft.dueDate} disabled={busy || locked} aria-invalid={err("dueDate") ? true : undefined} onChange={(e) => set({ dueDate: e.target.value })} className={inputStyle} />
            {err("dueDate") ? <p className="acct-error">{err("dueDate")}</p> : <p className="acct-hint">Quá hạn sẽ hiện ở “Cần xử lý”.</p>}
          </div>
        )}
      </div>

      <div>
        <label htmlFor={`${uid}-title`} className="acct-label">{mode === "advance" ? "Mục đích ứng tiền" : "Nội dung"}</label>
        <input id={`${uid}-title`} value={draft.title} maxLength={200} disabled={busy || locked} aria-invalid={err("title") ? true : undefined}
          placeholder={kinds.find((k) => k.kind === draft.kind)?.example} onChange={(e) => set({ title: e.target.value })} className={inputStyle} />
        {err("title") && <p className="acct-error">{err("title")}</p>}
      </div>

      <fieldset className="acct-fieldset" style={{ margin: 0 }}>
        <legend>{mode === "advance" ? "Đã đưa tiền ứng chưa?" : mode === "debt" ? (incoming ? "Khách đã trả ngay một phần nào chưa?" : "Đã trả ngay chưa?") : `Đã ${v} tiền chưa?`}</legend>
        <div className="flex flex-wrap gap-4">
          <label className="acct-check"><input type="radio" name={`${uid}-paid`} checked={pay.paidNow === "yes"} disabled={busy || locked} onChange={() => set({ paidNow: "yes" })} /> <span><strong>Đã {v}</strong>{validAmount(draft.amount) ? ` đủ ${money(draft.amount)}` : ""}</span></label>
          <label className="acct-check"><input type="radio" name={`${uid}-paid`} checked={pay.paidNow === "no"} disabled={busy || locked} onChange={() => set({ paidNow: "no" })} /> <span><strong>Chưa</strong>: ghi sau ở hồ sơ{mode === "debt" ? ", trả nhiều lần được" : ""}</span></label>
        </div>
        {err("paidNow") && <p className="acct-error">{err("paidNow")}</p>}
        {pay.paidNow === "yes" && (
          <div className="mt-2 flex flex-wrap items-end gap-4">
            <div className="flex flex-wrap gap-4" role="group" aria-label={incoming ? "Tiền về bằng" : "Tiền đi bằng"}>
              <label className="acct-check"><input type="radio" name={`${uid}-method`} checked={pay.payMethod === "CASH"} disabled={busy || locked} onChange={() => set({ payMethod: "CASH" })} /> <span>Tiền mặt</span></label>
              <label className="acct-check"><input type="radio" name={`${uid}-method`} checked={pay.payMethod === "BANK"} disabled={busy || locked} onChange={() => set({ payMethod: "BANK" })} /> <span>Chuyển khoản</span></label>
            </div>
            {pay.payMethod === "BANK" && bank.state === "many" && (
              <div>
                <label htmlFor={`${uid}-acct`} className="acct-label">{incoming ? "Về tài khoản" : "Từ tài khoản"}</label>
                <select id={`${uid}-acct`} value={pay.payAccountId} disabled={busy || locked} onChange={(e) => set({ payAccountId: e.target.value })} className={inputStyle}>
                  <option value="">Chọn tài khoản…</option>
                  {bank.options.map((o) => <option key={o.id} value={o.id}>{accountLabel(o)}</option>)}
                </select>
              </div>
            )}
            {pay.payMethod === "BANK" && bank.state === "one" && <p className="acct-caption" style={{ margin: 0 }}>{incoming ? "Về" : "Từ"} {accountLabel(bank.account)}</p>}
          </div>
        )}
        {pay.paidNow === "yes" && pay.payMethod === "BANK" && bank.state === "none" && (
          <p role="alert" className="acct-warn mt-2" style={{ marginBottom: 0 }}>{NO_BANK_ACCOUNT} Chọn Tiền mặt, hoặc chọn “Chưa” rồi ghi sau khi chủ thiết lập tài khoản.</p>
        )}
        {err("payMethod") && <p className="acct-error">{err("payMethod")}</p>}
        {cashWarning && <p role="note" className="acct-warn mt-2" style={{ marginBottom: 0 }}>{cashWarning}</p>}
      </fieldset>

      <div>
        <label htmlFor={`${uid}-files`} className="acct-label">Chứng từ (ảnh hoặc PDF, nếu có; tối đa {MAX_FILES} tệp)</label>
        <FilePicker id={`${uid}-files`} files={files} setFiles={setFiles} disabled={busy || locked} />
        {needsDocumentToPost(draft.kind) && !files.length && <p className="acct-hint">Chưa có chứng từ cũng lưu được: hồ sơ ghi “thiếu chứng từ”, bổ sung sau ở tab Chứng từ của hồ sơ.</p>}
      </div>

      <details className="acct-details">
        <summary>Thêm chi tiết (ngày khác, nhóm, kho, ghi chú, mã phiếu)</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-date`} className="acct-label">Ngày</label>
            <input id={`${uid}-date`} type="date" value={draft.date} max={pay.paidNow === "yes" ? today() : undefined} disabled={busy || locked} aria-invalid={err("date") ? true : undefined} onChange={(e) => set({ date: e.target.value, payDate: e.target.value })} className={inputStyle} />
            {err("date") ? <p className="acct-error">{err("date")}</p> : <p className="acct-hint">Mặc định hôm nay.</p>}
          </div>
          {pay.paidNow === "yes" && (
            <div>
              <label htmlFor={`${uid}-ref`} className="acct-label">Số phiếu / mã giao dịch (không bắt buộc)</label>
              <input id={`${uid}-ref`} value={pay.payReference} maxLength={100} disabled={busy || locked} placeholder="Để trống: hệ thống tự đánh số" onChange={(e) => set({ payReference: e.target.value })} className={inputStyle} />
            </div>
          )}
          {mode !== "advance" && (
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-cat`} className="acct-label">Nhóm</label>
              <div className="acct-chips" role="group" aria-label="Chọn nhanh nhóm" style={{ margin: "4px 0 8px" }}>
                {purposeGroups(scrap).map((g) => (
                  <button key={g} type="button" className={`acct-btn acct-btn--sm${draft.category === g ? " acct-btn--primary" : ""}`} aria-pressed={draft.category === g} disabled={busy || locked} onClick={() => set({ category: draft.category === g ? "" : g })}>{g}</button>
                ))}
              </div>
              <input id={`${uid}-cat`} value={draft.category} maxLength={100} disabled={busy || locked} placeholder="Hoặc gõ nhóm khác" onChange={(e) => set({ category: e.target.value })} className={inputStyle} />
            </div>
          )}
          <div>
            <label htmlFor={`${uid}-wp`} className="acct-label">Kho / công trình</label>
            <input id={`${uid}-wp`} value={draft.workplace} maxLength={200} disabled={busy || locked} onChange={(e) => set({ workplace: e.target.value })} className={inputStyle} />
          </div>
          <div>
            <label htmlFor={`${uid}-note`} className="acct-label">Ghi chú</label>
            <input id={`${uid}-note`} value={draft.note} maxLength={2000} disabled={busy || locked} onChange={(e) => set({ note: e.target.value })} className={inputStyle} />
          </div>
        </div>
      </details>

      {dups.length > 0 && (
        <div role="alert" className="acct-warn">
          <p className="font-semibold" style={{ margin: 0 }}>Có thể đã nhập rồi: {dups.map((d) => `${d.title} (${money(d.amount)}, ${dateLabel(d.date)}, ${d.creatorName})`).join("; ")}.</p>
          <p style={{ margin: "4px 0 0", fontSize: 13 }}>Chỉ là cảnh báo. Nếu là khoản khác, vẫn ghi được.</p>
        </div>
      )}

      {progress && (
        <div role="status" aria-live="polite">
          <ul className="acct-checks">
            {steps.map((s) => {
              const ok = progress.done.includes(s.id), bad = progress.failed === s.id, now = progress.running === s.id;
              return <li key={s.id} className="acct-check-row"><span className={`acct-mark acct-mark--${ok ? "ok" : bad ? "bad" : "wait"}`} aria-hidden="true">{ok ? "✓" : bad ? "✗" : now ? "…" : "○"}</span><span style={{ flex: 1 }}>{s.label}{ok ? ": máy chủ đã xác nhận" : bad ? ": chưa xong" : now ? ": đang gửi…" : ""}</span></li>;
            })}
          </ul>
          {progress.failed && <p role="alert" className="acct-alert mt-2">{progress.error} Bước có dấu ✓ đã lưu, không làm lại. Bấm nút {ask ? "Gửi Xin chi" : "Ghi"} để làm tiếp phần còn lại.</p>}
        </div>
      )}
      {showErrors && problems.length > 0 && <p role="alert" className="acct-alert" style={{ margin: 0 }}>Còn {problems.length} mục cần điền (xem chữ đỏ).</p>}
      {ask && spendLimit && <p role="note" className="acct-warn" style={{ margin: 0 }}>Khoản chi trên {limitLabel(spendLimit)} cần chủ công ty duyệt. Bấm nút dưới để gửi Xin chi; khoản này chưa vào sổ cho tới khi được duyệt.</p>}

      <footer className="flex flex-wrap items-center justify-between gap-3" style={{ borderTop: "1px solid var(--calm-line)", paddingTop: 16 }}>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonStyle} disabled={busy || locked} onClick={onCancel}>Hủy</button>
          {!locked && <button type="button" className={`${buttonStyle} acct-btn--ghost`} disabled={busy} onClick={() => { if (quickProblems(mode, { ...draft, paidNow: draft.paidNow || "no" }, bank, partyText).filter((p) => p.field !== "paidNow").length) { setShowErrors(true); return; } onSave(); }}>Lưu nháp</button>}
        </div>
        <button type="submit" className={primaryStyle} disabled={busy}>
          {busy ? "Đang ghi…" : `${ask ? "Gửi Xin chi" : kinds.find((k) => k.kind === draft.kind)?.verb ?? "Ghi"}${validAmount(draft.amount) ? ` ${money(draft.amount)}` : ""}`}
        </button>
      </footer>
    </form>
  );
}
