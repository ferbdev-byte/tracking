"use client";
import { useEffect, useId, useRef, useState } from "react";
import { kinds, money, dateLabel, inputStyle, buttonStyle, primaryStyle, PURPOSE_GROUPS } from "./types";
import {
  Draft,
  STEPS,
  StepId,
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

type Req = (path: string, options?: RequestInit) => Promise<Response>;
type Party = { id: string; name: string; taxCode?: string | null; uses?: number };
type Duplicate = { id: string; title: string; party: string; amount: string; date: string; status: string; creatorName: string };

const STEP_HELP: Record<StepId, string> = {
  who: "Bước này trả lời: khoản này là gì và liên quan đến ai. Chọn đối tượng từ danh mục để lần sau không phải gõ lại.",
  money: "Nhập số tiền theo hóa đơn hoặc thỏa thuận. Hệ thống chỉ ghi hồ sơ, chưa ghi nhận tiền thu/chi thật.",
  notes: "Ghi chú giúp người duyệt hiểu nhanh. Nếu chưa có chứng từ, nói rõ lý do; bạn vẫn đính kèm sau khi lưu nháp.",
  review: "Xem lại toàn bộ trước khi lưu. Lưu xong là bản nháp: chưa duyệt, chưa ghi nhận tiền.",
};
const KIND_HELP: Record<string, string> = {
  INCOME: "Tiền công ty đã nhận hoặc sắp nhận, không phát sinh công nợ.",
  EXPENSE: "Chi phí đã hoặc sắp chi, không phát sinh công nợ.",
  ADVANCE: "Tiền ứng trước cho một người; sau này cần quyết toán hoặc hoàn lại.",
  RECEIVABLE: "Khách hàng còn nợ công ty, có ngày đến hạn.",
  PAYABLE: "Công ty còn nợ nhà cung cấp, có ngày đến hạn.",
  PAYROLL: "Thanh toán lương từ bảng lương đã chốt; không sửa số tiền ở đây.",
  TRANSFER_OUT: "Chuyển tiền sang một tài khoản khác của chính công ty (ví dụ cấp cho kế toán). Không tính là chi phí; vẫn trừ số dư sổ quỹ.",
  TRANSFER_IN: "Nhận tiền về từ một tài khoản khác của chính công ty. Không tính là doanh thu; vẫn cộng số dư sổ quỹ.",
};

export default function EntryWizard({
  draft,
  setDraft,
  editing,
  userId,
  busy,
  request,
  onSave,
  onCancel,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  editing: boolean;
  userId: string;
  busy: boolean;
  request: Req;
  onSave: () => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<StepId>("who");
  const [showErrors, setShowErrors] = useState(false);
  const idx = STEPS.findIndex((s) => s.id === step);
  const errors = validateStep(step, draft);
  const heading = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const payroll = draft.kind === "PAYROLL";
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  // Autosave locally (new records only) so closing the dialog by mistake loses nothing.
  useEffect(() => {
    if (editing) return;
    const timer = setTimeout(() => saveLocalDraft(userId, draft), 400);
    return () => clearTimeout(timer);
  }, [draft, editing, userId]);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const go = (target: StepId) => {
    setShowErrors(false);
    setStep(target);
  };
  const next = () => {
    if (Object.keys(errors).length) return setShowErrors(true);
    go(STEPS[Math.min(idx + 1, STEPS.length - 1)].id);
  };
  const submit = () => {
    const bad = firstIncompleteStep(draft);
    if (bad) {
      go(bad);
      setShowErrors(true);
      return;
    }
    onSave();
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (step === "review") submit();
        else next();
      }}
    >
      <ol className="acct-steps" aria-label="Các bước lập hồ sơ">
        {STEPS.map((s, i) => (
          <li key={s.id} aria-current={s.id === step ? "step" : undefined} className={s.id === step ? "acct-navy" : i < idx ? "acct-muted" : "acct-subtle"}>
            {i < idx ? (
              <button type="button" aria-label={`Về bước ${i + 1}: ${s.title}`} onClick={() => go(s.id)}>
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
        Bước {idx + 1}/{STEPS.length}: {STEPS[idx].title}
      </h3>
      <p className="acct-lead" style={{ marginBottom: 16 }}>{STEP_HELP[step]}</p>

      {step === "who" && (
        <div className="grid gap-4">
          <div>
            <label htmlFor={`${uid}-kind`} className="acct-label">Đây là nghiệp vụ gì?</label>
            <select
              id={`${uid}-kind`}
              value={draft.kind}
              disabled={editing || payroll}
              onChange={(e) => {
                const kind = e.target.value;
                set({ kind, noParty: KINDS_WITHOUT_PARTY.includes(kind) ? draft.noParty : false });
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
          <TextField id={`${uid}-title`} label="Nội dung (ghi ngắn gọn)" value={draft.title} max={200} disabled={payroll} error={showErrors ? errors.title : undefined} onChange={(title) => set({ title })} />
          {payroll ? (
            <TextField id={`${uid}-party`} label="Người nhận lương" value={draft.party} max={200} disabled onChange={() => undefined} />
          ) : (
            <PartyPicker draft={draft} set={set} request={request} error={showErrors ? errors.party : undefined} uid={uid} />
          )}
        </div>
      )}

      {step === "money" && (
        <MoneyStep draft={draft} set={set} request={request} errors={showErrors ? errors : {}} uid={uid} payroll={payroll} editing={editing} />
      )}

      {step === "notes" && (
        <div className="grid gap-4">
          <div>
            <label htmlFor={`${uid}-note`} className="acct-label">Lý do / điều kiện thanh toán (tùy chọn)</label>
            <textarea id={`${uid}-note`} maxLength={2000} value={draft.note} onChange={(e) => set({ note: e.target.value })} className="acct-textarea" />
          </div>
          <div>
            <label htmlFor={`${uid}-missing`} className="acct-label">Nếu chưa có chứng từ, ghi lý do (tùy chọn)</label>
            <textarea id={`${uid}-missing`} maxLength={500} value={draft.missingDocumentReason} onChange={(e) => set({ missingDocumentReason: e.target.value })} className="acct-textarea" />
            <p className="acct-hint">Có chứng từ thì đính kèm ở màn hình hồ sơ ngay sau khi lưu nháp (tối đa 2 MB).</p>
          </div>
        </div>
      )}

      {step === "review" && <Review draft={draft} request={request} editing={editing} onFix={go} />}

      <footer className="mt-6 flex flex-wrap justify-between gap-3" style={{ borderTop: "1px solid var(--calm-line)", paddingTop: 16 }}>
        <button
          type="button"
          disabled={busy}
          className={buttonStyle}
          onClick={() => (idx === 0 ? onCancel() : go(STEPS[idx - 1].id))}
        >
          {idx === 0 ? "Hủy, đóng lại" : "← Quay lại (giữ nguyên dữ liệu)"}
        </button>
        <button disabled={busy} className={primaryStyle} type="submit">
          {busy ? "Đang lưu…" : step === "review" ? "Lưu bản nháp" : `Tiếp: ${STEPS[idx + 1].title} →`}
        </button>
      </footer>
      {showErrors && Object.keys(errors).length > 0 && (
        <p role="alert" className="acct-alert mt-3">
          Còn {Object.keys(errors).length} mục cần hoàn thiện ở bước này (xem chữ đỏ bên trên).
        </p>
      )}
    </form>
  );
}

export function clearDraftAfterSave(userId: string, id: string) {
  clearLocalDraft(userId, id);
}

function TextField({ id, label, value, max, disabled, error, onChange }: { id: string; label: string; value: string; max: number; disabled?: boolean; error?: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="acct-label">{label}</label>
      <input id={id} value={value} maxLength={max} disabled={disabled} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} onChange={(e) => onChange(e.target.value)} className={inputStyle} />
      {error && <p id={`${id}-err`} className="acct-error">{error}</p>}
    </div>
  );
}

function PartyPicker({ draft, set, request, error, uid }: { draft: Draft; set: (p: Partial<Draft>) => void; request: Req; error?: string; uid: string }) {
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
        .catch(() => live && setMessage("Chưa tải được danh mục đối tượng. Bạn vẫn có thể gõ tên rồi thêm mới."));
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
    } catch (e: any) {
      // A duplicate answers with the existing partner: reuse it instead of making a second one.
      // Names that differ only by accents may be different partners: ask, never decide for the user.
      if (e?.code === "PARTY_SIMILAR" && Array.isArray(e.similar)) setNear({ name, pending: name, list: e.similar });
      else if (e?.code === "PARTY_EXISTS" && e.existing?.isActive !== false && e.existing?.id)
        set({ partyId: e.existing.id, party: e.existing.name, noParty: false });
      else setMessage(e?.message || "Chưa thêm được đối tượng.");
    } finally {
      setCreating(false);
    }
  }

  if (selected) {
    return (
      <div>
        <p className="acct-label">Người / đơn vị liên quan</p>
        <div className="acct-card acct-card--tight mt-1 flex flex-wrap items-center gap-3" style={{ background: "var(--calm-canvas)" }}>
          <span className="acct-strong">{draft.noParty ? NO_PARTY_LABEL : draft.party}</span>
          {!draft.noParty && !draft.partyId && <span className="acct-caption acct-warn-text">Tên nhập tay, chưa có trong danh mục</span>}
          {!draft.noParty && !draft.partyId && (
            <button type="button" className="acct-link" style={{ fontSize: 12 }} disabled={creating} onClick={() => void create(draft.party.trim())}>
              Thêm vào danh mục
            </button>
          )}
          <button type="button" className="acct-link ml-auto" style={{ fontSize: 12 }} onClick={() => set({ partyId: "", party: "", noParty: false })}>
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
      <label htmlFor={`${uid}-party-q`} className="acct-label">Người / đơn vị liên quan: gõ tên hoặc mã số thuế để tìm</label>
      <input id={`${uid}-party-q`} value={q} maxLength={100} autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby={`${uid}-party-hint`} onChange={(e) => setQ(e.target.value)} className={inputStyle} />
      <p id={`${uid}-party-hint`} className="acct-hint">Tìm không phân biệt hoa/thường và dấu tiếng Việt. Chọn một dòng bên dưới.</p>
      <ul className="mt-2 grid gap-1" aria-label="Kết quả tìm đối tượng" style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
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
      {!results.length && !suggestions.length && !typed && <p className="acct-hint">Danh mục chưa có kết quả. Gõ tên để thêm đối tượng đầu tiên.</p>}
      {canSkip && (
        <label className="acct-check mt-3">
          <input type="checkbox" checked={draft.noParty} onChange={(e) => set({ noParty: e.target.checked, partyId: "", party: "" })} />
          <span>Khoản này không có đối tượng cụ thể (ví dụ chi phí nội bộ)</span>
        </label>
      )}
      {near && (
        <div role="alert" className="acct-warn mt-3">
          <p style={{ margin: 0 }}>Đã có tên gần giống “{near.pending}”. Đây có phải cùng một đối tượng?</p>
          <ul className="mt-2 grid gap-1" style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {near.list.map((n) => (
              <li key={n.id}>
                <button type="button" className={`${buttonStyle} w-full justify-start`} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => { set({ partyId: n.id, party: n.name, noParty: false }); setNear(null); }}>
                  Cùng một đối tượng: dùng “{n.name}” {n.taxCode ? `(MST ${n.taxCode})` : ""}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={creating} className={`${buttonStyle} mt-2`} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={() => void create(near.pending, true)}>
            Đây là đối tượng khác: thêm mới “{near.pending}”
          </button>
        </div>
      )}
      {message && <p role="alert" className="acct-hint acct-warn-text">{message}</p>}
      {error && <p className="acct-error">{error}</p>}
    </div>
  );
}

function MoneyStep({ draft, set, request, errors, uid, payroll, editing }: { draft: Draft; set: (p: Partial<Draft>) => void; request: Req; errors: Record<string, string>; uid: string; payroll: boolean; editing: boolean }) {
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
  const due = ["RECEIVABLE", "PAYABLE"].includes(draft.kind);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${uid}-amount`} className="acct-label">Số tiền (VND)</label>
        <input
          id={`${uid}-amount`}
          inputMode="numeric"
          autoComplete="off"
          disabled={payroll}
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
        {errors.date && <p className="acct-error">{errors.date}</p>}
      </div>
      {due && (
        <div>
          <label htmlFor={`${uid}-due`} className="acct-label">Hạn thanh toán</label>
          <input id={`${uid}-due`} type="date" value={draft.dueDate} aria-invalid={errors.dueDate ? true : undefined} onChange={(e) => set({ dueDate: e.target.value })} className={inputStyle} />
          {errors.dueDate && <p className="acct-error">{errors.dueDate}</p>}
        </div>
      )}
      <div>
        <label htmlFor={`${uid}-cat`} className="acct-label">Nhóm thu / chi (tùy chọn)</label>
        <div className="acct-chips" role="group" aria-label="Chọn nhanh nhóm" style={{ margin: "4px 0 8px" }}>
          {PURPOSE_GROUPS.map((g) => (
            <button key={g} type="button" className={`acct-btn acct-btn--sm${draft.category === g ? " acct-btn--primary" : ""}`} aria-pressed={draft.category === g} onClick={() => set({ category: g })}>{g}</button>
          ))}
        </div>
        <input id={`${uid}-cat`} list={`${uid}-cats`} value={draft.category} maxLength={100} onChange={(e) => set({ category: e.target.value })} className={inputStyle} />
        <datalist id={`${uid}-cats`}>{cats.map((c) => <option key={c} value={c} />)}</datalist>
        <p className="acct-hint">Gợi ý lấy từ các nhóm công ty đã dùng. Để trống sẽ ghi “Khác”.</p>
      </div>
      <div>
        <label htmlFor={`${uid}-wp`} className="acct-label">Kho / công trình (tùy chọn)</label>
        <input id={`${uid}-wp`} value={draft.workplace} maxLength={200} onChange={(e) => set({ workplace: e.target.value })} className={inputStyle} />
      </div>
      {editing && <p className="acct-info sm:col-span-2">Sửa hồ sơ sẽ đưa hồ sơ về bản nháp để duyệt lại.</p>}
    </div>
  );
}

function Review({ draft, request, editing, onFix }: { draft: Draft; request: Req; editing: boolean; onFix: (s: StepId) => void }) {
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
      <button type="button" className="acct-link" style={{ fontSize: 12 }} onClick={() => onFix(step)} aria-label={`Sửa ${label}`}>Sửa</button>
    </div>
  );
  return (
    <section className="acct-card">
      {dups.length > 0 && (
        <div role="alert" className="acct-warn mb-4">
          <p className="font-semibold" style={{ margin: 0 }}>Có thể đã nhập rồi. Hãy kiểm tra trước khi lưu:</p>
          <ul className="mt-1 list-disc pl-5">
            {dups.map((d) => (
              <li key={d.id}>{d.title}: {money(d.amount)}, {dateLabel(d.date)}, do {d.creatorName} lập</li>
            ))}
          </ul>
          <p className="mt-1" style={{ fontSize: 12 }}>Đây chỉ là cảnh báo. Nếu là khoản khác, bạn vẫn lưu được.</p>
        </div>
      )}
      {row("Nghiệp vụ", kinds[draft.kind], "who")}
      {row("Nội dung", draft.title, "who")}
      {row("Đối tượng", draft.noParty ? NO_PARTY_LABEL : draft.party, "who")}
      {row("Số tiền", validAmount(draft.amount) ? money(draft.amount) : "Chưa hợp lệ", "money")}
      {row("Ngày phát sinh", dateLabel(draft.date) + (draft.dueDate ? ` · hạn ${dateLabel(draft.dueDate)}` : ""), "money")}
      {row("Nhóm / kho", [draft.category || "Khác", draft.workplace].filter(Boolean).join(" · "), "money")}
      {row("Ghi chú", draft.note || draft.missingDocumentReason, "notes")}
      <p className="acct-muted mt-4" style={{ marginBottom: 0 }}>
        Sau khi lưu: hồ sơ ở trạng thái <strong className="acct-strong">Bản nháp</strong>. Bạn đính kèm chứng từ, kiểm tra rồi gửi người khác duyệt. Chưa có khoản tiền nào được ghi nhận.
      </p>
    </section>
  );
}
