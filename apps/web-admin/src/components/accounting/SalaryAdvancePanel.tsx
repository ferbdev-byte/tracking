"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, RefreshCw, Search } from "@/icons";
import { authFetch, getToken } from "@/lib/auth";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { errorWithFix } from "../guide/errorCatalog";
import { money, dateLabel, today, inputStyle, buttonStyle, primaryStyle } from "./types";
import { digitsOnly, groupDigits } from "./entryForm";
import { CatalogAccount, accountChoice, accountLabel, NO_BANK_ACCOUNT } from "./paymentAccount";
import { ADVANCE_STATE, filterEmployees, selectionTotal, selectionProblems, autoReference, type AdvanceRow, type Employee } from "./salaryAdvanceLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
/** A server timestamp as the Vietnamese calendar day (UTC+7), e.g. a transfer at 01:00 on the 6th is the 6th, not the 5th. */
const vnDay = (iso: string) => new Date(Date.parse(iso) + 25200000).toISOString().slice(0, 10);

async function call(path: string, init?: RequestInit) {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, { ...init, signal: init?.signal || AbortSignal.timeout(30000) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Tải lại trang.");
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(body.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: body.code });
  return body;
}
/** B259: the employees' requests on the app still waiting (none while the server is older). */
const waitingAsks = () => call("/salary-advances/requests").then((d) => (Array.isArray(d.data) ? d.data : [])).catch(() => []);

/**
 * Ứng lương — one screen, as the accountant works: tick employees, type each amount, see the total, confirm ONCE.
 * Then the list: who, how much, when, state, who did it, and the one next action ("Đã chuyển khoản").
 * The server saves each advance, records it in the books and notifies each employee's app; this screen only reports what the
 * server confirmed. Nothing here moves bank money.
 */
export default function SalaryAdvancePanel({ canAct = true }: { canAct?: boolean }) {
  const [people, setPeople] = useState<Employee[] | null>(null);
  const [rows, setRows] = useState<AdvanceRow[] | null>(null);
  const [accounts, setAccounts] = useState<CatalogAccount[] | null>(null);
  const [q, setQ] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [batchId, setBatchId] = useState(() => crypto.randomUUID());
  const [month, setMonth] = useState(today().slice(0, 7));
  const [stateFilter, setStateFilter] = useState<string>("ALL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [paying, setPaying] = useState<{ id: string; method: "BANK" | "CASH"; reference: string; accountId: string } | null>(null);
  // B259 (the owner, 27/12 16:05): the employees' requests on the app still waiting; Duyệt, or Từ chối with the reason typed here
  const [asks, setAsks] = useState<{ id: string; userId: string; amount: string; note: string; createdAt: string; employeeName: string }[]>([]);
  const [refusing, setRefusing] = useState<{ id: string; reason: string } | null>(null);

  const loadList = useCallback(async () => {
    try { setRows((await call(`/salary-advances?month=${month}`)).data); } catch (e) { setError(errorWithFix(e)); }
  }, [month]);
  useEffect(() => {
    call("/salary-advances/employees").then((d) => setPeople(d.data)).catch((e) => setError(errorWithFix(e)));
    call("/accounts").then((d) => setAccounts(Array.isArray(d.data) ? d.data : [])).catch(() => setAccounts([]));
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);
  useEffect(() => { if (canAct) void waitingAsks().then(setAsks); }, [canAct]);

  const visible = useMemo(() => filterEmployees(people ?? [], q), [people, q]);
  const selection = Object.keys(picked).filter((id) => picked[id]).map((id) => ({ userId: id, amount: amounts[id] ?? "" }));
  const total = selectionTotal(selection);
  const problems = selectionProblems(selection);
  const bank = accountChoice(accounts);
  const nameOf = (id: string) => people?.find((p) => p.id === id)?.name ?? "";

  const confirm = async () => {
    if (problems.length || !selection.length) { setShowErrors(true); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      // one note for this confirmation, stored on each advance's money record (office-only)
      const items = note.trim() ? selection.map((s) => ({ ...s, note: note.trim() })) : selection;
      const r = await call("/salary-advances/batch", { method: "POST", body: JSON.stringify({ batchId, items }) });
      const count = r.created.length + r.existing.length;
      setNotice(`Đã ghi nhận ${count} khoản ứng lương, tổng ${money(total.toString())}. ${r.created.length ? "Mỗi nhân viên đã có thông báo trong ứng dụng." : "Lần xác nhận này đã được lưu trước đó, không tạo thêm."} Bước tiếp: chuyển khoản, rồi bấm “Đã chuyển khoản” ở danh sách bên dưới.`);
      setPicked({}); setAmounts({}); setNote(""); setShowErrors(false); setBatchId(crypto.randomUUID());
      setMonth(today().slice(0, 7));
      await loadList();
      call("/salary-advances/employees").then((d) => setPeople(d.data)).catch(() => undefined);
    } catch (e) {
      setError(errorWithFix(e));
    } finally { setBusy(false); }
  };

  type Ask = (typeof asks)[number];
  const approveAsk = async (a: Ask) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await call(`/salary-advances/requests/${a.id}/approve`, { method: "POST" });
      setNotice(r.already ? "Đề nghị này đã được duyệt trước đó. Không có gì thay đổi." : `Đã duyệt ${money(a.amount)} cho ${a.employeeName}. Nhân viên đã có thông báo. Bước tiếp: chuyển khoản, rồi bấm “Đã chuyển khoản” ở danh sách bên dưới.`);
      setMonth(today().slice(0, 7));
      await loadList();
      call("/salary-advances/employees").then((d) => setPeople(d.data)).catch(() => undefined);
    } catch (e) {
      setError(errorWithFix(e));
    } finally { setBusy(false); void waitingAsks().then(setAsks); }
  };
  const refuseAsk = async () => {
    if (!refusing || !refusing.reason.trim()) return;
    const a = asks.find((x) => x.id === refusing.id);
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await call(`/salary-advances/requests/${refusing.id}/refuse`, { method: "POST", body: JSON.stringify({ reason: refusing.reason.trim() }) });
      setNotice(r.already ? "Đề nghị này đã bị từ chối trước đó. Không có gì thay đổi." : `Đã từ chối đề nghị ${a ? money(a.amount) : ""} của ${a?.employeeName ?? "nhân viên"}. Nhân viên đã có thông báo kèm lý do.`);
      setRefusing(null);
    } catch (e) {
      setError(errorWithFix(e));
    } finally { setBusy(false); void waitingAsks().then(setAsks); }
  };

  const markTransferred = async () => {
    if (!paying) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const row = rows?.find((r) => r.id === paying.id);
      const reference = paying.reference.trim() || autoReference(paying.id, paying.method);
      const r = await call(`/salary-advances/${paying.id}/transfer`, { method: "POST", body: JSON.stringify({ method: paying.method, reference, ...(paying.accountId ? { accountId: paying.accountId } : {}) }) });
      setNotice(r.already
        ? "Khoản này đã được ghi chuyển khoản trước đó. Không có gì thay đổi."
        : `Đã ghi chuyển khoản ${row ? money(row.amount) : ""} cho ${row?.employeeName ?? "nhân viên"} (${reference}). Nhân viên đã có thông báo.${r.inBooks === false ? " Chưa vào sổ tiền vì công ty chưa có tài khoản ngân hàng trong hệ thống." : ""}`);
      setPaying(null);
      await loadList();
    } catch (e) {
      setError(errorWithFix(e));
    } finally { setBusy(false); }
  };

  const shown = (rows ?? []).filter((r) => stateFilter === "ALL" || r.state === stateFilter);
  const waiting = (rows ?? []).filter((r) => r.state === "WAITING_TRANSFER");

  return (
    <div className="flex flex-col gap-4">
      <p className="acct-info" style={{ margin: 0 }}>
        Chọn nhân viên và nhập số tiền cần ứng, rồi bấm Xác nhận. Nhân viên nhận thông báo trên điện thoại. Chuyển khoản xong thì bấm “Đã chuyển khoản”.
        Khoản đã chuyển tự trừ vào phiếu lương khi nhập bảng công, mỗi khoản chỉ trừ một lần.
      </p>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}

      {canAct && asks.length > 0 && (
        <section className="acct-card acct-card--flat" aria-labelledby="sa-asks">
          <div className="acct-grph">
            <div className="mr-auto min-w-0">
              <h2 id="sa-asks" className="acct-h2">Đề nghị ứng của nhân viên</h2>
              <p className="acct-caption">Nhân viên gửi trên app. Duyệt thì khoản ứng chờ chuyển khoản như thường. Từ chối thì ghi lý do, nhân viên sẽ thấy.</p>
            </div>
          </div>
          <div className="acct-table-wrap">
            <table className="acct-table">
              <thead><tr><th scope="col">Nhân viên</th><th scope="col" className="acct-td-num">Số tiền</th><th scope="col">Ghi chú</th><th scope="col">Ngày gửi</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>
                {asks.map((a) => (
                  <tr key={a.id}>
                    <td className="acct-strong">{a.employeeName}</td>
                    <td className="acct-td-num acct-num acct-strong">{money(a.amount)}</td>
                    <td>{a.note}</td>
                    <td>{dateLabel(vnDay(a.createdAt))}</td>
                    <td>
                      {refusing?.id === a.id ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input aria-label={`Lý do từ chối đề nghị của ${a.employeeName}`} className={inputStyle} value={refusing.reason} maxLength={500} placeholder="Lý do từ chối"
                            onChange={(e) => setRefusing({ id: a.id, reason: e.target.value })} autoFocus />
                          <button type="button" className={`${primaryStyle} acct-btn--sm`} disabled={busy || !refusing.reason.trim()} onClick={() => void refuseAsk()}>Gửi từ chối</button>
                          <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy} onClick={() => setRefusing(null)}>Thôi</button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={`${primaryStyle} acct-btn--sm`} disabled={busy} aria-label={`Duyệt đề nghị ứng ${money(a.amount)} của ${a.employeeName}`} onClick={() => void approveAsk(a)}>Duyệt</button>
                          <button type="button" className={`${buttonStyle} acct-btn--sm`} disabled={busy} aria-label={`Từ chối đề nghị ứng của ${a.employeeName}`} onClick={() => setRefusing({ id: a.id, reason: "" })}>Từ chối</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {canAct && (
        <section className="acct-card acct-card--flat" aria-labelledby="sa-new">
          <div className="acct-grph" style={{ alignItems: "center" }}>
            <h2 id="sa-new" className="acct-h2 mr-auto">Ứng lương mới</h2>
            <label className="acct-sa-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Tìm nhân viên</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên hoặc mã nhân viên…" className={inputStyle} maxLength={60} />
            </label>
          </div>
          {people === null ? <div style={{ padding: 16 }}><StateBlock kind="loading" title="Đang tải danh sách nhân viên…" lines={3} /></div> : visible.length === 0 ? (
            <div style={{ padding: 16 }}><StateBlock kind="empty" title={q ? "Không tìm thấy nhân viên" : "Chưa có nhân viên nào"} message={q ? "Thử tên khác hoặc mã nhân viên." : "Tài khoản nhân viên được tạo ở mục Tài khoản."} /></div>
          ) : (
            <div className="acct-table-wrap acct-sa-pick">
              <table className="acct-table">
                <thead><tr><th scope="col" style={{ width: 44 }}><span className="sr-only">Chọn</span></th><th scope="col">Nhân viên</th><th scope="col" className="acct-td-num">Đang ứng, chưa trừ lương</th><th scope="col" style={{ width: 220 }}>Số tiền ứng</th></tr></thead>
                <tbody>
                  {visible.map((p) => {
                    const on = !!picked[p.id];
                    const bad = showErrors && on && selectionProblems([{ userId: p.id, amount: amounts[p.id] ?? "" }]).length > 0;
                    return (
                      <tr key={p.id} aria-selected={on}>
                        <td><input type="checkbox" checked={on} disabled={busy} aria-label={`Chọn ${p.name}`} onChange={(e) => setPicked((s) => ({ ...s, [p.id]: e.target.checked }))} /></td>
                        <td>
                          <p className="acct-strong" style={{ margin: 0 }}>{p.name}</p>
                          <p className="acct-caption" style={{ margin: 0 }}>{[p.employeeCode, p.position].filter(Boolean).join(" · ")}</p>
                        </td>
                        <td className="acct-td-num acct-num">{BigInt(p.openAdvance || "0") > BigInt(0) ? money(p.openAdvance) : "—"}</td>
                        <td>
                          <input
                            inputMode="numeric"
                            autoComplete="off"
                            aria-label={`Số tiền ứng cho ${p.name}`}
                            aria-invalid={bad || undefined}
                            placeholder="Ví dụ: 1.000.000"
                            disabled={busy}
                            value={groupDigits(amounts[p.id] ?? "")}
                            maxLength={16}
                            onChange={(e) => {
                              const v = digitsOnly(e.target.value).slice(0, 12);
                              setAmounts((s) => ({ ...s, [p.id]: v }));
                              // typing an amount ticks the person; clearing it does not untick (the box stays the person's choice)
                              if (v) setPicked((s) => ({ ...s, [p.id]: true }));
                            }}
                            className={inputStyle}
                          />
                          {bad && <p className="acct-error" style={{ margin: "4px 0 0" }}>Nhập số tiền lớn hơn 0.</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="acct-sa-foot">
            <p style={{ margin: 0 }} aria-live="polite">
              Đã chọn <strong>{selection.length}</strong> người · Tổng tiền ứng <strong className="acct-num acct-navy">{money(total.toString())}</strong>
              {selection.length > 0 && <span className="acct-caption"> · {selection.map((s) => nameOf(s.userId)).filter(Boolean).slice(0, 3).join(", ")}{selection.length > 3 ? "…" : ""}</span>}
            </p>
            <label className="acct-label" style={{ margin: 0, flex: "1 1 260px" }}>
              Ghi chú (không bắt buộc, nhân viên không thấy)
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} disabled={busy} placeholder="Ví dụ: ứng giữa tháng 11" className={inputStyle} />
            </label>
            <button type="button" className={primaryStyle} disabled={busy || !selection.length} onClick={() => void confirm()}>
              <Check size={16} aria-hidden="true" />
              {busy ? "Đang lưu…" : selection.length ? `Xác nhận ứng lương ${money(total.toString())}` : "Xác nhận ứng lương"}
            </button>
          </div>
          {showErrors && problems.length > 0 && <p role="alert" className="acct-alert" style={{ margin: "0 16px 16px" }}>{problems[0]}</p>}
        </section>
      )}

      <section className="acct-card acct-card--flat" aria-labelledby="sa-list">
        <div className="acct-grph" style={{ alignItems: "flex-end" }}>
          <div className="mr-auto min-w-0">
            <h2 id="sa-list" className="acct-h2">Danh sách ứng lương</h2>
            <p className="acct-caption">{waiting.length ? `${waiting.length} khoản đang chờ chuyển khoản · ${money(waiting.reduce((n, r) => n + BigInt(r.amount), BigInt(0)).toString())}` : "Không có khoản nào đang chờ chuyển khoản trong tháng này"}</p>
          </div>
          <label className="acct-label" style={{ margin: 0 }}>
            Tháng
            <input type="month" value={month} min="2000-01" max="2099-12" onChange={(e) => setMonth(e.target.value)} className={inputStyle} style={{ width: 200 }} />
          </label>
          <button type="button" className={buttonStyle} onClick={() => void loadList()} aria-label="Tải lại danh sách ứng lương"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
        </div>
        <div className="acct-seg" style={{ margin: "12px 16px" }} role="group" aria-label="Lọc theo trạng thái">
          {[["ALL", "Tất cả"], ...Object.entries(ADVANCE_STATE).map(([k, v]) => [k, v.label])].map(([k, label]) => (
            <button key={k} type="button" aria-pressed={stateFilter === k} onClick={() => setStateFilter(k)}>{label}</button>
          ))}
        </div>
        {rows === null ? <div style={{ padding: "0 16px 16px" }}><StateBlock kind="loading" title="Đang tải…" lines={3} /></div> : shown.length === 0 ? (
          <div style={{ padding: "0 16px 16px" }}><StateBlock kind="empty" title="Chưa có khoản ứng lương nào" message={canAct ? "Chọn nhân viên ở trên, nhập số tiền rồi bấm Xác nhận." : "Kế toán ghi nhận ứng lương ở màn này."} /></div>
        ) : (
          <div className="acct-table-wrap">
            <table className="acct-table">
              <thead><tr><th scope="col">Nhân viên</th><th scope="col" className="acct-td-num">Số tiền</th><th scope="col">Ngày ứng</th><th scope="col">Trạng thái</th><th scope="col">Người thực hiện</th><th scope="col"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>
                {shown.map((r) => {
                  const st = ADVANCE_STATE[r.state] ?? ADVANCE_STATE.WAITING_TRANSFER;
                  const open = paying?.id === r.id;
                  return (
                    <React.Fragment key={r.id}>
                      <tr>
                        <td>
                          <p className="acct-strong" style={{ margin: 0 }}>{r.employeeName}</p><p className="acct-caption" style={{ margin: 0 }}>{r.employeeCode}</p>
                          {r.note && <p className="acct-caption" style={{ margin: "2px 0 0" }}>Ghi chú: {r.note}</p>}
                        </td>
                        <td className="acct-td-num acct-num acct-strong">{money(r.amount)}</td>
                        <td>{dateLabel(r.advanceDate)}</td>
                        <td>
                          <Chip tone={st.tone}>{st.label}</Chip>
                          <p className="acct-caption" style={{ margin: "4px 0 0" }}>
                            {r.state === "PAYROLL_DONE" ? `Đã trừ vào ${r.payrollPeriodName ?? "kỳ lương"}`
                              : r.payrollSlipId ? `Đã đưa vào phiếu lương nháp ${r.payrollPeriodName ?? ""}`
                              : r.transferredAt ? `Chuyển ${dateLabel(vnDay(r.transferredAt))} · ${r.transferReference ?? ""}${r.inBooks ? "" : " · chưa vào sổ tiền"}` : ""}
                          </p>
                        </td>
                        <td><p style={{ margin: 0 }}>{r.createdByName}</p>{r.transferredByName && <p className="acct-caption" style={{ margin: 0 }}>Ghi chuyển: {r.transferredByName}</p>}</td>
                        <td>
                          {canAct && r.state === "WAITING_TRANSFER" && !open && (
                            <button type="button" className={`${primaryStyle} acct-btn--sm`} disabled={busy} onClick={() => setPaying({ id: r.id, method: "BANK", reference: "", accountId: bank.state === "one" ? bank.account.id : "" })}>Đã chuyển khoản</button>
                          )}
                        </td>
                      </tr>
                      {open && paying && (
                        <tr className="acct-subrow">
                          <td colSpan={6}>
                            <form className="acct-sa-pay" onSubmit={(e) => { e.preventDefault(); void markTransferred(); }}>
                              <p style={{ margin: 0 }} className="acct-strong">Ghi đã chuyển {money(r.amount)} cho {r.employeeName}. Chỉ bấm sau khi đã chuyển tiền thật.</p>
                              <div className="flex flex-wrap items-end gap-3">
                                <fieldset className="acct-fieldset" style={{ margin: 0 }}>
                                  <legend>Bằng</legend>
                                  <label className="acct-check"><input type="radio" name="sa-method" checked={paying.method === "BANK"} onChange={() => setPaying({ ...paying, method: "BANK" })} /> <span>Chuyển khoản</span></label>
                                  <label className="acct-check"><input type="radio" name="sa-method" checked={paying.method === "CASH"} onChange={() => setPaying({ ...paying, method: "CASH" })} /> <span>Tiền mặt</span></label>
                                </fieldset>
                                {paying.method === "BANK" && bank.state === "many" && (
                                  <label className="acct-label" style={{ margin: 0 }}>Từ tài khoản
                                    <select value={paying.accountId} onChange={(e) => setPaying({ ...paying, accountId: e.target.value })} className={inputStyle} required>
                                      <option value="">Chọn tài khoản…</option>
                                      {bank.options.map((o) => <option key={o.id} value={o.id}>{accountLabel(o)}</option>)}
                                    </select>
                                  </label>
                                )}
                                <label className="acct-label" style={{ margin: 0 }}>Mã giao dịch (không bắt buộc)
                                  <input value={paying.reference} onChange={(e) => setPaying({ ...paying, reference: e.target.value })} maxLength={100} placeholder={autoReference(r.id, paying.method)} className={inputStyle} />
                                </label>
                                <button type="submit" className={primaryStyle} disabled={busy || (paying.method === "BANK" && bank.state === "many" && !paying.accountId)}>{busy ? "Đang lưu…" : "Xác nhận đã chuyển"}</button>
                                <button type="button" className={buttonStyle} disabled={busy} onClick={() => setPaying(null)}>Thôi</button>
                              </div>
                              {paying.method === "BANK" && bank.state === "none" && <p className="acct-caption" style={{ margin: 0 }}>{NO_BANK_ACCOUNT} Vẫn ghi được là đã chuyển khoản; khoản này vào sổ tiền khi chủ thiết lập tài khoản.</p>}
                            </form>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
