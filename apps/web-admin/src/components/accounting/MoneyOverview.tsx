"use client";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { authFetch, getToken } from "@/lib/auth";
import { money, dateLabel, today } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import { useFunder, fundedTitle, funderLabel, funderHint } from "./funderName";
import { NO_BANK_ACCOUNT, NO_BANK_ACCOUNT_HELP } from "./paymentAccount";
import { Metrics, figure, checkView, asOfText, groupRows, dayView, rangeFrom, statusView, transactionRows, sourceText, basisOf } from "./moneyLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Choice = "D" | "MONTH" | "LAST30";
const CHOICES: [Choice, string][] = [["D", "Từ ngày chuyển đổi"], ["MONTH", "Tháng này"], ["LAST30", "30 ngày"]];

async function load(query: string): Promise<Metrics> {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/bank-integration/metrics${query}`);
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa tải được số liệu. Tải lại để kiểm tra."), { code: data.code });
  return data as Metrics;
}

/** S3 split in words: refunds of advances are money coming back, not revenue (the books are unchanged). */
function backNote(s3: string | null, refunds: bigint): string | undefined {
  if (s3 === null || BigInt(s3) <= BigInt(0)) return undefined;
  const other = BigInt(s3) - refunds;
  const parts = [refunds > BigInt(0) ? `Thu hồi tạm ứng ${money(refunds.toString())}` : "", other > BigInt(0) ? `Doanh thu và khoản thu khác ${money(other.toString())}` : ""].filter(Boolean);
  return parts.join(" · ");
}

/** One figure tile: the number (the internal code, e.g. S4, stays in data-code for tracing; people read plain words), or — when it cannot be computed — the reason, never a guessed number. */
const Tile = ({ label, code, value, reason, note, accent }: { label: string; code: string; value: string | null; reason: string | null; note?: React.ReactNode; accent?: boolean }) => (
  <div className={`acct-metric${accent ? " acct-metric--accent" : ""}`} data-code={code}>
    <p className="acct-metric-label">{label}</p>
    {value !== null ? <p className="acct-metric-value acct-num">{value}</p> : <p className="acct-metric-value acct-warn-text" style={{ fontSize: 18 }}>Chưa tính được</p>}
    {reason && <p className="acct-metric-note">{reason}</p>}
    {note && <p className="acct-metric-note">{note}</p>}
  </div>
);

/**
 * "Tiền & đối soát" (spec 34 §8): where the money came from, what the company still holds, what left, and whether the bank agrees.
 * Every number comes from the single metrics source. Read-only: nothing on this block writes anything.
 */
export default function MoneyOverview() {
  const [m, setM] = useState<Metrics | null>(null);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<Choice>("D");
  const [open, setOpen] = useState<string | null>(null);
  const giver = useFunder();
  const opening = m?.accounts.map((a) => a.account.openingDate).filter(Boolean).sort()[0] ?? null;

  const refresh = useCallback(async () => {
    try {
      const from = rangeFrom(choice, today(), opening);
      const data = await load(from ? `?from=${from}&to=${today()}` : "");
      setM(data); setError("");
      setOpen((o) => o ?? data.accounts[0]?.history[0]?.date ?? null);
    } catch (e) { setError(errorWithFix(e)); }
  }, [choice, opening]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 30_000);
    return () => clearInterval(timer);
  }, [refresh]);

  if (error && !m) return <p role="alert" className="acct-alert">{error}</p>;
  if (!m) return <StateBlock kind="loading" title="Đang tính số liệu tiền…" lines={4} />;
  if (!m.hasCompanyAccount) return (
    <section className="acct-card" aria-labelledby="money-none">
      <h2 id="money-none" className="acct-h2">{NO_BANK_ACCOUNT}</h2>
      <p className="acct-caption mt-1">{NO_BANK_ACCOUNT_HELP}</p>
      <p className="acct-caption mt-1">Chủ khai báo tài khoản ACB của kế toán là “Tài khoản cá nhân kế toán · dùng thu/chi hộ công ty”, kèm số dư đầu ngày D, phần tiền công ty trong số dư đó và ngày D. Sau đó các số tiền đã cấp, đã chi và đang quản lý mới tính được.</p>
      <Link href="/accounting/accounts" className="acct-btn mt-2">Mở Thiết lập › Tài khoản</Link>
    </section>
  );

  const acc = m.accounts[0];
  const funder = m.funders[0];
  const s2 = figure(m.s2.amount, m.s2.blockers);
  const s4 = figure(m.s4.amount, m.s4.blockers);
  const s5 = figure(m.s5.amount, undefined, m.s5.reason ?? "Chưa có số dư");
  const check = checkView(m);
  const rows = groupRows(m);
  const backTotal = m.s2.groups.reduce((n, g) => n + BigInt(g.back), BigInt(0));
  const status = statusView(m);
  const txRows = transactionRows(m);
  const anomalies = m.anomalies ?? [];
  const certain = m.s4.amount === null && m.s4.certainThrough && m.s4.certainAmount
    ? <>Đến hết {dateLabel(m.s4.certainThrough)} (đủ dữ liệu): <span className="acct-num">{money(m.s4.certainAmount)}</span></> : null;

  return (
    <div className="flex flex-col gap-4">
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <div className="acct-card-head" style={{ marginBottom: 0, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 className="acct-h2">Tiền đi từ đâu đến đâu</h2>
          <p className="acct-caption">
            {acc ? `${acc.account.name}${acc.account.last4 ? ` …${acc.account.last4}` : ""}` : ""}
            {opening ? ` · từ ngày chuyển đổi ${dateLabel(opening)}` : " · chưa có ngày chuyển đổi"} · {asOfText(m)}
            {acc?.account.lastImportAt ? ` · nhập lần cuối ${new Date(acc.account.lastImportAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}` : ""}
          </p>
        </div>
        <div className="acct-seg" role="group" aria-label="Kỳ của số tiền đã cấp và đã chi">
          {CHOICES.map(([k, label]) => <button key={k} type="button" aria-pressed={choice === k} onClick={() => setChoice(k)}>{label}</button>)}
        </div>
      </div>

      {!m.status && <p role="status" className="acct-warn-text text-xs">Máy chủ chưa cập nhật phiên bản đối soát mới: chưa có trạng thái, nguồn số dư và cảnh báo. Số liệu dưới đây hiển thị theo cách cũ.</p>}
      {status && (
        <section className="acct-card" aria-labelledby="money-status">
          <div className="acct-card-head" style={{ marginBottom: 4 }}><h2 id="money-status" className="acct-h2">Tình trạng đối soát</h2><Chip tone={status.tone}>{status.text}</Chip></div>
          <p className="acct-caption">{status.help}{m.dataThrough?.latestLineDate ? ` Dữ liệu sao kê đến hết ngày ${dateLabel(m.dataThrough.latestLineDate)}.` : " Chưa có dữ liệu sao kê."}</p>
          {anomalies.length > 0 && (
            <div className="mt-2" role="alert">
              <h3 className="acct-h3">Khoản cần kiểm tra ({anomalies.length})</h3>
              <ul className="mt-1 list-disc pl-5 text-sm">{anomalies.map((a, i) => <li key={`${a.code}-${i}`}>{a.message}</li>)}</ul>
              <p className="acct-muted mt-1 text-xs">Đây là cảnh báo để xác minh, không tự tạo công nợ và không kết luận dùng sai tiền. Sửa phân loại nếu nhầm; mọi lần sửa đều được ghi lại.</p>
            </div>
          )}
        </section>
      )}

      <section className="acct-card acct-flow" aria-label="Sơ đồ dòng tiền">
        <div className="acct-flow-node">
          <p className="acct-caption">Người cấp tiền{funder?.last4 ? ` · …${funder.last4}` : ""}</p>
          <p className="acct-strong">{funderLabel(giver)}</p>
          <p className="acct-caption">Đã cấp trong kỳ</p>
          <p className="acct-flow-amount acct-num">{money(m.s1.amount)}</p>
        </div>
        <div className="acct-flow-arrow" aria-hidden="true"><span className="acct-caption">tiền cấp</span><span className="acct-flow-line" /><span className="acct-caption">{m.s1.lines} lần</span></div>
        <div className="acct-flow-node acct-flow-node--mid">
          <p className="acct-caption">Tài khoản kế toán{acc?.account.last4 ? ` · …${acc.account.last4}` : ""}</p>
          <p className="acct-strong">Đang giữ cho công ty</p>
          <p className="acct-flow-amount acct-num acct-navy">{s4.value ?? "chưa tính được"}</p>
          <p className="acct-caption">{basisOf(m) === "BANK_CONNECTION" ? "Ngân hàng báo" : "Số dư theo file sao kê"} {s5.value ?? "—"}{m.s6.amount !== null ? ` · trong đó tiền riêng ${money(m.s6.amount)}` : ""}</p>
        </div>
        <div className="acct-flow-arrow" aria-hidden="true"><span className="acct-caption">chi cho công ty</span><span className="acct-flow-line" /><span className="acct-caption">{m.s2.lines === undefined ? "chưa đủ dữ liệu" : `${m.s2.lines} khoản`}</span></div>
        <div className="acct-flow-node">
          <p className="acct-caption">Chi cho công ty</p>
          <p className="acct-strong">Tiền đã chi ra</p>
          <p className="acct-flow-amount acct-num">{s2.value ?? "chưa tính được"}</p>
          {backTotal > BigInt(0) && <p className="acct-caption">Thu hồi tạm ứng {money(backTotal.toString())} (không phải doanh thu)</p>}
        </div>
      </section>

      <div className="acct-metrics" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <Tile label={fundedTitle(giver)} code="S1" value={money(m.s1.amount)} reason={funderHint(giver)}
          note={m.s1.pending.count ? `${m.s1.pending.count} khoản (${money(m.s1.pending.amount)}) đang chờ xác nhận, chưa cộng` : `${m.s1.lines} khoản · không tính là doanh thu`} />
        <Tile label="Tiền đã chi" code="S2" value={s2.value} reason={s2.reason}
          note={backNote(m.s3.amount, backTotal)} />
        <Tile label="Tiền công ty còn lại" code="S4" value={s4.value} reason={s4.reason} accent
          note={certain ?? (m.s4.amount !== null && m.s4.asOf && !(m.s11.amount !== null && m.s10.count) ? `Tính đến giao dịch cuối cùng đã nhập (ngày ${dateLabel(m.s4.asOf)}) · nguồn: số dư đầu ngày D + giao dịch sao kê đã nhập` : undefined) ?? (m.s11.amount !== null && m.s10.count ? <>Dự kiến còn <span className="acct-num">{money(m.s11.amount)}</span> sau {m.s10.count} khoản đã ghi chưa lên sao kê</> : undefined)} />
        <Tile label={basisOf(m) === "BANK_CONNECTION" ? "Số dư ngân hàng" : "Số dư theo sao kê"} code="S5" value={s5.value} reason={s5.value === null ? s5.reason : null}
          note={m.s5.at ? `${sourceText(m)} Gồm cả tiền riêng.` : undefined} />
      </div>

      <section className="acct-card" aria-labelledby="money-check">
        <div className="acct-card-head"><h2 id="money-check" className="acct-h2" data-code="S7">Đối soát số dư</h2><span className="acct-caption">Số dư ngân hàng (theo nguồn ghi bên dưới) phải bằng tiền công ty cộng tiền riêng</span></div>
        <div className={`acct-eq acct-eq--${check.tone}`} role="status">
          <span className="acct-num">{s5.value ?? "?"}</span><span>=</span><span className="acct-num">{s4.value ?? "?"}</span><span>công ty +</span>
          <span className="acct-num">{m.s6.amount !== null ? money(m.s6.amount) : "?"}</span><span>riêng</span>
          <span style={{ flex: 1 }} /><strong>{check.text}</strong>
        </div>
        <p className="acct-caption mt-2">{check.detail}</p>
        {m.s6.amount !== null && m.s6.asOf && <p className="acct-caption mt-1">Tiền riêng tính đến giao dịch cuối cùng đã nhập (ngày {dateLabel(m.s6.asOf)}): số dư riêng đầu ngày D cộng các khoản riêng đã phân loại.{m.s7.asOf ? ` Chênh lệch so tại giao dịch cuối cùng có số dư (ngày ${dateLabel(m.s7.asOf)}).` : ""}</p>}
        {m.s7.balanceGaps > 0 && <p role="alert" className="acct-warn-text mt-1 text-sm">Số dư từng dòng không liền mạch ở {m.s7.balanceGaps} chỗ: sao kê có thể thiếu giao dịch hoặc thừa giao dịch. Kiểm tra trước khi tin vào kết quả khớp.</p>}
        {m.s4.blockers.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-sm">
            {m.s4.blockers.map((b) => <li key={b.code}>{b.message}{b.code === "LINES_UNEXPLAINED" && <> <Link href="/accounting/worklist" className="acct-link">Phân loại ngay</Link></>}{b.code === "NO_OPENING" && <> <Link href="/accounting/accounts" className="acct-link">Mở Thiết lập</Link></>}</li>)}
          </ul>
        )}
        <p className="acct-muted mt-2 text-xs">Tiền riêng chỉ hiện tổng. Chi tiết giao dịch riêng của kế toán không hiện ở đây.</p>
        {m.personal && (
          <p className="acct-caption mt-1">Khoản riêng của chủ tài khoản trong kỳ: {m.personal.lines} giao dịch · vào <span className="acct-num">{money(m.personal.in)}</span> · ra <span className="acct-num">{money(m.personal.out)}</span>. {m.personal.note}</p>
        )}
      </section>

      {m.transactionCheck && (
        <section className="acct-card" aria-labelledby="money-tx">
          <div className="acct-card-head"><h2 id="money-tx" className="acct-h2">Đối soát giao dịch với hồ sơ</h2><Chip tone={m.transactionCheck.open ? "warn" : "ok"}>{m.transactionCheck.open ? `Còn ${m.transactionCheck.open} việc` : "Đủ"}</Chip></div>
          <p className="acct-caption">Tách riêng với đối soát số dư: số dư có thể khớp trong khi vẫn còn giao dịch chưa ghép hồ sơ. Khoản riêng không cần ghép; hoàn ứng chỉ ghép với khoản hoàn ứng đã ghi.</p>
          <ul className="acct-list mt-2 text-sm">
            {txRows.map((r) => <li key={r.label}>{r.label}: <strong className="acct-num">{r.count}</strong>{r.count > 0 && <> · <Link href={r.href} className="acct-link">Xử lý</Link></>}</li>)}
          </ul>
        </section>
      )}

      <div className="acct-grid-2">
        <section className="acct-card" aria-labelledby="money-groups">
          <div className="acct-card-head"><h2 id="money-groups" className="acct-h2">Tiền đã chi theo nhóm</h2></div>
          <p className="acct-caption">Tiền thật qua ngân hàng trong kỳ. Quyết toán tạm ứng không tạo dòng tiền.</p>
          {rows.length === 0 ? <div className="mt-2"><StateBlock kind="empty" title="Chưa có khoản chi" message="Chưa có khoản tiền ra nào được phân loại trong kỳ." /></div> : (
            <div className="acct-table-wrap mt-2"><table className="acct-table">
              <thead><tr><th>Nhóm</th><th className="acct-td-num">Tiền ra</th><th className="acct-td-num">Thu hồi tạm ứng</th><th className="acct-td-num">Số khoản</th></tr></thead>
              <tbody>
                {rows.map((r) => <tr key={r.label}><td>{r.label}</td><td className="acct-td-num acct-num">{r.out}</td><td className="acct-td-num acct-num">{r.back ?? "—"}</td><td className="acct-td-num">{r.lines}</td></tr>)}
                <tr><td className="acct-strong">Cộng</td><td className="acct-td-num acct-num acct-strong">{s2.value ?? "chưa tính được"}</td><td className="acct-td-num acct-num">{backTotal > BigInt(0) ? money(backTotal.toString()) : "—"}</td><td /></tr>
              </tbody>
            </table></div>
          )}
        </section>
        <section className="acct-card" aria-labelledby="money-cost">
          <div className="acct-card-head"><h2 id="money-cost" className="acct-h2" data-code="S8">Chi phí cuối cùng</h2></div>
          <p className="acct-metric-value acct-num">{money(m.s8.amount)}</p>
          <p className="acct-caption">{m.s8.note}</p>
          {BigInt(m.s8.settledAdvances) > BigInt(0) && <p className="acct-caption mt-1">Trong đó tạm ứng đã quyết toán bằng chứng từ: <span className="acct-num">{money(m.s8.settledAdvances)}</span></p>}
          <h3 className="acct-h3 mt-3" data-code="S9">Tiền tạm ứng chưa quyết toán: <span className="acct-num">{money(m.s9.amount)}</span></h3>
          {m.s9.people.length > 0 && <ul className="acct-list mt-1 text-sm">{m.s9.people.map((p) => <li key={p.id}>{p.who} · <span className="acct-num">{money(p.outstanding)}</span> · từ {dateLabel(p.since)}</li>)}</ul>}
          {BigInt(m.s9.notBooked) > BigInt(0) && <p className="acct-warn-text text-xs mt-1">{money(m.s9.notBooked)} tạm ứng đã chi trên sao kê nhưng chưa lập hồ sơ.</p>}
          {m.s10.count > 0 && (
            <>
              <h3 className="acct-h3 mt-3" data-code="S10">Đã ghi nhưng chưa thấy trên sao kê</h3>
              <p className="acct-caption">{m.s10.count} khoản · ra {money(m.s10.out)} · vào {money(m.s10.in)}{m.s10.withoutAccount ? ` · ${m.s10.withoutAccount} khoản chưa gắn tài khoản` : ""}</p>
            </>
          )}
        </section>
      </div>

      {acc && (
        <section className="acct-card" aria-labelledby="money-history">
          <div className="acct-card-head"><h2 id="money-history" className="acct-h2">Lịch sử đối soát theo ngày</h2><span className="acct-caption">Bấm một ngày để xem các giao dịch</span></div>
          {acc.history.length === 0 ? <StateBlock kind="empty" title="Chưa có sao kê" message="Chưa có dòng sao kê nào từ ngày chuyển đổi." /> : (
            <div className="acct-table-wrap"><table className="acct-table">
              <thead><tr><th>Ngày</th><th className="acct-td-num">Dòng</th><th>Phân loại</th><th>Ghép / ghi sổ</th><th className="acct-td-num">Ngân hàng cuối ngày</th><th className="acct-td-num">Tiền công ty</th><th className="acct-td-num">Chênh lệch</th></tr></thead>
              <tbody>
                {acc.history.map((d) => {
                  const v = dayView(d);
                  const expanded = open === d.date;
                  return (
                    <React.Fragment key={d.date}>
                      <tr>
                        <td><button type="button" className="acct-link" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : d.date)}>{v.date}</button>{v.gap && <> <Chip tone="danger">số dư đứt</Chip></>}</td>
                        <td className="acct-td-num">{d.lines}</td>
                        <td><Chip tone={v.classified.tone}>{v.classified.text}</Chip></td>
                        <td><Chip tone={v.matched.tone}>{v.matched.text}</Chip></td>
                        <td className="acct-td-num acct-num">{v.bank}</td>
                        <td className="acct-td-num acct-num">{v.company}</td>
                        <td className="acct-td-num"><Chip tone={v.difference.tone}>{v.difference.text}</Chip></td>
                      </tr>
                      {expanded && d.items.map((x) => (
                        <tr key={x.id} className="acct-subrow">
                          <td /><td className="acct-td-num acct-num">{x.direction === "IN" ? "+" : "−"}{money(x.amount)}</td>
                          <td colSpan={2}>{x.label}{x.matched ? " · đã ghép" : ""}</td>
                          <td colSpan={3} className="acct-caption">{x.masked ? <em>{x.description}</em> : x.description ?? (x.classification === "PERSONAL" ? "Không tính vào tiền công ty" : "")}</td>
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table></div>
          )}
          {acc.history.some((d) => d.difference !== null && BigInt(d.difference) !== BigInt(0)) && <p className="acct-warn-text text-xs mt-2">Ngày có chênh lệch khác 0: kiểm tra xem sao kê có thiếu giao dịch không (ví dụ phí SMS) rồi nhập bổ sung.</p>}
        </section>
      )}
      <p className="acct-muted text-xs">Mọi số trên trang này lấy từ một nguồn tính duy nhất. Số nào chưa đủ dữ liệu sẽ ghi lý do thay vì đoán.</p>
    </div>
  );
}
