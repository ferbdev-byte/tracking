"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { AlertTriangle, ArrowLeftRight, Landmark, Scale } from "lucide-react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { useSocket } from "@/components/providers/SocketProvider";
import { StateBlock } from "../calm/StateBlock";
import "../calm/accent";
import {
  Cashbook as Data,
  currentWeek,
  dateLabel,
  money,
  today,
  inputStyle,
  buttonStyle,
  primaryStyle,
} from "./types";
import { downloadCashbookExcel } from "./cashbookExport";
import { groupSigned, signedDigits } from "./entryForm";
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const subscribeNever = () => () => {};

async function request(path: string, init: RequestInit = {}) {
  const token = getToken();
  const response = await authFetch(`${API}/api/v1/accounting/cashbook${path}`, init);
  if (getToken() !== token) throw Error("Tài khoản đã đổi. Mở lại màn hình.");
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Không tải được sổ quỹ.");
  return data;
}

/** Sổ quỹ ACB (bản 02/11, giao diện Calm): mỗi khoản chuyển khoản so với số dư ACB theo tin nhắn biến động. */
export default function Cashbook() {
  const { socket } = useSocket();
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const isSuperAdmin = hydrated && getUserInfo()?.role === "SUPER_ADMIN";
  const [range, setRange] = useState(currentWeek),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState(false),
    [form, setForm] = useState({ account: "ACB LÊ THANH DUY", openingBalance: "", openingDate: today(), note: "" });

  const load = useCallback(
    () =>
      request(`?from=${range.from}&to=${range.to}`).then(
        (result) => {
          setError("");
          setData(result);
        },
        (e) => setError(e instanceof Error ? e.message : "Không tải được sổ quỹ."),
      ),
    [range],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Có khoản ghi mới ở máy khác: tải lại ngay để Super Admin xem số dư mới.
  useEffect(() => {
    if (!socket) return;
    const refresh = () => void load();
    socket.on("accounting_activity", refresh);
    return () => {
      socket.off("accounting_activity", refresh);
    };
  }, [socket, load]);

  function month() {
    const now = today();
    const last = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)), 0));
    setRange({ from: now.slice(0, 8) + "01", to: last.toISOString().slice(0, 10) });
  }

  async function saveSettings() {
    setBusy(true);
    setError("");
    try {
      await request("/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, openingBalance: form.openingBalance.replace(/[.,\s]/g, "") }),
      });
      setEditing(false);
      setMessage("Đã lưu số dư đầu kỳ. Số dư các dòng được tính lại.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được.");
    } finally {
      setBusy(false);
    }
  }

  async function exportExcel() {
    if (!data?.summary) return;
    setBusy(true);
    try {
      await downloadCashbookExcel(data, range);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xuất được Excel.");
    } finally {
      setBusy(false);
    }
  }

  const s = data?.summary;
  const bankOff = !!(s?.lastBank && s.lastBank.diff !== "0");
  const settingsForm = (
    <section className="acct-card" aria-labelledby="cb-settings-title">
      <h2 id="cb-settings-title" className="acct-h3">Số dư đầu kỳ</h2>
      <p className="acct-caption">
        Nhập đúng số dư trên sao kê ACB tại ngày đầu kỳ. Mọi số dư hệ thống phía dưới được tính từ con số này.
      </p>
      <div className="acct-grid-3" style={{ marginTop: 12 }}>
        <label className="acct-field">
          <span className="acct-label">Tài khoản</span>
          <input className={inputStyle} maxLength={80} value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} />
        </label>
        <label className="acct-field">
          <span className="acct-label">Số dư đầu kỳ (VND)</span>
          <input className={inputStyle} inputMode="numeric" autoComplete="off" value={groupSigned(form.openingBalance)} onChange={(e) => setForm({ ...form, openingBalance: signedDigits(e.target.value).slice(0, 13) })} placeholder="VD: 150.000.000" />
          <span className="acct-caption">Chỉ cần gõ số, dấu chấm tự thêm. Số âm nếu tài khoản thấu chi.</span>
        </label>
        <label className="acct-field">
          <span className="acct-label">Ngày đầu kỳ</span>
          <input className={inputStyle} type="date" value={form.openingDate} onChange={(e) => setForm({ ...form, openingDate: e.target.value })} />
        </label>
      </div>
      <label className="acct-field" style={{ marginTop: 12 }}>
        <span className="acct-label">Lý do / căn cứ</span>
        <input className={inputStyle} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="VD: Theo sao kê ACB ngày 01/11" />
      </label>
      <div className="acct-actions" style={{ marginTop: 12 }}>
        <button type="button" className={primaryStyle} disabled={busy || !form.openingBalance.trim() || !form.note.trim() || !form.account.trim()} onClick={() => void saveSettings()}>
          Lưu số dư đầu kỳ
        </button>
        {data?.settings && (
          <button type="button" className={buttonStyle} disabled={busy} onClick={() => setEditing(false)}>
            Hủy
          </button>
        )}
      </div>
    </section>
  );

  return (
    <section className="flex flex-col gap-4" aria-labelledby="cb-title">
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Sổ quỹ</p>
          <h1 id="cb-title" className="acct-title">Sổ quỹ {data?.settings?.account || "ACB"}</h1>
          <p className="acct-lead">
            Mỗi khoản thu/chi chuyển khoản phải khớp với biến động số dư ACB. Số dư hệ thống tính từ các khoản đã ghi; số dư ACB do kế toán nhập theo tin nhắn biến động hoặc đọc từ ảnh chuyển khoản.
          </p>
        </div>
        <div className="acct-actions">
          <Link href="/accounting" className={buttonStyle}>Hồ sơ thu/chi</Link>
          {isSuperAdmin && data?.settings && !editing && (
            <button
              type="button"
              className={buttonStyle}
              onClick={() => {
                setForm({ account: data.settings!.account, openingBalance: data.settings!.openingBalance, openingDate: data.settings!.openingDate, note: "" });
                setEditing(true);
              }}
            >
              Sửa số dư đầu kỳ
            </button>
          )}
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {message && <p role="status" className="acct-notice">{message}</p>}
      {!data && !error && <StateBlock kind="loading" title="Đang tải sổ quỹ…" />}

      {data && !data.settings && (isSuperAdmin
        ? settingsForm
        : <StateBlock kind="empty" title="Sổ quỹ chưa mở" message="SUPER_ADMIN cần đặt số dư đầu kỳ của tài khoản ACB trước." />)}
      {editing && settingsForm}

      {data?.settings && s && (
        <>
          <div className="acct-metrics">
            <div className="acct-metric calm-acc calm-acc-tile" data-accent="blue">
              <span className="calm-acc-icon" aria-hidden="true"><Landmark size={18} /></span>
              <p className="acct-metric-label" style={{ margin: 0 }}>Số dư hệ thống cuối kỳ</p>
              <p className="acct-metric-value calm-acc-value" style={{ margin: "4px 0 0", fontSize: 18 }}>{money(s.closingBalance)}</p>
              <p className="acct-metric-note" style={{ margin: "4px 0 0" }}>Đầu kỳ {money(s.openingBalance)}</p>
            </div>
            <div className="acct-metric calm-acc calm-acc-tile" data-accent={bankOff ? "red" : "green"}>
              <span className="calm-acc-icon" aria-hidden="true"><Scale size={18} /></span>
              <p className="acct-metric-label" style={{ margin: 0 }}>Số dư ACB gần nhất</p>
              <p className="acct-metric-value calm-acc-value" style={{ margin: "4px 0 0", fontSize: 18 }}>{s.lastBank ? money(s.lastBank.bank) : "—"}</p>
              <p className="acct-metric-note calm-acc-value" style={{ margin: "4px 0 0" }}>
                {!s.lastBank
                  ? "Chưa có số dư ACB nào"
                  : bankOff
                    ? `Lệch ${money(s.lastBank.diff)} so với hệ thống`
                    : `Khớp hệ thống · ${dateLabel(s.lastBank.date)}`}
              </p>
            </div>
            <div className="acct-metric calm-acc calm-acc-tile" data-accent="teal">
              <span className="calm-acc-icon" aria-hidden="true"><ArrowLeftRight size={18} /></span>
              <p className="acct-metric-label" style={{ margin: 0 }}>Thu / chi trong kỳ</p>
              <p className="acct-metric-value" style={{ margin: "4px 0 0", color: "#0F6B45" }}>+{money(s.totalIn)}</p>
              <p className="acct-metric-value" style={{ margin: "2px 0 0", color: "#B42318" }}>−{money(s.totalOut)}</p>
            </div>
            <div className="acct-metric calm-acc calm-acc-tile" data-accent={s.mismatchCount ? "red" : s.missingBankCount ? "amber" : "green"}>
              <span className="calm-acc-icon" aria-hidden="true"><AlertTriangle size={18} /></span>
              <p className="acct-metric-label" style={{ margin: 0 }}>Cần kiểm tra</p>
              <p className="acct-metric-value calm-acc-value" style={{ margin: "4px 0 0", fontSize: 18 }}>{s.mismatchCount} khoản lệch</p>
              <p className="acct-metric-note" style={{ margin: "4px 0 0" }}>{s.missingBankCount} khoản trong kỳ chưa nhập số dư ACB</p>
            </div>
          </div>

          <section className="acct-card" aria-label="Khoảng ngày">
            <div className="acct-actions" style={{ alignItems: "end" }}>
              <label className="acct-field">
                <span className="acct-label">Từ ngày</span>
                <input type="date" className={inputStyle} value={range.from} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} />
              </label>
              <label className="acct-field">
                <span className="acct-label">Đến ngày</span>
                <input type="date" className={inputStyle} value={range.to} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} />
              </label>
              <button type="button" className={buttonStyle} onClick={() => setRange(currentWeek())}>Tuần này</button>
              <button type="button" className={buttonStyle} onClick={month}>Tháng này</button>
              <button type="button" className={buttonStyle} disabled={busy} onClick={() => void load()}>Tải lại</button>
              <button type="button" className={primaryStyle} disabled={busy} onClick={() => void exportExcel()}>Xuất Excel đối chiếu</button>
            </div>
            {s.totalsByCategory.length > 0 && (
              <p className="acct-caption" style={{ marginTop: 10 }}>
                {s.totalsByCategory.map((c) => `${c.direction === "IN" ? "Thu" : "Chi"} · ${c.category}: ${money(c.total)}`).join("  •  ")}
              </p>
            )}
          </section>

          <section className="acct-card acct-card--flat" aria-label="Các khoản chuyển khoản">
            <div className="acct-table-wrap">
              <table className="acct-table">
                <thead>
                  <tr>
                    <th>Ngày / mã</th>
                    <th>Hồ sơ</th>
                    <th className="acct-td-num">Thu / chi</th>
                    <th className="acct-td-num">Số dư hệ thống</th>
                    <th className="acct-td-num">Số dư ACB</th>
                    <th>Đối chiếu</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.rows].reverse().map((r) => (
                    <tr key={r.id} style={r.reversed ? { opacity: 0.5 } : r.isMatched === false ? { background: "#FEE4E2" } : undefined}>
                      <td>{dateLabel(r.date)}<br /><span className="acct-caption">{r.reference}</span></td>
                      <td>{r.title}<br /><span className="acct-caption">{r.category} · {r.party} · {r.actorName}</span></td>
                      <td className="acct-td-num acct-strong" style={{ color: r.direction === "IN" ? "#0F6B45" : "#B42318", textDecoration: r.reversed ? "line-through" : undefined }}>
                        {r.direction === "IN" ? "+" : "−"}{money(r.amount)}
                      </td>
                      <td className="acct-td-num">{r.balanceAfter ? money(r.balanceAfter) : "—"}</td>
                      <td className="acct-td-num">{r.bankBalanceAfter ? money(r.bankBalanceAfter) : "—"}</td>
                      <td>
                        {r.reversed ? (
                          "Đã đảo · không tính"
                        ) : r.isMatched === true ? (
                          <span className="acct-strong" style={{ color: "#0F6B45" }}>Khớp</span>
                        ) : r.isMatched === false ? (
                          <span className="acct-strong acct-danger-text">Lệch {money(r.mismatchAmount!)}</span>
                        ) : (
                          <span className="acct-caption">Chưa nhập số dư</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.rows.length && <StateBlock kind="empty" title="Chưa có khoản chuyển khoản nào trong kỳ." />}
          </section>
        </>
      )}
    </section>
  );
}
