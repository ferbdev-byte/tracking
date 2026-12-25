"use client";
import { useEffect, useId, useRef, useState } from "react";
import { kinds, money, dateLabel, inputStyle, buttonStyle, primaryStyle, purposeGroups } from "./types";
import { useScrap } from "./AccountingShell";
import {
  Draft,
  StepId,
  stepsFor,
  payOf,
  KINDS_WITHOUT_PARTY,
  NO_PARTY_LABEL,
  groupDigits,
  digitsOnly,
  validAmount,
  validateStep,
  firstIncompleteStep,
  saveLocalDraft,
  clearLocalDraft,
} from "./entryForm";
import { CatalogAccount, accountChoice, accountLabel, NO_BANK_ACCOUNT } from "./paymentAccount";
import {
  PayFields,
  payQuestion,
  payVerb,
  paidLaterByDefault,
  validatePay,
  documentProblem,
  needsDocumentToPost,
  fileProblem,
  whatHappens,
  recordSteps,
  MAX_FILES,
  type RecordStepId,
} from "./recordPlan";
import { needsOwnerApproval } from "./spendApproval";
import GoodsEditor from "./GoodsEditor";
import { ACCEPT, prepareForUpload } from "./phonePhoto";
import { GOODS_KINDS, goodsTotal, cashPaymentWarning } from "./goodsForm";

type Req = (path: string, options?: RequestInit) => Promise<Response>;
type Party = { id: string; name: string; taxCode?: string | null; uses?: number };
type Duplicate = { id: string; title: string; party: string; amount: string; date: string; status: string; creatorName: string };
/** What "Ghi nhận" has done so far: steps confirmed by the server, the one that failed and why. */
export type RecordProgress = { done: RecordStepId[]; running: RecordStepId | null; failed: RecordStepId | null; error: string };

const STEP_HELP: Record<StepId, string> = {
  who: "Khoản này là gì và liên quan đến ai. Chọn người hoặc đơn vị trong danh mục để lần sau không phải gõ lại.",
  money: "Nhập số tiền theo hóa đơn hoặc thỏa thuận, và ngày phát sinh.",
  notes: "Đính kèm ảnh hoặc PDF chứng từ. Chưa có thì ghi lý do; bổ sung sau cũng được.",
  pay: "Chỉ chọn “Đã” khi tiền đã thực sự đi hoặc về. Hệ thống không chuyển tiền ngân hàng, chỉ ghi lại việc đã làm.",
  review: "Xem lại toàn bộ. Bấm Ghi nhận để lưu vào sổ. Muốn làm tiếp sau thì chọn Chỉ lưu nháp: bản nháp: chưa duyệt, chưa ghi nhận tiền.",
};
const KIND_HELP: Record<string, string> = {
  INCOME: "Tiền công ty đã nhận hoặc sắp nhận, không phát sinh công nợ. Ví dụ: bán phế liệu, khách trả tiền.",
  EXPENSE: "Chi phí đã hoặc sắp chi, không phát sinh công nợ. Ví dụ: xăng dầu, sửa xe, mua vật tư trả ngay.",
  ADVANCE: "Tiền đưa trước cho một người đi mua hoặc đi công tác; sau này người đó nộp chứng từ để quyết toán hoặc trả lại tiền thừa.",
  RECEIVABLE: "Khách hàng còn nợ công ty, có ngày đến hạn. Khi khách trả, mở khoản nợ và ghi đã thu (trả nhiều lần được).",
  PAYABLE: "Công ty còn nợ nhà cung cấp, có ngày đến hạn. Khi trả, mở khoản nợ và ghi đã trả (trả nhiều lần được).",
  PAYROLL: "Thanh toán lương từ bảng lương đã phát hành; không sửa số tiền ở đây. Lương luôn cần chủ duyệt trước khi ghi tiền.",
  TRANSFER_OUT: "Chuyển tiền sang một tài khoản khác của chính công ty. Không tính là chi phí.",
  TRANSFER_IN: "Nhận tiền về từ một tài khoản khác của chính công ty. Không tính là doanh thu.",
};
const TITLE_EXAMPLE: Record<string, string> = {
  INCOME: "Ví dụ: Bán sắt phế liệu cho Cty Hòa Phát",
  EXPENSE: "Ví dụ: Mua dầu máy cắt sắt",
  ADVANCE: "Ví dụ: Ứng tiền mua vật tư công trình B",
  RECEIVABLE: "Ví dụ: Bán hàng cho khách, hẹn trả cuối tháng",
  PAYABLE: "Ví dụ: Mua thép chưa trả tiền, hóa đơn 0012",
  TRANSFER_OUT: "Ví dụ: Chuyển sang quỹ tiền mặt",
  TRANSFER_IN: "Ví dụ: Nhận lại từ quỹ tiền mặt",
};
const RECORD_NOUN: Record<string, string> = {
  EXPENSE: "khoản chi", INCOME: "khoản thu", ADVANCE: "tạm ứng", RECEIVABLE: "khoản phải thu", PAYABLE: "khoản phải trả",
  TRANSFER_OUT: "khoản chuyển đi", TRANSFER_IN: "khoản chuyển về",
};
/** Who the other side is, in the words of the kind. */
const partyWord = (kind: string) =>
  kind === "ADVANCE" ? "Người nhận tạm ứng" : ["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(kind) ? "Người hoặc đơn vị trả tiền" : "Người hoặc đơn vị nhận tiền";

export default function EntryWizard({
  draft,
  setDraft,
  editing,
  userId,
  busy,
  request,
  files,
  setFiles,
  bankAccounts,
  progress,
  onRecord,
  onSave,
  onCancel,
  spendLimit = null,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  editing: boolean;
  /** The owner's "Mức chi phải duyệt" (GET /accounting/context); null while unknown. */
  spendLimit?: string | null;
  userId: string;
  busy: boolean;
  request: Req;
  /** Files chosen now; they are sent only after the record exists on the server. */
  files: File[];
  setFiles: (f: File[]) => void;
  /** Company bank accounts (null = still loading). */
  bankAccounts: CatalogAccount[] | null;
  progress: RecordProgress | null;
  /** Save + record (+ attach, + one payment line when the money has moved). */
  onRecord: () => void;
  /** Save as a draft only. */
  onSave: () => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<StepId>("who");
  const [showErrors, setShowErrors] = useState(false);
  const scrap = useScrap() === true; // B242: the scrap trade's quick-pick group only while it is on
  const steps = stepsFor(draft.kind, editing);
  const idx = Math.max(0, steps.findIndex((s) => s.id === step));
  const pay = payOf(draft);
  const bank = accountChoice(bankAccounts);
  const canRecord = !editing && draft.kind !== "PAYROLL";
  const ask = canRecord && needsOwnerApproval(draft.kind, draft.amount, spendLimit);
  /** Once the server holds the record, the form only retries what is left: the data it was saved with can no longer change here. */
  const locked = !!progress && progress.done.length > 0;
  const docProblem = canRecord ? documentProblem(draft.kind, files.length, draft.missingDocumentReason) : null;
  const errors: Record<string, string> =
    step === "pay" ? validatePay(draft.kind, pay, bank) : step === "notes" ? {} : validateStep(step, draft);
  const heading = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const payroll = draft.kind === "PAYROLL";
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  // Autosave locally (new records only) so closing the dialog by mistake loses nothing. Files are not kept (they are not text).
  useEffect(() => {
    if (editing) return;
    const timer = setTimeout(() => saveLocalDraft(userId, draft), 400);
    return () => clearTimeout(timer);
  }, [draft, editing, userId]);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  // Debts are usually paid later: propose "chưa" once, the person can still change it.
  useEffect(() => {
    if (canRecord && !draft.paidNow && paidLaterByDefault(draft.kind)) set({ paidNow: "no" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.kind]);

  const go = (target: StepId) => {
    setShowErrors(false);
    setStep(target);
  };
  const next = () => {
    if (Object.keys(errors).length) return setShowErrors(true);
    go(steps[Math.min(idx + 1, steps.length - 1)].id);
  };
  /** The first step that still blocks recording now. */
  const blockingStep = (): StepId | null => {
    const bad = firstIncompleteStep(draft);
    if (bad) return bad;
    if (docProblem) return "notes";
    if (canRecord && Object.keys(validatePay(draft.kind, pay, bank)).length) return "pay";
    return null;
  };
  const record = () => {
    const bad = blockingStep();
    if (bad) {
      go(bad);
      setShowErrors(true);
      return;
    }
    onRecord();
  };
  const saveOnly = () => {
    const bad = firstIncompleteStep(draft);
    if (bad) {
      go(bad);
      setShowErrors(true);
      return;
    }
    onSave();
  };
  const verbTitle = ask ? "Gửi Xin chi" : canRecord ? `Ghi nhận ${RECORD_NOUN[draft.kind] ?? "khoản này"}` : editing ? "Lưu thay đổi" : "Lưu hồ sơ";

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (step !== "review") next();
        else if (canRecord) record();
        else saveOnly();
      }}
    >
      <ol className="acct-steps" aria-label="Các bước">
        {steps.map((s, i) => (
          <li key={s.id} aria-current={s.id === step ? "step" : undefined} className={s.id === step ? "acct-navy" : i < idx ? "acct-muted" : "acct-subtle"}>
            {i < idx ? (
              <button type="button" aria-label={`Về bước ${i + 1}: ${s.title}`} onClick={() => go(s.id)} disabled={busy || locked}>
                {i + 1}. {s.title}
              </button>
            ) : (
              <span>
                {i + 1}. {s.title}
              </span>
            )}
          </li>
        ))}
      </ol>
      <h3 ref={heading} tabIndex={-1} className="acct-h2 outline-none">
        Bước {idx + 1}/{steps.length}: {step === "pay" ? payQuestion(draft.kind) : steps[idx].title}
      </h3>
      <p className="acct-lead" style={{ marginBottom: 16 }}>{STEP_HELP[step]}</p>

      {step === "who" && (
        <div className="grid gap-4">
          <div>
            <label htmlFor={`${uid}-kind`} className="acct-label">Loại khoản</label>
            <select
              id={`${uid}-kind`}
              value={draft.kind}
              disabled={editing || payroll}
              onChange={(e) => {
                const kind = e.target.value;
                set({ kind, noParty: KINDS_WITHOUT_PARTY.includes(kind) ? draft.noParty : false, paidNow: paidLaterByDefault(kind) ? "no" : "" });
              }}
              className={inputStyle}
            >
              {Object.entries(kinds)
                .filter(([key]) => key !== "PAYROLL" || payroll)
                .map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
            </select>
            <p className="acct-hint">{KIND_HELP[draft.kind]}</p>
          </div>
          {!payroll && (
            <div>
              <label htmlFor={`${uid}-cat`} className="acct-label">Nhóm (không bắt buộc)</label>
              <div className="acct-chips" role="group" aria-label="Chọn nhanh nhóm" style={{ margin: "4px 0 8px" }}>
                {purposeGroups(scrap).map((g) => (
                  <button key={g} type="button" className={`acct-btn acct-btn--sm${draft.category === g ? " acct-btn--primary" : ""}`} aria-pressed={draft.category === g} onClick={() => set({ category: draft.category === g ? "" : g })}>{g}</button>
                ))}
              </div>
              <CategoryInput id={`${uid}-cat`} value={draft.category} request={request} onChange={(category) => set({ category })} />
            </div>
          )}
          <TextField id={`${uid}-title`} label="Mục đích / nội dung (ghi ngắn gọn)" placeholder={TITLE_EXAMPLE[draft.kind]} value={draft.title} max={200} disabled={payroll} error={showErrors ? errors.title : undefined} onChange={(title) => set({ title })} />
          {payroll ? (
            <TextField id={`${uid}-party`} label="Người nhận lương" value={draft.party} max={200} disabled onChange={() => undefined} />
          ) : (
            <PartyPicker draft={draft} set={set} request={request} error={showErrors ? errors.party : undefined} uid={uid} />
          )}
        </div>
      )}

      {step === "money" && <MoneyStep draft={draft} set={set} errors={showErrors ? errors : {}} uid={uid} payroll={payroll} editing={editing} request={request} showErrors={showErrors} busy={busy || locked} />}

      {step === "notes" && (
        <div className="grid gap-4">
          {!editing && (
            <div>
              <label htmlFor={`${uid}-files`} className="acct-label">Chứng từ (ảnh hoặc PDF, tối đa {MAX_FILES} tệp, mỗi tệp 2 MB)</label>
              <FilePicker id={`${uid}-files`} files={files} setFiles={setFiles} disabled={busy || locked} />
              <p className="acct-hint">Tệp được gửi lên sau khi hồ sơ đã lưu trên máy chủ.</p>
            </div>
          )}
          {editing && <p className="acct-info">Thêm hoặc tải chứng từ ở tab Chứng từ của hồ sơ.</p>}
          <div>
            <label htmlFor={`${uid}-missing`} className="acct-label">
              Chưa có chứng từ? Ghi lý do{needsDocumentToPost(draft.kind) ? " (cần khi không đính kèm tệp)" : " (không bắt buộc)"}
            </label>
            <textarea id={`${uid}-missing`} maxLength={500} placeholder="Ví dụ: Người bán hẹn gửi hóa đơn ngày mai" value={draft.missingDocumentReason} aria-invalid={showErrors && docProblem ? true : undefined} onChange={(e) => set({ missingDocumentReason: e.target.value })} className="acct-textarea" />
            {showErrors && docProblem && <p className="acct-error">{docProblem}</p>}
          </div>
          <div>
            <label htmlFor={`${uid}-note`} className="acct-label">Ghi chú thêm (không bắt buộc)</label>
            <textarea id={`${uid}-note`} maxLength={2000} placeholder="Điều kiện thanh toán, người giao, số hóa đơn…" value={draft.note} onChange={(e) => set({ note: e.target.value })} className="acct-textarea" />
          </div>
        </div>
      )}

      {step === "pay" && <PayStep draft={draft} pay={pay} set={set} bank={bank} errors={showErrors ? errors : {}} uid={uid} />}

      {step === "review" && (
        <Review draft={draft} pay={pay} files={files} request={request} editing={editing} canRecord={canRecord} ask={ask} onFix={go} progress={progress} />
      )}

      <footer className="mt-6 flex flex-wrap justify-between gap-3" style={{ borderTop: "1px solid var(--calm-line)", paddingTop: 16 }}>
        <button type="button" disabled={busy || locked} className={buttonStyle} onClick={() => (idx === 0 ? onCancel() : go(steps[idx - 1].id))}>
          {idx === 0 ? "Hủy, đóng lại" : "← Quay lại (giữ nguyên dữ liệu)"}
        </button>
        <div className="flex flex-wrap gap-2">
          {step === "review" && canRecord && !locked && (
            <button type="button" disabled={busy} className={buttonStyle} onClick={saveOnly}>
              Chỉ lưu nháp
            </button>
          )}
          <button disabled={busy} className={primaryStyle} type="submit">
            {busy ? "Đang xử lý…" : step === "review" ? verbTitle : `Tiếp: ${steps[idx + 1]?.title ?? ""} →`}
          </button>
        </div>
      </footer>
      {showErrors && Object.keys(errors).length + (step === "notes" && docProblem ? 1 : 0) > 0 && (
        <p role="alert" className="acct-alert mt-3">
          Còn {Object.keys(errors).length + (step === "notes" && docProblem ? 1 : 0)} mục cần hoàn thiện ở bước này (xem chữ đỏ bên trên).
        </p>
      )}
    </form>
  );
}

export function clearDraftAfterSave(userId: string, id: string) {
  clearLocalDraft(userId, id);
}

function TextField({ id, label, value, max, disabled, error, placeholder, onChange }: { id: string; label: string; value: string; max: number; disabled?: boolean; error?: string; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="acct-label">{label}</label>
      <input id={id} value={value} maxLength={max} disabled={disabled} placeholder={placeholder} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} onChange={(e) => onChange(e.target.value)} className={inputStyle} />
      {error && <p id={`${id}-err`} className="acct-error">{error}</p>}
    </div>
  );
}

function CategoryInput({ id, value, request, onChange }: { id: string; value: string; request: Req; onChange: (v: string) => void }) {
  const [cats, setCats] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    request("/categories")
      .then((r) => r.json())
      .then((d) => live && setCats((d.data || []).map((c: { name: string }) => c.name)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [request]);
  return (
    <>
      <input id={id} list={`${id}-list`} value={value} maxLength={100} placeholder="Hoặc gõ nhóm khác, ví dụ: Xăng dầu" onChange={(e) => onChange(e.target.value)} className={inputStyle} />
      <datalist id={`${id}-list`}>{cats.map((c) => <option key={c} value={c} />)}</datalist>
      <p className="acct-hint">Gợi ý lấy từ các nhóm công ty đã dùng. Để trống sẽ ghi “Khác”.</p>
    </>
  );
}

export function FilePicker({ id, files, setFiles, disabled }: { id: string; files: File[]; setFiles: (f: File[]) => void; disabled: boolean }) {
  const [problem, setProblem] = useState("");
  const [preparing, setPreparing] = useState(false);
  // Phone photos (HEIC, several MB) are redrawn as a JPEG under 2 MB before they are kept; PDFs and small images as they are.
  const add = async (chosen: File[]) => {
    setPreparing(true);
    const ready: File[] = [], bad: string[] = [];
    for (const f of chosen) {
      const out = await prepareForUpload(f);
      if (typeof out === "string") bad.push(out);
      else if (fileProblem(out)) bad.push(fileProblem(out)!);
      else ready.push(out);
    }
    const room = MAX_FILES - files.length;
    setProblem([...bad, ready.length > room ? `Chỉ thêm được ${room} tệp nữa.` : ""].filter(Boolean).join(" "));
    setFiles([...files, ...ready.slice(0, room)]);
    setPreparing(false);
  };
  const full = disabled || preparing || files.length >= MAX_FILES;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {/* On a phone "Chụp chứng từ" opens the camera straight away; "Chọn ảnh hoặc PDF" opens the library or files. */}
        <label htmlFor={`${id}-cam`} className="acct-btn acct-btn--sm acct-phone-only" aria-disabled={full || undefined}>Chụp chứng từ</label>
        <input id={`${id}-cam`} type="file" accept="image/*" capture="environment" className="sr-only" disabled={full}
          onChange={(event) => { const chosen = Array.from(event.target.files ?? []); event.target.value = ""; void add(chosen); }} />
        <input
          id={id}
          type="file"
          multiple
          accept={ACCEPT}
          disabled={full}
          onChange={(event) => {
            const chosen = Array.from(event.target.files ?? []);
            event.target.value = "";
            void add(chosen);
          }}
          className={inputStyle}
          style={{ paddingTop: 8, flex: 1, minWidth: 0 }}
        />
      </div>
      {preparing && <p role="status" className="acct-hint">Đang thu nhỏ ảnh…</p>}
      {problem && <p role="alert" className="acct-error">{problem}</p>}
      {files.length > 0 && (
        <ul className="acct-list mt-2" aria-label="Tệp đã chọn" style={{ fontSize: 13 }}>
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2">
              <span className="break-all" style={{ flex: 1 }}>{f.name} · {(f.size / 1024).toFixed(0)} KB</span>
              <button type="button" className="acct-link" style={{ fontSize: 13 }} disabled={disabled} onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Bỏ tệp ${f.name}`}>Bỏ</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PartyPicker({ draft, set, request, error, uid, onQuery }: { draft: Draft; set: (p: Partial<Draft>) => void; request: Req; error?: string; uid: string; onQuery?: (q: string) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Party[]>([]);
  const [suggestions, setSuggestions] = useState<{ name: string; uses: number }[]>([]);
  const [message, setMessage] = useState("");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [near, setNear] = useState<{ name: string; pending: string; list: Party[] } | null>(null);
  const canSkip = KINDS_WITHOUT_PARTY.includes(draft.kind);
  const selected = draft.partyId || draft.party.trim() || draft.noParty;

  useEffect(() => {
    if (selected) return;
    let live = true;
    const timer = setTimeout(() => {
      request(`/parties?q=${encodeURIComponent(q.trim())}&limit=8`)
        .then((r) => r.json())
        .then((d) => {
          if (!live) return;
          setResults(d.data || []);
          setSuggestions(d.suggestions || []);
          setLoadedFor(q.trim());
        })
        .catch(() => live && setMessage("Chưa tải được danh mục. Bạn vẫn có thể gõ tên rồi thêm mới."));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, selected, request]);

  async function create(name: string, confirmDistinct = false) {
    setCreating(true);
    setMessage("");
    setNear(null);
    try {
      const res = await request("/parties", { method: "POST", body: JSON.stringify({ name, ...(confirmDistinct ? { confirmDistinct: true } : {}) }) });
      const { data } = await res.json();
      set({ partyId: data.id, party: data.name, noParty: false });
      setQ("");
      onQuery?.("");
    } catch (e: any) {
      // A duplicate answers with the existing partner: reuse it instead of making a second one.
      // Names that differ only by accents may be different partners: ask, never decide for the user.
      if (e?.code === "PARTY_SIMILAR" && Array.isArray(e.similar)) setNear({ name, pending: name, list: e.similar });
      else if (e?.code === "PARTY_EXISTS" && e.existing?.isActive !== false && e.existing?.id)
        set({ partyId: e.existing.id, party: e.existing.name, noParty: false });
      else setMessage(e?.message || "Chưa thêm được vào danh mục.");
    } finally {
      setCreating(false);
    }
  }

  if (selected) {
    return (
      <div>
        <p className="acct-label">{partyWord(draft.kind)}</p>
        <div className="acct-card acct-card--tight mt-1 flex flex-wrap items-center gap-3" style={{ background: "var(--calm-canvas)" }}>
          <span className="acct-strong">{draft.noParty ? NO_PARTY_LABEL : draft.party}</span>
          {!draft.noParty && !draft.partyId && <span className="acct-caption acct-warn-text">Tên nhập tay, chưa có trong danh mục</span>}
          {!draft.noParty && !draft.partyId && (
            <button type="button" className="acct-link" style={{ fontSize: 13 }} disabled={creating} onClick={() => void create(draft.party.trim())}>
              Thêm vào danh mục
            </button>
          )}
          <button type="button" className="acct-link ml-auto" style={{ fontSize: 13 }} onClick={() => set({ partyId: "", party: "", noParty: false })}>
            Đổi
          </button>
        </div>
        {message && <p role="status" className="acct-hint acct-warn-text">{message}</p>}
      </div>
    );
  }
  const typed = q.trim();
  return (
    <div>
      <label htmlFor={`${uid}-party-q`} className="acct-label">{partyWord(draft.kind)}: gõ tên hoặc mã số thuế để tìm</label>
      <input id={`${uid}-party-q`} value={q} maxLength={100} autoComplete="off" placeholder="Ví dụ: Hòa Phát" aria-invalid={error ? true : undefined} aria-describedby={`${uid}-party-hint`} onChange={(e) => { setQ(e.target.value); onQuery?.(e.target.value); }} className={inputStyle} />
      <p id={`${uid}-party-hint`} className="acct-hint">Tìm không phân biệt hoa/thường và dấu tiếng Việt. Chọn một dòng bên dưới, hoặc thêm mới.</p>
      <ul className="mt-2 grid gap-1" aria-label="Kết quả tìm" style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
        {results.map((p) => (
          <li key={p.id}>
            <button type="button" className={`${buttonStyle} w-full justify-start`} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => set({ partyId: p.id, party: p.name, noParty: false })}>
              <span className="font-semibold">{p.name}</span>
              {p.taxCode && <span className="acct-caption ml-2">MST {p.taxCode}</span>}
              {!!p.uses && <span className="acct-caption ml-2">đã dùng {p.uses} lần</span>}
            </button>
          </li>
        ))}
        {suggestions.map((s) => (
          <li key={s.name}>
            <button type="button" disabled={creating} className={`${buttonStyle} w-full justify-start`} style={{ whiteSpace: "normal", textAlign: "left", borderStyle: "dashed" }} onClick={() => void create(s.name)}>
              Thêm “{s.name}” vào danh mục <span className="acct-caption">(đã gõ tay trên {s.uses} hồ sơ cũ)</span>
            </button>
          </li>
        ))}
        {typed && loadedFor !== typed && <li className="acct-caption">Đang tìm trong danh mục…</li>}
        {typed && loadedFor === typed && (
          <li>
            <button type="button" disabled={creating} className={`${buttonStyle} w-full justify-start acct-navy`} style={{ whiteSpace: "normal", textAlign: "left", borderColor: "var(--calm-navy)" }} onClick={() => void create(typed)}>
              + Thêm mới “{typed}” vào danh mục
            </button>
          </li>
        )}
      </ul>
      {!results.length && !suggestions.length && !typed && <p className="acct-hint">Danh mục chưa có ai. Gõ tên để thêm người đầu tiên.</p>}
      {canSkip && (
        <label className="acct-check mt-3">
          <input type="checkbox" checked={draft.noParty} onChange={(e) => set({ noParty: e.target.checked, partyId: "", party: "" })} />
          <span>Khoản này không có người nhận/trả cụ thể (ví dụ phí ngân hàng)</span>
        </label>
      )}
      {near && (
        <div role="alert" className="acct-warn mt-3">
          <p style={{ margin: 0 }}>Đã có tên gần giống “{near.pending}”. Đây có phải cùng một người/đơn vị?</p>
          <ul className="mt-2 grid gap-1" style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {near.list.map((n) => (
              <li key={n.id}>
                <button type="button" className={`${buttonStyle} w-full justify-start`} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => { set({ partyId: n.id, party: n.name, noParty: false }); setNear(null); }}>
                  Cùng một: dùng “{n.name}” {n.taxCode ? `(MST ${n.taxCode})` : ""}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={creating} className={`${buttonStyle} mt-2`} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => void create(near.pending, true)}>
            Đây là người/đơn vị khác: thêm mới “{near.pending}”
          </button>
        </div>
      )}
      {message && <p role="alert" className="acct-hint acct-warn-text">{message}</p>}
      {error && <p className="acct-error">{error}</p>}
    </div>
  );
}

function MoneyStep({ draft, set, errors, uid, payroll, editing, request, showErrors, busy }: { draft: Draft; set: (p: Partial<Draft>) => void; errors: Record<string, string>; uid: string; payroll: boolean; editing: boolean; request: Req; showErrors: boolean; busy: boolean }) {
  const due = ["RECEIVABLE", "PAYABLE"].includes(draft.kind);
  const scrap = useScrap() === true; // B242: goods by weight only while the scrap trade is on
  const goods = GOODS_KINDS.includes(draft.kind) && scrap ? draft.goods ?? [] : null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {goods && (
        <div className="sm:col-span-2">
          <GoodsEditor kind={draft.kind} rows={goods} disabled={busy} uid={uid} showErrors={showErrors} request={request}
            onChange={(rows) => set({ goods: rows, amount: rows.length ? goodsTotal(rows) ?? "" : draft.amount })} />
          {errors.goods && <p className="acct-error">{errors.goods}</p>}
        </div>
      )}
      <div>
        <label htmlFor={`${uid}-amount`} className="acct-label">Số tiền (đồng){goods?.length ? " — tự tính từ hàng hóa" : ""}</label>
        <input
          id={`${uid}-amount`}
          inputMode="numeric"
          autoComplete="off"
          disabled={payroll}
          readOnly={!!goods?.length}
          placeholder="Ví dụ: 1.500.000"
          aria-invalid={errors.amount ? true : undefined}
          aria-describedby={`${uid}-amount-hint`}
          value={groupDigits(draft.amount)}
          maxLength={16}
          onChange={(e) => set({ amount: digitsOnly(e.target.value).slice(0, 12) })}
          className={inputStyle}
        />
        <p id={`${uid}-amount-hint`} className={errors.amount ? "acct-error" : "acct-hint acct-navy"}>
          {errors.amount || (validAmount(draft.amount) ? money(draft.amount) : "Chỉ cần gõ số, dấu chấm tự thêm.")}
        </p>
      </div>
      <div>
        <label htmlFor={`${uid}-date`} className="acct-label">Ngày phát sinh</label>
        <input id={`${uid}-date`} type="date" value={draft.date} aria-invalid={errors.date ? true : undefined} onChange={(e) => set({ date: e.target.value })} className={inputStyle} />
        {errors.date ? <p className="acct-error">{errors.date}</p> : <p className="acct-hint">Ngày trên hóa đơn hoặc ngày thỏa thuận. Mặc định hôm nay.</p>}
      </div>
      {due && (
        <div>
          <label htmlFor={`${uid}-due`} className="acct-label">Hạn thanh toán</label>
          <input id={`${uid}-due`} type="date" value={draft.dueDate} aria-invalid={errors.dueDate ? true : undefined} onChange={(e) => set({ dueDate: e.target.value })} className={inputStyle} />
          {errors.dueDate ? <p className="acct-error">{errors.dueDate}</p> : <p className="acct-hint">Quá hạn sẽ hiện ở trang Hôm nay.</p>}
        </div>
      )}
      <div>
        <label htmlFor={`${uid}-wp`} className="acct-label">Kho / công trình (không bắt buộc)</label>
        <input id={`${uid}-wp`} value={draft.workplace} maxLength={200} placeholder="Ví dụ: Bãi phế liệu Tân Phú" onChange={(e) => set({ workplace: e.target.value })} className={inputStyle} />
      </div>
      {editing && <p className="acct-info sm:col-span-2">Sửa hồ sơ sẽ đưa hồ sơ về bản nháp. Sau khi lưu, bấm Ghi nhận ở hồ sơ.</p>}
    </div>
  );
}

function PayStep({ draft, pay, set, bank, errors, uid }: { draft: Draft; pay: PayFields; set: (p: Partial<Draft>) => void; bank: ReturnType<typeof accountChoice>; errors: Record<string, string>; uid: string }) {
  const v = payVerb(draft.kind);
  const incoming = ["INCOME", "RECEIVABLE", "TRANSFER_IN"].includes(draft.kind);
  return (
    <div className="grid gap-4">
      <fieldset className="acct-fieldset" aria-invalid={errors.paidNow ? true : undefined}>
        <legend>{payQuestion(draft.kind)}</legend>
        <div className="grid gap-2">
          <label htmlFor={`${uid}-paid-yes`} className="acct-check">
            <input id={`${uid}-paid-yes`} type="radio" name={`${uid}-paid`} checked={pay.paidNow === "yes"} onChange={() => set({ paidNow: "yes" })} />
            <span><strong>Đã {v}</strong>{validAmount(draft.amount) ? ` đủ ${money(draft.amount)}` : ""}: ghi luôn lần {v} tiền này.</span>
          </label>
          <label htmlFor={`${uid}-paid-no`} className="acct-check">
            <input id={`${uid}-paid-no`} type="radio" name={`${uid}-paid`} checked={pay.paidNow === "no"} onChange={() => set({ paidNow: "no" })} />
            <span><strong>Chưa{["RECEIVABLE", "PAYABLE"].includes(draft.kind) ? ", ghi công nợ" : ""}</strong>: chỉ ghi nhận khoản này; khi tiền đã {v}, mở hồ sơ và ghi sau. {v === "trả" || v === "thu" ? "Trả hoặc thu nhiều lần cũng được." : ""}</span>
          </label>
        </div>
        {errors.paidNow && <p className="acct-error">{errors.paidNow}</p>}
      </fieldset>
      {pay.paidNow === "yes" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="acct-fieldset sm:col-span-2">
            <legend>{incoming ? "Tiền về bằng" : "Tiền đi bằng"}</legend>
            <div className="flex flex-wrap gap-4">
              <label htmlFor={`${uid}-m-cash`} className="acct-check">
                <input id={`${uid}-m-cash`} type="radio" name={`${uid}-method`} checked={pay.payMethod === "CASH"} onChange={() => set({ payMethod: "CASH" })} />
                <span>Tiền mặt</span>
              </label>
              <label htmlFor={`${uid}-m-bank`} className="acct-check">
                <input id={`${uid}-m-bank`} type="radio" name={`${uid}-method`} checked={pay.payMethod === "BANK"} onChange={() => set({ payMethod: "BANK" })} />
                <span>Chuyển khoản</span>
              </label>
            </div>
            {pay.payMethod === "BANK" && bank.state === "none" && (
              <p role="alert" className="acct-warn mt-2" style={{ marginBottom: 0 }}>
                {NO_BANK_ACCOUNT} Chủ khai báo tài khoản ở Thiết lập › Tài khoản. Trong lúc chờ: chọn Tiền mặt, hoặc chọn “Chưa” ở trên rồi ghi sau.
              </p>
            )}
            {pay.payMethod === "BANK" && bank.state === "one" && <p className="acct-hint">{incoming ? "Vào" : "Từ"} tài khoản: <strong>{accountLabel(bank.account)}</strong> (tài khoản duy nhất của công ty, đã chọn sẵn).</p>}
            {pay.payMethod === "BANK" && bank.state === "loading" && <p className="acct-hint">Đang tải danh sách tài khoản…</p>}
            {errors.payMethod && <p className="acct-error">{errors.payMethod}</p>}
          </fieldset>
          {pay.payMethod === "BANK" && bank.state === "many" && (
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-acct`} className="acct-label">{incoming ? "Tiền về tài khoản" : "Tiền đi từ tài khoản"}</label>
              <select id={`${uid}-acct`} value={pay.payAccountId} aria-invalid={errors.payAccountId ? true : undefined} onChange={(e) => set({ payAccountId: e.target.value })} className={inputStyle}>
                <option value="">Chọn tài khoản…</option>
                {bank.options.map((o) => <option key={o.id} value={o.id}>{accountLabel(o)}</option>)}
              </select>
              {errors.payAccountId && <p className="acct-error">{errors.payAccountId}</p>}
            </div>
          )}
          <div>
            <label htmlFor={`${uid}-ref`} className="acct-label">Số phiếu hoặc mã giao dịch</label>
            <input id={`${uid}-ref`} value={pay.payReference} maxLength={100} placeholder={pay.payMethod === "BANK" ? "Ví dụ: mã giao dịch trên tin nhắn ngân hàng" : "Ví dụ: PC-0012"} aria-invalid={errors.payReference ? true : undefined} onChange={(e) => set({ payReference: e.target.value })} className={inputStyle} />
            {errors.payReference ? <p className="acct-error">{errors.payReference}</p> : <p className="acct-hint">Dùng để không ghi trùng một lần {v} tiền.</p>}
          </div>
          <div>
            <label htmlFor={`${uid}-paydate`} className="acct-label">Ngày tiền thực sự {v === "đưa" ? "đưa" : v}</label>
            <input id={`${uid}-paydate`} type="date" value={pay.payDate} aria-invalid={errors.payDate ? true : undefined} onChange={(e) => set({ payDate: e.target.value })} className={inputStyle} />
            {errors.payDate && <p className="acct-error">{errors.payDate}</p>}
          </div>
          {cashPaymentWarning(draft.kind, pay.payMethod, draft.amount) && <p role="note" className="acct-warn sm:col-span-2" style={{ margin: 0 }}>{cashPaymentWarning(draft.kind, pay.payMethod, draft.amount)}</p>}
          <p className="acct-caption sm:col-span-2" style={{ margin: 0 }}>Chỉ {v} một phần? Chọn “Chưa” ở trên, sau khi ghi nhận mở hồ sơ và ghi từng lần với đúng số tiền.</p>
        </div>
      )}
    </div>
  );
}

function Review({ draft, pay, files, request, editing, canRecord, ask, onFix, progress }: { draft: Draft; pay: PayFields; files: File[]; request: Req; editing: boolean; canRecord: boolean; ask: boolean; onFix: (s: StepId) => void; progress: RecordProgress | null }) {
  const [dups, setDups] = useState<Duplicate[]>([]);
  useEffect(() => {
    if (!validAmount(draft.amount) || !draft.date || draft.kind === "PAYROLL") return;
    let live = true;
    const qs = new URLSearchParams({ amount: draft.amount, date: draft.date });
    if (draft.partyId) qs.set("partyId", draft.partyId);
    else if (draft.party) qs.set("party", draft.party);
    if (editing) qs.set("excludeId", draft.id);
    request(`/entries/duplicate-check?${qs}`)
      .then((r) => r.json())
      .then((d) => live && setDups(d.data || []))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [draft.amount, draft.date, draft.partyId, draft.party, draft.id, draft.kind, editing, request]);
  const row = (label: string, value: string, step: StepId) => (
    <div className="flex items-start justify-between gap-3 py-2" style={{ borderBottom: "1px solid var(--calm-line)" }}>
      <div className="min-w-0">
        <p className="acct-caption" style={{ margin: 0 }}>{label}</p>
        <p className="acct-strong break-words" style={{ margin: 0 }}>{value || "—"}</p>
      </div>
      {!progress && <button type="button" className="acct-link" style={{ fontSize: 13 }} onClick={() => onFix(step)} aria-label={`Sửa ${label}`}>Sửa</button>}
    </div>
  );
  const v = payVerb(draft.kind);
  const steps = recordSteps(draft.kind, files.length, pay, ask);
  const button = ask ? "Gửi Xin chi" : "Ghi nhận";
  return (
    <section className="acct-card">
      {dups.length > 0 && (
        <div role="alert" className="acct-warn mb-4">
          <p className="font-semibold" style={{ margin: 0 }}>Có thể đã nhập rồi. Kiểm tra trước khi ghi:</p>
          <ul className="mt-1 list-disc pl-5">
            {dups.map((d) => (
              <li key={d.id}>{d.title}: {money(d.amount)}, {dateLabel(d.date)}, do {d.creatorName} lập</li>
            ))}
          </ul>
          <p className="mt-1" style={{ fontSize: 13 }}>Đây chỉ là cảnh báo. Nếu là khoản khác, bạn vẫn ghi được.</p>
        </div>
      )}
      {row("Loại khoản", kinds[draft.kind], "who")}
      {row("Mục đích / nội dung", draft.title, "who")}
      {row(partyWord(draft.kind), draft.noParty ? NO_PARTY_LABEL : draft.party, "who")}
      {row("Số tiền", validAmount(draft.amount) ? money(draft.amount) : "Chưa hợp lệ", "money")}
      {GOODS_KINDS.includes(draft.kind) && !!draft.goods?.length && row("Hàng hóa", draft.goods.map((g) => `${g.name} ${g.quantity} ${g.unit} × ${money(g.unitPrice || "0")}`).join("; "), "money")}
      {row("Ngày phát sinh", dateLabel(draft.date) + (draft.dueDate ? ` · hạn ${dateLabel(draft.dueDate)}` : ""), "money")}
      {row("Nhóm / kho", [draft.category || "Khác", draft.workplace].filter(Boolean).join(" · "), "who")}
      {row("Chứng từ", files.length ? files.map((f) => f.name).join(", ") : draft.missingDocumentReason ? `Chưa có: ${draft.missingDocumentReason}` : "Chưa có", "notes")}
      {canRecord && row("Tiền", pay.paidNow === "yes" ? `Đã ${v} · ${pay.payMethod === "BANK" ? "chuyển khoản" : "tiền mặt"} · ${pay.payReference} · ${dateLabel(pay.payDate)}` : pay.paidNow === "no" ? `Chưa ${v}` : "Chưa chọn", "pay")}
      {canRecord ? (
        <div className="mt-4">
          <p className="acct-strong" style={{ margin: 0 }}>Sau khi bấm “{button}”, hệ thống sẽ:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5" style={{ fontSize: 14 }}>
            {whatHappens(draft.kind, draft.amount, files.length, pay, ask).map((t) => <li key={t}>{t}</li>)}
          </ol>
        </div>
      ) : (
        <p className="acct-muted mt-4" style={{ marginBottom: 0 }}>
          {draft.kind === "PAYROLL"
            ? <>Sau khi lưu: hồ sơ ở trạng thái <strong className="acct-strong">Bản nháp</strong>. Mở hồ sơ, kiểm tra rồi gửi chủ duyệt. Lương luôn cần người duyệt riêng trước khi ghi tiền.</>
            : <>Lưu xong là bản nháp. Mở hồ sơ và bấm <strong className="acct-strong">Ghi nhận</strong> khi thông tin đã đúng.</>}
        </p>
      )}
      {progress && (
        <div className="mt-4" role="status" aria-live="polite">
          <p className="acct-strong" style={{ margin: 0 }}>Tiến trình</p>
          <ul className="acct-checks">
            {steps.map((s) => {
              const ok = progress.done.includes(s.id);
              const bad = progress.failed === s.id;
              const now = progress.running === s.id;
              return (
                <li key={s.id} className="acct-check-row">
                  <span className={`acct-mark acct-mark--${ok ? "ok" : bad ? "bad" : "wait"}`} aria-hidden="true">{ok ? "✓" : bad ? "✗" : now ? "…" : "○"}</span>
                  <span style={{ flex: 1 }}>{s.label}{ok ? ": máy chủ đã xác nhận" : bad ? ": chưa xong" : now ? ": đang gửi…" : ""}</span>
                </li>
              );
            })}
          </ul>
          {progress.failed && (
            <p role="alert" className="acct-alert mt-2">
              {progress.error} Các bước có dấu ✓ đã lưu trên máy chủ, không làm lại. Bấm “{canRecord ? button : "Lưu"}” để thử lại phần còn lại, hoặc đóng và mở hồ sơ để làm tiếp.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
