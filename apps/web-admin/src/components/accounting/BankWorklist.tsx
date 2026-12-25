"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { RefreshCw } from "@/icons";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import SureMatchCard from "./SureMatchCard";
import { money, inputStyle, buttonStyle, primaryStyle } from "./types";
import { useFunder, classLabelFor, receivedFrom } from "./funderName";
import { errorWithFix } from "../guide/errorCatalog";
import { PostForm, blankPost, validatePost, postBody, labelsFor, labelMeaning, actionFor, reasonLabels, explainPostError, lineStages, matchOnly, classifyHelp } from "./worklistLogic";
import { canRule, suggestPattern, ruleProblem, ruleCaption, directionText } from "./bankRuleLogic";
import { AccountingChecking, AccountingForbidden, useScrap } from "./AccountingShell";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { Drawer } from "../calm/Drawer";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Line = { id: string; date: string; direction: "IN" | "OUT"; amount: string; reference: string; description: string; classification: string; verification: string; accountName: string | null; bookTreatment?: string | null; accountId?: string | null; ruleId?: string | null; rulePattern?: string | null };
/** Đợt 5: a saved "lines like this are always X" rule (it only classifies). */
type Rule = { id: string; accountName: string; direction: string; pattern: string; classification: string; lines: number; createdByName: string };
type Bucket = { count: number; in: string; out: string; items: Line[] };
type Missing = { id: string; entryId: string; amount: string; direction: string; reference: string; date: string; title: string; party: string };
type Work = { unclassified: Bucket; classifiedNotBooked: Bucket; funding: Bucket; internalTransfers: Bucket; recordsMissingOnBank: { count: number; items: Missing[]; staleAfterDays: number } };
type Candidate = { id: string; entryId: string; amount: string; reference: string; date: string; title: string; party: string; reasons: string[] };
type Party = { id: string; name: string };

async function call(path: string, body?: unknown) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code });
  return data;
}
const day = (iso: string) => new Date(iso).toISOString().slice(0, 10).split("-").reverse().join("/");

// Module-level on purpose: a component declared inside another component is recreated on every render, which rebuilds the inputs inside it.
const Stage = ({ l }: { l: Line }) => { const s = lineStages({ verification: l.verification, classification: l.classification, movementId: null }); return <span className="acct-caption">{s.verified} · {s.classified} · {s.reconciled} · {s.booked}</span>; };
const LineRow = ({ l, children }: { l: Line; children?: React.ReactNode }) => (
  <li className="acct-row">
    <div className="acct-row-main text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><strong className={`acct-num ${l.direction === "IN" ? "acct-ok" : "acct-danger-text"}`}>{l.direction === "IN" ? "+" : "−"}{money(l.amount)}</strong> <span className="acct-subtle">· {day(l.date)} · {l.accountName ?? "Chưa gắn tài khoản"}</span></div>
        <code className="acct-code">{l.reference}</code>
      </div>
      <p className="acct-muted mt-1">{l.description || "(không có nội dung)"}</p>
      <Stage l={l} />
      {l.bookTreatment && l.bookTreatment !== "COMPANY" && <p className="acct-warn mt-2 text-xs">Tài khoản này chưa được chủ công ty xác định là tính vào sổ công ty: chưa tạo được hồ sơ thu/chi từ giao dịch này và không tính vào số liệu tiền công ty.</p>}
    </div>
    {children && <div className="w-full">{children}</div>}
  </li>
);
/* Khối nhóm: tiêu đề + chú thích trong dải `acct-grph`, hàng bên dưới (artboard Worklist). Module-level như Stage/LineRow. */
const Group = ({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) => (
  <section aria-labelledby={id} className="acct-card acct-card--flat">
    <div className="acct-grph">
      <h2 id={id} className="acct-h3">{title}</h2>
      {hint && <p className="acct-caption w-full" style={{ margin: 0 }}>{hint}</p>}
    </div>
    {children}
  </section>
);
const EmptyRow = ({ text }: { text: string }) => <p className="acct-row acct-muted text-sm">{text}</p>;
/** Đợt 5: on a compact line, which rule labelled it and the one-press undo. */
const RuleUndo = ({ l, busy, onUndo }: { l: Line; busy: boolean; onUndo: (l: Line) => void }) =>
  l.ruleId ? <> · <span className="acct-caption">{ruleCaption(l.rulePattern)}</span> <button type="button" className="acct-btn acct-btn--sm" disabled={busy} onClick={() => onUndo(l)}>Hoàn tác</button></> : null;

export default function BankWorklist() {
  const uid = useId();
  const [role, setRole] = useState<string | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [parties, setParties] = useState<Party[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Record<string, string>>({});
  const giver = useFunder();
  const scrap = useScrap() === true; // B242: no "Mua hàng" and no new rule by the words in a transfer with the scrap trade off
  // Đợt 1: a personal label needs an explicit tick, and a reason when it looks like a recorded company payment
  const [personal, setPersonal] = useState<Record<string, { sure: boolean; note: string; needReason: boolean }>>({});
  const [post, setPost] = useState<{ line: Line; id: string; f: PostForm; err: Record<string, string> } | null>(null);
  const [match, setMatch] = useState<{ line: Line; candidates: Candidate[]; note: string; sure: boolean } | null>(null);
  // Đợt 5: "save as a rule" next to the label (the id is made once, so a second press returns the same rule)
  const [rules, setRules] = useState<Rule[]>([]);
  const [asRule, setAsRule] = useState<Record<string, { on: boolean; pattern: string; id: string }>>({});
  const ruleOn = (l: Line) => !!(asRule[l.id]?.on && pick[l.id] && canRule(pick[l.id]) && l.accountId);

  const load = useCallback(async () => {
    try {
      const [w, p, r] = await Promise.all([call("/bank/worklist"), call("/parties?limit=50"), call("/bank/rules").catch(() => ({ data: [] }))]);
      setWork(w); setParties(Array.isArray(p.data) ? p.data : []); setRules(Array.isArray(r.data) ? r.data : []); setError("");
    } catch (e) { setError(errorWithFix(e)); }
  }, []);
  const undoRule = (l: Line) => void run(async () => { await call("/bank/classify", { ids: [l.id], classification: "UNCLASSIFIED" }); setNotice("Đã hoàn tác: giao dịch về lại “Chưa phân loại”. Quy tắc vẫn bật cho dòng mới."); });
  useEffect(() => { setRole(getUserInfo()?.role ?? ""); }, []);
  useEffect(() => {
    if (role && ["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) void load();
    const reset = () => { setWork(null); setPost(null); setMatch(null); setRole(""); };
    window.addEventListener("auth-logout", reset); window.addEventListener("auth-account-changed", reset);
    return () => { window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, [role, load]);
  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); await load(); } catch (e) { const c = (e as { code?: string }).code; setError((c && classifyHelp[c]) || explainPostError(c, errorWithFix(e))); } finally { setBusy(false); }
  }

  if (role === null) return <AccountingChecking />;
  if (!["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) return <AccountingForbidden role={role} />;
  return (
    <section className="flex flex-col gap-4" aria-labelledby={`${uid}-t`}>
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Cần xử lý</p>
          <h1 id={`${uid}-t`} className="acct-title">Cần xử lý</h1>
          <p className="acct-lead">Chỉ hiện giao dịch thật (nhập từ sao kê hoặc đã xác minh với nhà cung cấp) mà chủ tài khoản cho phép chia sẻ. Hệ thống không tự tạo hồ sơ: bạn chọn loại rồi bấm tạo hoặc khớp.</p>
        </div>
        <div className="acct-actions">
          <Link href="/accounting/bank" className={buttonStyle}>Ngân hàng & Đối soát</Link>
          <Link href="/accounting/cofounder" className={buttonStyle}>Theo dõi đợt nạp</Link>
          <button type="button" className={buttonStyle} disabled={busy} onClick={() => void load()} aria-label="Tải lại danh sách giao dịch"><RefreshCw size={15} aria-hidden="true" />Tải lại</button>
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      {/* đợt 3: one press for the lines that have exactly one recorded payment; the rest stay below, one by one */}
      <SureMatchCard onDone={() => void load()} />
      {!work && !error && <StateBlock kind="loading" title="Đang tải…" />}

      {work && (
        <>
          <Group id={`${uid}-g1`} title={`1. Chưa phân loại (${work.unclassified.count})`} hint="Chưa biết khoản này là gì nên chưa tính vào đâu. Chọn loại đúng với bản chất của khoản tiền.">
            {work.unclassified.count === 0 && <EmptyRow text="Không còn giao dịch chưa phân loại." />}
            <ul className="acct-rows">
              {work.unclassified.items.map((l) => (
                <LineRow key={l.id} l={l}>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select aria-label="Loại giao dịch" className={`${inputStyle} !w-auto`} value={pick[l.id] ?? ""} onChange={(e) => { setPick({ ...pick, [l.id]: e.target.value }); setAsRule((cur) => (cur[l.id] ? { ...cur, [l.id]: { ...cur[l.id], id: crypto.randomUUID() } } : cur)); }}>
                      <option value="">Chọn loại…</option>
                      {labelsFor(l.direction, scrap).filter((k) => k !== "UNCLASSIFIED").map((k) => <option key={k} value={k}>{classLabelFor(k, giver)}</option>)}
                    </select>
                    <button type="button" className={primaryStyle} disabled={busy || !pick[l.id] || (pick[l.id] === "PERSONAL" && (!personal[l.id]?.sure || (personal[l.id]?.needReason && !personal[l.id]?.note.trim()))) || (ruleOn(l) && !!ruleProblem(asRule[l.id].pattern, l.description, l.accountName))} onClick={() => void run(async () => {
                      if (ruleOn(l)) {
                        // đợt 5: save the rule; the server labels this line and the waiting lines it fits (only classifies)
                        const r = await call("/bank/rules", { id: asRule[l.id].id, accountId: l.accountId, direction: l.direction, pattern: asRule[l.id].pattern, classification: pick[l.id], fromLineId: l.id });
                        setAsRule((cur) => { const next = { ...cur }; delete next[l.id]; return next; });
                        setNotice(`${r.already ? `Quy tắc “${r.rule?.pattern}” đã có` : `Đã lưu quy tắc “${r.rule?.pattern}”`}: đã phân loại ${r.classified} giao dịch “${classLabelFor(pick[l.id], giver)}”. Lần sau nhập sao kê, giao dịch giống vậy sẽ tự phân loại.`);
                        return;
                      }
                      const p = personal[l.id];
                      try {
                        await call("/bank/classify", { ids: [l.id], classification: pick[l.id], ...(pick[l.id] === "PERSONAL" ? { confirmPersonal: !!p?.sure, ...(p?.note.trim() ? { note: p.note.trim() } : {}) } : {}) });
                      } catch (e) {
                        if ((e as { code?: string }).code === "PERSONAL_NEEDS_REASON") setPersonal((cur) => ({ ...cur, [l.id]: { sure: cur[l.id]?.sure ?? false, note: cur[l.id]?.note ?? "", needReason: true } }));
                        throw e;
                      }
                      setNotice(`Đã phân loại “${classLabelFor(pick[l.id], giver)}”.`);
                    })}>Phân loại</button>
                    {pick[l.id] && <span className="acct-caption">{labelMeaning[pick[l.id]]}</span>}
                    {scrap && pick[l.id] && canRule(pick[l.id]) && l.accountId && (
                      <div className="flex w-full flex-col gap-1">
                        <label className="acct-check"><input type="checkbox" checked={!!asRule[l.id]?.on} onChange={(e) => { const on = e.target.checked; setAsRule((cur) => ({ ...cur, [l.id]: { on, pattern: cur[l.id]?.pattern ?? suggestPattern(l.description, l.accountName), id: cur[l.id]?.id ?? crypto.randomUUID() } })); }} /> Lưu thành quy tắc: lần sau tự phân loại như vậy các giao dịch {directionText(l.direction).toLowerCase()} của tài khoản này có cụm chữ</label>
                        {asRule[l.id]?.on && (
                          <>
                            <input aria-label="Cụm chữ của quy tắc" className={inputStyle} maxLength={120} value={asRule[l.id].pattern} onChange={(e) => setAsRule((cur) => ({ ...cur, [l.id]: { ...cur[l.id], pattern: e.target.value, id: crypto.randomUUID() } }))} />
                            {ruleProblem(asRule[l.id].pattern, l.description, l.accountName)
                              ? <span className="acct-error">{ruleProblem(asRule[l.id].pattern, l.description, l.accountName)}</span>
                              : <span className="acct-caption">Quy tắc chỉ phân loại: không tạo hồ sơ, không ghép. Giao dịch tự phân loại có nút Hoàn tác.</span>}
                          </>
                        )}
                      </div>
                    )}
                    {pick[l.id] === "PERSONAL" && (
                      <div className="flex w-full flex-col gap-1">
                        <label className="acct-check"><input type="checkbox" checked={!!personal[l.id]?.sure} onChange={(e) => setPersonal((cur) => ({ ...cur, [l.id]: { sure: e.target.checked, note: cur[l.id]?.note ?? "", needReason: cur[l.id]?.needReason ?? false } }))} /> Khoản này không liên quan công ty và sẽ không tính vào thu chi công ty.</label>
                        <input aria-label="Lý do là khoản riêng" className={inputStyle} maxLength={500} placeholder={personal[l.id]?.needReason ? "Bắt buộc: vì sao đây là khoản riêng?" : "Ghi chú (không bắt buộc)"} value={personal[l.id]?.note ?? ""} onChange={(e) => setPersonal((cur) => ({ ...cur, [l.id]: { sure: cur[l.id]?.sure ?? false, note: e.target.value, needReason: cur[l.id]?.needReason ?? false } }))} />
                      </div>
                    )}
                  </div>
                </LineRow>
              ))}
            </ul>
            {work.unclassified.count > work.unclassified.items.length && <p className="acct-row acct-caption">Hiện {work.unclassified.items.length} giao dịch cũ nhất; còn {work.unclassified.count - work.unclassified.items.length} giao dịch nữa.</p>}
          </Group>

          <Group id={`${uid}-g2`} title={`2. Đã phân loại, chưa ghi sổ (${work.classifiedNotBooked.count})`} hint="Tạo hồ sơ thu/chi ngay từ giao dịch này (một bước, không cần người duyệt), hoặc khớp với hồ sơ bạn đã lập.">
            {work.classifiedNotBooked.count === 0 && <EmptyRow text="Không còn giao dịch nào chờ ghi sổ." />}
            <ul className="acct-rows">
              {work.classifiedNotBooked.items.map((l) => (
                <LineRow key={l.id} l={l}>
                  <p className="acct-caption mt-1">{actionFor(l).text}</p>
                  {l.ruleId && <p className="acct-caption mt-1">{ruleCaption(l.rulePattern)}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!matchOnly(l.classification) && <button type="button" className={primaryStyle} disabled={busy || (l.bookTreatment ?? "COMPANY") !== "COMPANY"} onClick={() => { setMatch(null); setPost({ line: l, id: crypto.randomUUID(), f: blankPost(l.description), err: {} }); }}>Tạo hồ sơ từ giao dịch</button>}
                    <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { const c = await call(`/bank/${l.id}/candidates`); setPost(null); setMatch({ line: l, candidates: c.candidates, note: "", sure: false }); })}>Khớp với hồ sơ có sẵn</button>
                    {l.ruleId
                      ? <button type="button" className={buttonStyle} disabled={busy} onClick={() => undoRule(l)}>Hoàn tác</button>
                      : <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { await call("/bank/classify", { ids: [l.id], classification: "UNCLASSIFIED" }); setNotice("Đã đưa về chưa phân loại."); })}>Phân loại lại</button>}
                  </div>
                </LineRow>
              ))}
            </ul>
          </Group>

          {post && (
            <Drawer open onClose={() => { if (!busy) setPost(null); }} title={`Tạo hồ sơ ${classLabelFor(post.line.classification, giver)}: ${post.line.direction === "IN" ? "+" : "−"}${money(post.line.amount)} (${post.line.reference})`} width={520}>
              <form noValidate aria-label="Tạo hồ sơ từ giao dịch" className="flex flex-col gap-3 text-sm" onSubmit={(e) => {
                e.preventDefault();
                const err = validatePost(post.line.classification, post.f); setPost({ ...post, err });
                if (Object.keys(err).length) return;
                void run(async () => { await call(`/bank/${post.line.id}/create-entry`, postBody(post.id, post.f)); setPost(null); setNotice("Đã tạo hồ sơ và ghi sổ. Giao dịch đã được đối soát với hồ sơ này."); });
              }}>
                <p className="acct-caption">{labelMeaning[post.line.classification]} Số tiền, ngày và tài khoản lấy đúng từ giao dịch ngân hàng. Hồ sơ được ghi nhận ngay, không cần người khác duyệt.</p>
                <label className="acct-label">Nội dung<input className={inputStyle} maxLength={200} value={post.f.title} onChange={(e) => setPost({ ...post, f: { ...post.f, title: e.target.value } })} />{post.err.title && <span className="acct-error">{post.err.title}</span>}</label>
                <label className="acct-label">Mục đích / nhóm (tùy chọn)<input className={inputStyle} maxLength={100} value={post.f.category} onChange={(e) => setPost({ ...post, f: { ...post.f, category: e.target.value } })} /></label>
                <label className="acct-label">Đối tượng
                  <select className={inputStyle} value={post.f.partyId ? post.f.partyId : post.f.noParty ? "__none" : "__free"} onChange={(e) => { const v = e.target.value; setPost({ ...post, f: { ...post.f, partyId: v.startsWith("__") ? "" : v, noParty: v === "__none", ...(v === "__free" ? {} : { party: "" }) } }); }}>
                    <option value="__none">Không có đối tượng</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value="__free">Nhập tên khác…</option>
                  </select>
                  {post.err.party && <span className="acct-error">{post.err.party}</span>}
                </label>
                {!post.f.partyId && !post.f.noParty && <label className="acct-label">Tên đối tượng<input className={inputStyle} maxLength={200} value={post.f.party} onChange={(e) => setPost({ ...post, f: { ...post.f, party: e.target.value } })} /></label>}
                <label className="acct-label">Ghi chú (tùy chọn)<input className={inputStyle} maxLength={2000} value={post.f.note} onChange={(e) => setPost({ ...post, f: { ...post.f, note: e.target.value } })} /></label>
                {post.line.direction === "OUT" && <label className="acct-label">Lý do chưa có chứng từ (tùy chọn, hồ sơ chi không có chứng từ sẽ vào danh sách “thiếu chứng từ”)<input className={inputStyle} maxLength={500} value={post.f.missingDocumentReason} onChange={(e) => setPost({ ...post, f: { ...post.f, missingDocumentReason: e.target.value } })} /></label>}
                <div className="mt-2 flex flex-wrap justify-between gap-2"><button type="button" className={buttonStyle} disabled={busy} onClick={() => setPost(null)}>Hủy</button><button type="submit" className={primaryStyle} disabled={busy}>{busy ? "Đang ghi…" : "Tạo hồ sơ và ghi sổ"}</button></div>
              </form>
            </Drawer>
          )}

          {match && (
            <Drawer open onClose={() => { if (!busy) setMatch(null); }} title={`Khớp giao dịch ${match.line.reference} với hồ sơ có sẵn`} width={520} footer={<button type="button" className={buttonStyle} onClick={() => setMatch(null)}>Đóng</button>}>
              <div className="flex flex-col gap-3 text-sm">
                {match.candidates.length === 0 && <StateBlock kind="empty" title="Chưa có hồ sơ gợi ý" message="Chưa có hồ sơ nào cùng số tiền, cùng chiều và đã ghi nhận chuyển khoản trong ±10 ngày. Bạn có thể tạo hồ sơ mới từ giao dịch này." />}
                {match.candidates.length > 0 && (
                  <ul className="acct-card acct-card--flat acct-rows">
                    {match.candidates.map((c) => (
                      <li key={c.id}>
                        <strong className="acct-strong">{c.title}</strong> <span className="acct-subtle">· {c.party} · {money(c.amount)} · {day(c.date)}</span>
                        <p className="acct-ok text-xs">Vì sao gợi ý: {c.reasons.map((r) => reasonLabels[r] ?? r).join(" · ")}</p>
                        <div className="mt-2 flex flex-col gap-2">
                          <input aria-label="Căn cứ đối soát" className={inputStyle} placeholder="Căn cứ đối soát (bắt buộc)" value={match.note} onChange={(e) => setMatch({ ...match, note: e.target.value })} />
                          <label className="acct-check text-xs"><input type="checkbox" checked={match.sure} onChange={(e) => setMatch({ ...match, sure: e.target.checked })} /> Tôi đã kiểm tra tài khoản, nội dung và ngày trên sao kê</label>
                          <div><button type="button" className={primaryStyle} disabled={busy || !match.sure || !match.note.trim()} onClick={() => void run(async () => { await call(`/bank/${match.line.id}/match`, { movementId: c.id, confirm: true, note: match.note.trim() }); setMatch(null); setNotice("Đã khớp. Không có khoản tiền mới nào được tạo."); })}>Khớp</button></div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Drawer>
          )}

          <div className="acct-grid-2">
            <Group id={`${uid}-g4`} title={`${receivedFrom(giver)} (${work.funding.count})`}>
              <p className="acct-row acct-caption">Không phải thu, không phải chi phí. Tổng đã nạp: <strong className="acct-strong">{money(work.funding.in)}</strong>.</p>
              {work.funding.items.length > 0 && <ul className="acct-rows text-sm">{work.funding.items.map((l) => <li key={l.id}><span className="acct-ok acct-num">+{money(l.amount)}</span> · {day(l.date)} · {l.accountName}<RuleUndo l={l} busy={busy} onUndo={undoRule} /></li>)}</ul>}
            </Group>
            <Group id={`${uid}-g5`} title={`Chuyển nội bộ (${work.internalTransfers.count})`}>
              <p className="acct-row acct-caption">Giữa các nơi giữ tiền của công ty, không vào thu/chi.</p>
              {work.internalTransfers.items.length > 0 && <ul className="acct-rows text-sm">{work.internalTransfers.items.map((l) => <li key={l.id}><span className={`acct-num ${l.direction === "IN" ? "acct-ok" : "acct-danger-text"}`}>{l.direction === "IN" ? "+" : "−"}{money(l.amount)}</span> · {day(l.date)} · {l.accountName}<RuleUndo l={l} busy={busy} onUndo={undoRule} /></li>)}</ul>}
            </Group>
          </div>

          <Group id={`${uid}-g6`} title={`Hồ sơ chuyển khoản chưa thấy trên ngân hàng (${work.recordsMissingOnBank.count})`} hint={`Hồ sơ ghi là đã chuyển khoản nhưng quá ${work.recordsMissingOnBank.staleAfterDays} ngày chưa có giao dịch ngân hàng tương ứng: có thể sai hồ sơ hoặc giao dịch chưa về.`}>
            {work.recordsMissingOnBank.items.length > 0 && <ul className="acct-rows text-sm">{work.recordsMissingOnBank.items.map((m) => <li key={m.id}><strong className="acct-strong">{m.title}</strong> · {m.party} · <span className={`acct-num ${m.direction === "IN" ? "acct-ok" : "acct-danger-text"}`}>{m.direction === "IN" ? "+" : "−"}{money(m.amount)}</span> · {day(m.date)}</li>)}</ul>}
            {work.recordsMissingOnBank.count === 0 && <EmptyRow text="Không có." />}
          </Group>
          <Group id={`${uid}-g7`} title={`Quy tắc tự phân loại (${rules.length})`} hint={scrap ? "Giao dịch mới khớp quy tắc được tự phân loại khi nhập sao kê. Quy tắc chỉ phân loại: không tạo hồ sơ, không ghép, không bao giờ là khoản riêng." : "Đã ngừng: quy tắc cũ không còn tự phân loại giao dịch mới. Chỉ xem lại."}>
            {rules.length === 0 && <EmptyRow text={scrap ? "Chưa có quy tắc. Khi phân loại một giao dịch, tích “Lưu thành quy tắc” để lần sau hệ thống tự làm." : "Chưa có quy tắc."} />}
            {rules.length > 0 && (
              <ul className="acct-rows text-sm">
                {rules.map((r) => (
                  <li key={r.id} className="acct-row">
                    <div className="acct-row-main">
                      <strong className="acct-strong">“{r.pattern}”</strong> → {classLabelFor(r.classification, giver)}
                      <p className="acct-caption">{r.accountName} · {directionText(r.direction)} · đã phân loại {r.lines} giao dịch · {r.createdByName}</p>
                    </div>
                    {scrap && <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { await call(`/bank/rules/${r.id}/disable`, {}); setNotice(`Đã tắt quy tắc “${r.pattern}”. Giao dịch đã phân loại giữ nguyên.`); })}>Tắt</button>}
                  </li>
                ))}
              </ul>
            )}
          </Group>
          <p className="acct-caption"><Chip tone="mute">Chỉ đọc</Chip> {receivedFrom(giver)} và chuyển nội bộ không tạo hồ sơ thu/chi.</p>
        </>
      )}
    </section>
  );
}
