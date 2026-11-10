"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { money, dateLabel, today, inputStyle, buttonStyle, primaryStyle } from "./types";
import { digitsOnly, groupDigits, validAmount } from "./entryForm";
import { CatalogAccount, accountChoice, accountLabel, defaultAccountId, NO_BANK_ACCOUNT } from "./paymentAccount";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { cashMoveWords, type CashMoveKind } from "./cashMove";
import { cashSourceText, openingDoneText, openingProblems, OPENING_ACCOUNTANT_HINT, OPENING_HELP, OPENING_TITLE, type CashOpening } from "./cashOpening";

type Req = (path: string, options?: RequestInit) => Promise<Response>;
type Cash = {
  balance: string; inToday: string; outToday: string; since: string | null; movements: number;
  opening: CashOpening; openingProblem: string | null; beforeOpening: number;
  lastDeposit: { date: string; amount: string } | null;
  deposits: { id: string; kind: CashMoveKind; date: string; amount: string; accountName: string | null; reference: string; seenOnBank: boolean }[];
};

/**
 * Tiền mặt theo sổ, "Nộp tiền mặt vào tài khoản" và "Rút tiền mặt từ tài khoản" (owner 09/11/2026: "trả tiền mặt thì sao? kiểu gì
 * cũng phải đi nộp tiền lại tài khoản"). The figure is what the books say the cash box holds (cash in − cash out recorded); the
 * holder counts the real cash against it. A deposit or a withdrawal is ONE internal transfer, never income or expense: when ACB
 * shows the money, that line matches it in Biến động ACB. The id is made once when the form opens, so a second press or a retry
 * after a dropped connection never records it twice. Nothing is shown as done before the server says so.
 */
export default function CashOnHand({ request, owner = false, reloadKey = 0 }: {
  request: Req; owner?: boolean;
  /** Changes whenever a record or a money line was written elsewhere on the page: the figure is read again (a cash entry changes it). */
  reloadKey?: number;
}) {
  const uid = useId();
  const [cash, setCash] = useState<Cash | null>(null);
  // Tiền mặt đầu kỳ (09/11/2026): the SUPER_ADMIN declares the cash counted at the start of a day (like every opening balance)
  const [opening, setOpening] = useState<{ amount: string; date: string } | null>(null);
  const [openingBusy, setOpeningBusy] = useState(false);
  const [openingError, setOpeningError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [open, setOpen] = useState<CashMoveKind | null>(null);
  const [form, setForm] = useState({ id: "", amount: "", date: today(), accountId: "", reference: "" });
  const [accounts, setAccounts] = useState<CatalogAccount[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // the server found a deposit/withdrawal of the same amount within 7 days: ask whether this is another one, and why
  const [dupAsk, setDupAsk] = useState(false);
  const [dupReason, setDupReason] = useState("");

  const load = useCallback(() => {
    request("/cash").then((r) => r.json()).then((d) => { setCash(d.data); setLoadError(""); }).catch((e) => setLoadError(errorWithFix(e)));
  }, [request]);
  useEffect(() => { load(); }, [load, reloadKey]);

  const choice = accountChoice(accounts);
  const words = cashMoveWords(open ?? "DEPOSIT");
  const start = (kind: CashMoveKind) => {
    // the amount is typed from the deposit slip, never pre-filled with the book figure (a guess here would become a wrong record)
    setForm({ id: crypto.randomUUID(), amount: "", date: today(), accountId: "", reference: "" });
    setError(""); setDone(""); setOpen(kind); setAccounts(null); setDupAsk(false); setDupReason("");
    request("/accounts").then((r) => r.json()).then((d) => {
      const list: CatalogAccount[] = Array.isArray(d.data) ? d.data : [];
      setAccounts(list);
      setForm((f) => ({ ...f, accountId: defaultAccountId(accountChoice(list)) }));
    }).catch(() => setAccounts([]));
  };
  const problems = [
    !validAmount(form.amount) && `Nhập số tiền ${words.verb}.`,
    (!form.date || form.date > today()) && `Ngày ${words.verb} không được sau hôm nay.`,
    choice.state === "none" && NO_BANK_ACCOUNT,
    choice.state === "many" && !form.accountId && `Chọn tài khoản đã ${words.verb}.`,
  ].filter(Boolean) as string[];
  const over = open === "DEPOSIT" && cash && validAmount(form.amount) && BigInt(form.amount) > BigInt(cash.balance || "0");
  const negative = cash ? cash.balance.startsWith("-") : false;
  const openingIssues = opening ? openingProblems(opening, today()) : [];

  async function saveOpening() {
    if (!opening || openingIssues.length || openingBusy) return;
    setOpeningBusy(true); setOpeningError("");
    try {
      await request("/cash/opening", { method: "POST", body: JSON.stringify({ amount: opening.amount, date: opening.date }) });
      setDone(openingDoneText(opening.amount, opening.date));
      setOpening(null);
      load();
    } catch (e) {
      setOpeningError(errorWithFix(e));
    } finally {
      setOpeningBusy(false);
    }
  }

  async function submit() {
    if (!open || problems.length || busy) return;
    setBusy(true); setError("");
    try {
      const res = await request(words.path, { method: "POST", body: JSON.stringify({ id: form.id, amount: form.amount, date: form.date, accountId: form.accountId || undefined, reference: form.reference.trim(), ...(dupAsk ? { confirmDuplicate: true, duplicateReason: dupReason.trim() } : {}) }) });
      const d = (await res.json()).data;
      const account = choice.state === "one" ? accountLabel(choice.account) : choice.state === "many" ? accountLabel(choice.options.find((o) => o.id === form.accountId)!) : "";
      setDone(`${words.done} ${money(form.amount)}${account ? ` ${words.preposition} ${account}` : ""}, ngày ${dateLabel(form.date)}. Tiền mặt theo sổ: ${money(d.balance)}. Khi ACB báo tiền ${open === "DEPOSIT" ? "vào" : "ra"}, dòng đó khớp với lần này (không tính là ${open === "DEPOSIT" ? "doanh thu" : "chi phí"}).`);
      setOpen(null);
      load();
    } catch (e) {
      if ((e as { code?: string })?.code === "POSSIBLE_DUPLICATE") setDupAsk(true);
      setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="acct-card" aria-labelledby={`${uid}-h`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`${uid}-h`} className="acct-h3" style={{ margin: 0 }}>Tiền mặt theo sổ</h3>
          {cash ? (
            <>
              <p className="acct-metric-value acct-num" style={{ margin: "4px 0 0" }}>{money(cash.balance)}</p>
              <p className="acct-caption" style={{ margin: "2px 0 0" }}>
                {cashSourceText(cash)} Đếm tiền thực tế để đối chiếu.
                {(cash.inToday !== "0" || cash.outToday !== "0") && ` Hôm nay: vào ${money(cash.inToday)}, ra ${money(cash.outToday)}.`}
                {cash.lastDeposit && ` Nộp gần nhất: ${money(cash.lastDeposit.amount)} ngày ${dateLabel(cash.lastDeposit.date)}.`}
              </p>
              {cash.openingProblem && <p className="acct-warn mt-2" style={{ marginBottom: 0 }}>{cash.openingProblem}</p>}
              {negative && (
                <p className="acct-warn mt-2" style={{ marginBottom: 0 }}>
                  Số âm nghĩa là có khoản chi tiền mặt mà tiền mặt vào chưa được ghi: tiền rút từ tài khoản (bấm “Rút tiền mặt từ tài khoản”), khoản thu tiền mặt
                  {cash.opening ? "" : ", hoặc tiền mặt có sẵn từ trước khi dùng sổ (khai ở “Khai tiền mặt đầu kỳ”)"}. Ghi các khoản đó để số khớp với tiền đếm được.
                </p>
              )}
              {!cash.opening && !owner && <p className="acct-hint" style={{ margin: "6px 0 0" }}>{OPENING_ACCOUNTANT_HINT}</p>}
            </>
          ) : loadError ? <p role="alert" className="acct-error">{loadError}</p> : <p className="acct-caption">Đang tải…</p>}
        </div>
        {!open && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryStyle} onClick={() => start("DEPOSIT")} disabled={!cash}>Nộp tiền mặt vào tài khoản</button>
            <button type="button" className={buttonStyle} onClick={() => start("WITHDRAWAL")} disabled={!cash}>Rút tiền mặt từ tài khoản</button>
            {owner && !opening && (
              <button type="button" className={buttonStyle} disabled={!cash}
                onClick={() => { setDone(""); setOpeningError(""); setOpening({ amount: cash?.opening?.amount ?? "", date: cash?.opening?.date ?? today() }); }}>
                {cash?.opening ? "Sửa tiền mặt đầu kỳ" : OPENING_TITLE}
              </button>
            )}
          </div>
        )}
      </div>
      {done && <p role="status" className="acct-info mt-3" style={{ marginBottom: 0 }}>{done}</p>}

      {owner && opening && (
        <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void saveOpening(); }} aria-label={OPENING_TITLE}>
          <p className="acct-strong sm:col-span-2" style={{ margin: 0 }}>{OPENING_TITLE}</p>
          <p className="acct-hint sm:col-span-2" style={{ margin: 0 }}>{OPENING_HELP}</p>
          <div>
            <label htmlFor={`${uid}-open-amount`} className="acct-label">Tiền mặt đếm được (đồng)</label>
            <input id={`${uid}-open-amount`} inputMode="numeric" autoComplete="off" value={groupDigits(opening.amount)} maxLength={16} disabled={openingBusy}
              onChange={(e) => setOpening({ ...opening, amount: digitsOnly(e.target.value).slice(0, 12) || (e.target.value.trim() === "0" ? "0" : "") })} className={`${inputStyle} acct-input--big`} />
            <p className="acct-hint acct-navy">{/^\d+$/.test(opening.amount) ? money(opening.amount) : "Chỉ cần gõ số; quỹ trống thì ghi 0."}</p>
          </div>
          <div>
            <label htmlFor={`${uid}-open-date`} className="acct-label">Đếm vào đầu ngày</label>
            <input id={`${uid}-open-date`} type="date" max={today()} value={opening.date} disabled={openingBusy} onChange={(e) => setOpening({ ...opening, date: e.target.value })} className={inputStyle} />
          </div>
          {openingIssues.length > 0 && <p className="acct-hint sm:col-span-2" style={{ margin: 0 }}>{openingIssues.join(" ")}</p>}
          {openingError && <p role="alert" className="acct-alert sm:col-span-2" style={{ margin: 0 }}>{openingError}</p>}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <button type="button" className={buttonStyle} disabled={openingBusy} onClick={() => setOpening(null)}>Hủy</button>
            <button type="submit" className={primaryStyle} disabled={openingBusy || openingIssues.length > 0}>{openingBusy ? "Đang ghi…" : "Ghi tiền mặt đầu kỳ"}</button>
          </div>
        </form>
      )}

      {open && (
        <form noValidate className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void submit(); }} aria-label={words.title}>
          <p className="acct-strong sm:col-span-2" style={{ margin: 0 }}>{words.title}</p>
          <p className="acct-hint sm:col-span-2" style={{ margin: 0 }}>{words.help}</p>
          <div>
            <label htmlFor={`${uid}-amount`} className="acct-label">Số tiền đã {words.verb} (đồng)</label>
            <input id={`${uid}-amount`} inputMode="numeric" autoComplete="off" value={groupDigits(form.amount)} maxLength={16} disabled={busy}
              onChange={(e) => setForm({ ...form, amount: digitsOnly(e.target.value).slice(0, 12) })} className={`${inputStyle} acct-input--big`} />
            <p className={over ? "acct-warn-text acct-hint" : "acct-hint acct-navy"}>
              {over ? "Lớn hơn tiền mặt theo sổ: có thể còn khoản thu tiền mặt chưa ghi. Vẫn ghi được nếu đúng số đã nộp." : validAmount(form.amount) ? money(form.amount) : "Chỉ cần gõ số."}
            </p>
          </div>
          <div>
            <label htmlFor={`${uid}-date`} className="acct-label">Ngày {words.verb}</label>
            <input id={`${uid}-date`} type="date" max={today()} value={form.date} disabled={busy} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputStyle} />
          </div>
          <div>
            <label htmlFor={`${uid}-acct`} className="acct-label">{words.accountLabel}</label>
            {choice.state === "many" ? (
              <select id={`${uid}-acct`} value={form.accountId} disabled={busy} onChange={(e) => setForm({ ...form, accountId: e.target.value })} className={inputStyle}>
                <option value="">Chọn tài khoản…</option>
                {choice.options.map((o) => <option key={o.id} value={o.id}>{accountLabel(o)}</option>)}
              </select>
            ) : (
              <p id={`${uid}-acct`} className="acct-strong" style={{ margin: "8px 0 0" }}>{choice.state === "one" ? accountLabel(choice.account) : choice.state === "loading" ? "Đang tải…" : "Chưa có tài khoản công ty"}</p>
            )}
          </div>
          <div>
            <label htmlFor={`${uid}-ref`} className="acct-label">Mã giao dịch / số phiếu (không bắt buộc)</label>
            <input id={`${uid}-ref`} value={form.reference} maxLength={80} disabled={busy} placeholder="Để trống: hệ thống tự đánh số" onChange={(e) => setForm({ ...form, reference: e.target.value })} className={inputStyle} />
          </div>
          {problems.length > 0 && <p className="acct-hint sm:col-span-2" style={{ margin: 0 }}>{problems.join(" ")}</p>}
          {dupAsk && (
            <div className="sm:col-span-2">
              <label htmlFor={`${uid}-dup`} className="acct-label">Đây là một lần {words.verb} khác? Ghi lý do (ví dụ: có hai giấy nộp tiền)</label>
              <input id={`${uid}-dup`} value={dupReason} maxLength={300} disabled={busy} onChange={(e) => setDupReason(e.target.value)} className={inputStyle} />
            </div>
          )}
          {error && <p role="alert" className="acct-alert sm:col-span-2" style={{ margin: 0 }}>{error}{dupAsk ? "" : " Bấm lại để thử: lần này không bị ghi hai lần."}</p>}
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setOpen(null)}>Hủy</button>
            <button type="submit" className={primaryStyle} disabled={busy || problems.length > 0 || (dupAsk && !dupReason.trim())}>{busy ? "Đang ghi…" : `${words.button}${validAmount(form.amount) ? ` ${money(form.amount)}` : ""}`}</button>
          </div>
        </form>
      )}

      {cash && cash.deposits.length > 0 && (
        <details className="acct-details mt-3">
          <summary>Các lần nộp, rút gần đây ({cash.deposits.length})</summary>
          <ul className="acct-list mt-2" style={{ fontSize: 14 }}>
            {cash.deposits.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{dateLabel(d.date)} · {cashMoveWords(d.kind).short} {money(d.amount)}{d.accountName ? ` · ${d.accountName}` : ""}</span>
                <Chip tone={d.seenOnBank ? "ok" : "mute"}>{d.seenOnBank ? "ACB đã báo, đã khớp" : "Chờ ACB báo"}</Chip>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
