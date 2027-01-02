"use client";
/**
 * Dòng tiền (B242, owner 25/12/2026): money in and out of the company each day, through its bank accounts and the cash box.
 * Totals for today / this week / this month, what the company holds now, 30 days at a glance, the lines of one day with the
 * label a person picks for money out, and (SUPER_ADMIN) the warnings. Every figure is the server's; the one write is a label
 * press (and the owner's existing "Duyệt khoản này"). Nothing here guesses a label or files a line to anyone.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "@/icons";
import { authFetch, getToken } from "@/lib/auth";
import { operationalFetch, peekOperationalCache } from "@/lib/operationalCache";
import { buttonStyle, inputStyle, money, dateLabel } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  FLOW_TAGS, RANGES, SOURCE_FILTERS, TAG_FILTERS, TAG_LABELS, balanceRows, byDay, chart, dayTotals, filterLines, flowQuery, lineView, listTitle, nextTag, notSetUp,
  periodTiles, shiftDay, tagBody, tagErrorText, tagRows, tagSavedText,
  type Flow, type FlowLine, type FlowRange, type FlowTag, type SourceFilter, type TagFilter,
} from "./moneyFlowLogic";
import { moduleHref } from "./accountingTabs";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function send(path: string, body: unknown) {
  const res = await authFetch(`${API}/api/v1/accounting${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại rồi thử lại."), { code: data.code });
  return data;
}

export default function MoneyFlow() {
  const [day, setDay] = useState<string | null>(null); // null = today, as the server counts it
  const [range, setRange] = useState<FlowRange | null>(null); // B257: null = the lines of one day
  const [source, setSource] = useState<SourceFilter>("ALL");
  const [tagF, setTagF] = useState<TagFilter>("ALL");
  // B255: today's last answer shows at once when the page opens again; load() below then brings the fresh one
  const [data, setData] = useState<Flow | null>(() => peekOperationalCache<Flow>(`${API}/api/v1/accounting/flow`) ?? null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const asked = useRef(0);
  const alertsHead = useRef<HTMLHeadingElement>(null);

  // B255: an answer younger than 30 s is used as is (the menu may have read it a moment ago, lib/routeData); any accounting write
  // marks it old (lib/operationalCache), and `fresh` (Tải lại, after a press here) always asks the server
  const load = useCallback(async (d: string | null, fresh = false) => {
    const n = ++asked.current;
    setLoading(true);
    try {
      const token = getToken();
      const res = await operationalFetch(`${API}/api/v1/accounting/flow${flowQuery(range, d)}`, undefined, fresh ? 0 : 30_000);
      if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(Error(body.error || "Chưa tải được dòng tiền. Tải lại để thử lại."), { code: body.code });
      if (n === asked.current) { setData(body as Flow); setError(""); }
    } catch (e) {
      if (n === asked.current) setError(errorWithFix(e));
    } finally {
      if (n === asked.current) setLoading(false);
    }
  }, [range]);
  useEffect(() => { void load(day); }, [day, load]);

  const pick = (d: string) => { if (data && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= data.today) { setRange(null); setDay(d === data.today ? null : d); } };
  const show = (r: FlowRange | null) => { setRange(r); setDay(null); };

  async function press(l: FlowLine, label: FlowTag) {
    if (busy) return;
    const tag = nextTag(l, label);
    setBusy(l.id); setStatus(""); setError("");
    try {
      const r = await send("/flow/tag", tagBody(l, tag, crypto.randomUUID()));
      setStatus(tagSavedText(l, r.tag ?? null));
    } catch (e: any) {
      setError(errorWithFix(Object.assign(Error(tagErrorText(e?.code, e?.message)), { code: e?.code })));
    } finally {
      await load(day, true);
      setBusy(null);
    }
  }
  async function approve(id: string, amount: string, date: string) {
    if (busy) return;
    setBusy(id); setStatus(""); setError("");
    try {
      await send(`/bank/${encodeURIComponent(id)}/spend-ok`, { note: "" });
      setStatus(`Đã duyệt khoản ${money(amount)} ngày ${dateLabel(date)}. Việc này có trong nhật ký.`);
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      await load(day, true);
      setBusy(null);
      alertsHead.current?.focus(); // the line leaves the list: keep the keyboard in the warnings
    }
  }

  const c = data ? chart(data.days) : null;
  const shown = data ? filterLines(data.lines, source, tagF) : [];
  const filtered = source !== "ALL" || tagF !== "ALL";
  const totals = dayTotals(shown);
  const lineList = (ls: FlowLine[]) => (
    <ul className="acct-feed-lines">
      {ls.map((l) => {
        const v = lineView(l);
        return (
          <li key={`${l.source}-${l.id}`} className="acct-feed-line">
            <div className="acct-feed-line-head">
              <div className="min-w-0" style={{ flex: "1 1 240px" }}>
                <p className="acct-caption" style={{ margin: 0 }}>{v.when}</p>
                <p className="acct-feed-desc">{v.text}</p>
              </div>
              <p className={`acct-feed-amount acct-num${l.direction === "IN" ? " acct-feed-amount--in" : ""}`}>{v.amount}</p>
            </div>
            {v.chips.length > 0 && <div className="acct-chips">{v.chips.map((x) => <Chip key={x.text} tone={x.tone}>{x.text}</Chip>)}</div>}
            {l.canTag && (
              <div className="acct-dt-tag">
                <div className="acct-seg" role="group" aria-label={`Nhãn khoản ${v.amount}${l.time ? ` lúc ${l.time}` : ""}`}>
                  {FLOW_TAGS.map((t) => (
                    <button key={t} type="button" aria-pressed={l.tag === t} aria-disabled={busy !== null || undefined} onClick={() => void press(l, t)}>{TAG_LABELS[t]}</button>
                  ))}
                </div>
                <span className="acct-caption">{busy === l.id ? "Đang lưu…" : v.tagged ?? "Chưa gắn nhãn"}</span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="flex flex-col gap-5">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Dòng tiền</p>
          <h1 className="acct-title">Dòng tiền</h1>
          <p className="acct-lead">Tiền vào và tiền ra của công ty mỗi ngày, qua tài khoản ngân hàng và tiền mặt.</p>
        </div>
        <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => void load(day, true)} aria-label="Tải lại dòng tiền"><RefreshCw size={14} aria-hidden="true" /> Tải lại</button>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      <p role="status" className="acct-notice" hidden={!status}>{status}</p>
      {!data && !error && <StateBlock kind="loading" title="Đang tải dòng tiền…" lines={3} />}
      {data && c && (notSetUp(data) ? (
        // B257: nothing set up yet, so one card says what to do instead of a page of zeros
        <section aria-labelledby="dt-start" className="acct-card flex flex-col gap-3" style={{ borderLeft: "4px solid var(--calm-navy)" }}>
          <h2 id="dt-start" className="acct-h2">Chưa có số tiền nào để hiện</h2>
          <p className="acct-lead" style={{ margin: 0 }}>
            {data.balance.bankVisible ? "Trang này hiện số khi công ty có tài khoản ngân hàng hoặc tiền mặt trong sổ." : "Bạn chưa giữ tài khoản ngân hàng nào, và sổ tiền mặt chưa có khoản nào."}
          </p>
          <div className="flex flex-wrap gap-2">
            {data.balance.bankVisible && <Link href="/accounting/accounts" className={`${buttonStyle} acct-btn--primary`}>Kết nối ACB</Link>}
            <Link href={moduleHref("cash")} className={buttonStyle}>Thêm tiền mặt</Link>
          </div>
          <p className="acct-caption" style={{ margin: 0 }}>
            {data.balance.bankVisible
              ? "Kết nối ACB: thêm tài khoản công ty và chọn người giữ ở Thiết lập. Thêm tiền mặt: khai số tiền trong quỹ ở Thu chi."
              : "Chủ công ty thêm tài khoản ngân hàng và chọn người giữ. Khoản thu, chi tiền mặt thì ghi ở Thu chi."}
          </p>
        </section>
      ) : (
        <>
          {data.alerts && (data.alerts.big.total > 0 || data.alerts.fresh.total > 0) && (
            <section className="acct-card flex flex-col gap-3" aria-labelledby="dt-alerts" style={{ borderLeft: "4px solid var(--calm-warning-text)" }}>
              <h2 id="dt-alerts" ref={alertsHead} tabIndex={-1} className="acct-h2">Cần chủ xem</h2>
              {data.alerts.big.total > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="acct-h3 acct-danger-text">Chi lớn chưa duyệt ({data.alerts.big.total})</h3>
                  <p className="acct-caption" style={{ margin: 0 }}>Tiền ra lớn hơn {money(data.alerts.limit)} mà chưa có khoản Xin chi được duyệt cùng số tiền.</p>
                  <ul className="acct-rows">
                    {data.alerts.big.items.map((b) => (
                      <li key={b.id} className="flex flex-wrap items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="acct-strong" style={{ margin: 0 }}>−{money(b.amount)} · {dateLabel(b.date)}</p>
                          <p className="acct-caption" style={{ margin: 0 }}>{[b.text, b.account].filter(Boolean).join(" · ")}</p>
                        </div>
                        <button type="button" className={buttonStyle} style={{ minHeight: 44 }} aria-disabled={busy !== null || undefined} onClick={() => void approve(b.id, b.amount, b.date)}>
                          {busy === b.id ? "Đang ghi…" : "Duyệt khoản này"}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.alerts.fresh.total > 0 && (
                <div className="flex flex-col gap-2">
                  <h3 className="acct-h3">Người nhận lần đầu ({data.alerts.fresh.total})</h3>
                  <p className="acct-caption" style={{ margin: 0 }}>Máy so nội dung chuyển khoản với các khoản ra trước đây nên có thể nhầm. Đây chỉ là lời nhắc, không ghi gì vào sổ.</p>
                  <ul className="acct-rows">
                    {data.alerts.fresh.items.map((f) => (
                      <li key={f.id}>
                        <p className="acct-strong" style={{ margin: 0 }}>−{money(f.amount)} · {dateLabel(f.date)}{f.time ? ` ${f.time}` : ""}</p>
                        <p className="acct-caption" style={{ margin: 0 }}>{[f.text, f.account].filter(Boolean).join(" · ")}</p>
                      </li>
                    ))}
                  </ul>
                  {data.alerts.fresh.total > data.alerts.fresh.items.length && <p className="acct-caption" style={{ margin: 0 }}>Còn {data.alerts.fresh.total - data.alerts.fresh.items.length} khoản nữa trong 30 ngày qua.</p>}
                </div>
              )}
            </section>
          )}

          <section aria-labelledby="dt-sum" className="flex flex-col gap-3">
            <h2 id="dt-sum" className="acct-h2">Tổng tiền vào, tiền ra</h2>
            <div className="acct-grid-3">
              {periodTiles(data).map((t) => (
                <div key={t.key} className="acct-metric">
                  <p className="acct-metric-label" style={{ margin: 0 }}>{t.label} <span className="acct-caption">({t.range})</span></p>
                  <dl className="acct-dt-pair">
                    <div><dt>Vào</dt><dd className="acct-num acct-ok">{t.inText}</dd></div>
                    <div><dt>Ra</dt><dd className="acct-num">{t.outText}</dd></div>
                    <div><dt>Vào trừ ra</dt><dd className="acct-num">{t.netText}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="dt-have" className="acct-card flex flex-col gap-3">
            <h2 id="dt-have" className="acct-h2">Tiền đang có</h2>
            <dl className="acct-dt-have">
              {balanceRows(data).map((r) => (
                <div key={r.key}>
                  <dt className="acct-strong">{r.label}</dt>
                  <dd className="acct-num acct-dt-have-value">{r.value ?? <span className="acct-warn-text">Chưa có</span>}</dd>
                  <dd className="acct-caption">{r.note}</dd>
                </div>
              ))}
            </dl>
            {!data.balance.bankVisible && <p className="acct-caption" style={{ margin: 0 }}>Chỉ chủ công ty xem được số dư tài khoản ngân hàng.</p>}
            {data.balance.bankVisible && data.accounts === 0 && (
              <p className="acct-caption" style={{ margin: 0 }}>Chưa có tài khoản ngân hàng nào tính vào sổ công ty. <Link href="/accounting/accounts" className="acct-link">Mở Thiết lập</Link></p>
            )}
            {!data.balance.bankVisible && data.accounts === 0 && <p className="acct-caption" style={{ margin: 0 }}>Bạn chưa giữ tài khoản ngân hàng nào, nên trang chỉ có tiền mặt.</p>}
          </section>

          <section aria-labelledby="dt-30" className="acct-card flex flex-col gap-3">
            <div className="acct-card-head">
              <h2 id="dt-30" className="acct-h2">30 ngày qua</h2>
              <p className="acct-caption acct-dt-keys" style={{ margin: 0 }} aria-hidden="true">
                <span className="acct-dt-key"><i className="acct-dt-bar--in" /> Tiền vào</span>
                <span className="acct-dt-key"><i className="acct-dt-bar--out" /> Tiền ra</span>
              </p>
            </div>
            <div className="acct-dt-chart" role="img" aria-label={c.summary}>
              {c.bars.map((b) => (
                // a click on a day opens it (the same days are buttons in the table below, for the keyboard)
                <div key={b.date} className="acct-dt-day" data-picked={b.date === data.day || undefined} title={b.title} aria-hidden="true" onClick={() => pick(b.date)}>
                  <span className="acct-dt-bar acct-dt-bar--in" style={{ height: `${b.in}%` }} />
                  <span className="acct-dt-bar acct-dt-bar--out" style={{ height: `${b.out}%` }} />
                </div>
              ))}
            </div>
            {c.first && c.last && <div className="acct-dt-axis" aria-hidden="true"><span>{dateLabel(c.first)}</span><span>{dateLabel(c.last)}</span></div>}
            {c.empty && <p className="acct-caption" style={{ margin: 0 }}>30 ngày qua chưa có khoản tiền vào hay ra nào.</p>}
            <details className="acct-details">
              <summary>Xem số từng ngày</summary>
              <div className="acct-table-wrap" style={{ marginTop: 8 }}>
                <table className="acct-table">
                  <caption className="sr-only">Tiền vào, tiền ra từng ngày trong 30 ngày qua, ngày mới nhất ở trên</caption>
                  <thead><tr><th scope="col">Ngày</th><th scope="col">Vào</th><th scope="col">Ra</th></tr></thead>
                  <tbody>
                    {[...data.days].reverse().map((d) => (
                      <tr key={d.date}>
                        <th scope="row">
                          <button type="button" className="acct-link" aria-current={d.date === data.day ? "date" : undefined} onClick={() => pick(d.date)}>{dateLabel(d.date)}</button>
                        </th>
                        <td className="acct-num">{money(d.in)}</td>
                        <td className="acct-num">{money(d.out)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>

          <section aria-labelledby="dt-day" aria-busy={loading || undefined} className="flex flex-col gap-3">
            <div className="acct-card-head">
              <h2 id="dt-day" className="acct-h2">{listTitle(data)}</h2>
              <Link href={moduleHref("cash")} className={`${buttonStyle} acct-btn--sm`}>Ghi khoản tiền mặt</Link>
            </div>
            {/* B257: one list of bank and cash lines; filters only hide lines already read, they ask the server nothing */}
            <div className="acct-dt-filters">
              <div className="acct-seg" role="group" aria-label="Xem khoản của">
                {RANGES.map((r) => (
                  <button key={r.label} type="button" aria-pressed={r.key === null ? !range && !day : range === r.key} onClick={() => show(r.key)}>{r.label}</button>
                ))}
              </div>
              {data.accounts > 0 && (
                <div className="acct-seg" role="group" aria-label="Lọc theo nguồn tiền">
                  {SOURCE_FILTERS.map((s) => <button key={s.key} type="button" aria-pressed={source === s.key} onClick={() => setSource(s.key)}>{s.label}</button>)}
                </div>
              )}
              <div className="acct-seg" role="group" aria-label="Lọc theo nhãn">
                {TAG_FILTERS.map((t) => <button key={t.key} type="button" aria-pressed={tagF === t.key} onClick={() => setTagF(t.key)}>{t.label}</button>)}
              </div>
            </div>
            {!data.range && (
              <div className="acct-dt-nav">
                <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => pick(shiftDay(data.day, -1))}><ChevronLeft size={14} aria-hidden="true" /> Ngày trước</button>
                <label className="acct-caption flex items-center gap-2">
                  Chọn ngày
                  <input type="date" className={inputStyle} style={{ width: "auto" }} max={data.today} value={data.day} onChange={(e) => pick(e.target.value)} />
                </label>
                {data.day < data.today && <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => pick(shiftDay(data.day, 1))}>Ngày sau <ChevronRight size={14} aria-hidden="true" /></button>}
                {data.day < data.today && <button type="button" className={`${buttonStyle} acct-btn--sm`} onClick={() => pick(data.today)}>Về hôm nay</button>}
              </div>
            )}
            <p className="acct-caption" style={{ margin: 0 }} aria-live="polite">
              {totals.count ? `Vào ${totals.in} · Ra ${totals.out} · ${totals.count} khoản${filtered ? " khớp bộ lọc" : ""}`
                : filtered && data.lines.length ? "Không có khoản nào khớp bộ lọc."
                : data.range ? "Khoảng này chưa có khoản tiền vào hay ra nào." : "Ngày này chưa có khoản tiền vào hay ra nào."}
              {filtered && <> <button type="button" className="acct-link" onClick={() => { setSource("ALL"); setTagF("ALL"); }}>Bỏ lọc</button></>}
            </p>
            {shown.length > 0 && (data.range
              ? byDay(shown, data.today).map((g) => (
                <div key={g.date} className="flex flex-col gap-2">
                  <div className="acct-dt-group-head">
                    <h3 className="acct-h3">{g.title}</h3>
                    <p className="acct-caption">Vào {g.totals.in} · Ra {g.totals.out}</p>
                  </div>
                  {lineList(g.lines)}
                </div>
              ))
              : lineList(shown))}
          </section>

          <section aria-labelledby="dt-tags" className="acct-card flex flex-col gap-3">
            <h2 id="dt-tags" className="acct-h2">Tiền ra tháng này theo nhãn</h2>
            <dl className="acct-dt-pair" style={{ maxWidth: 480 }}>
              {tagRows(data).map((r) => <div key={r.key}><dt>{r.label}</dt><dd className="acct-num">{r.text}</dd></div>)}
            </dl>
            <p className="acct-caption" style={{ margin: 0 }}>
              Nhãn do người chọn, máy không tự đoán.{data.tags.untagged > 0 ? ` 30 ngày qua còn ${data.tags.untagged} khoản ra chưa gắn nhãn.` : ""}
            </p>
          </section>

          <p className="acct-caption" style={{ margin: 0 }}>
            Số liệu lấy từ tài khoản ngân hàng tính vào sổ công ty và sổ tiền mặt. Nộp, rút tiền mặt và chuyển giữa các tài khoản công ty không tính là vào hay ra. Khoản riêng của chủ tài khoản không hiện. Hệ thống không chuyển tiền.
          </p>
        </>
      ))}
    </div>
  );
}
