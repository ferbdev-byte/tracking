"use client";
import "./accounting.css";
import Link from "next/link";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { useSocket } from "@/components/providers/SocketProvider";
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
    [form, setForm] = useState({ account: "ACB Co-founder", openingBalance: "", openingDate: today(), note: "" });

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
  const settingsForm = (
    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <h2 className="font-bold">Số dư đầu kỳ</h2>
      <p className="text-sm text-slate-400">
        Lấy đúng số dư trên sao kê ACB vào đầu ngày đã chọn. Mọi khoản chuyển khoản từ ngày đó được cộng/trừ để ra số dư hệ thống.
      </p>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-sm">Tài khoản
          <input className={inputStyle} maxLength={80} value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} />
        </label>
        <label className="text-sm">Số dư đầu kỳ (VND)
          <input className={inputStyle} inputMode="numeric" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} placeholder="VD: 150000000" />
        </label>
        <label className="text-sm">Ngày đầu kỳ
          <input className={inputStyle} type="date" value={form.openingDate} onChange={(e) => setForm({ ...form, openingDate: e.target.value })} />
        </label>
      </div>
      <label className="block text-sm">Lý do / căn cứ
        <input className={inputStyle} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="VD: Theo sao kê ACB ngày 01/11" />
      </label>
      <div className="flex gap-2">
        <button className={primaryStyle} disabled={busy || !form.openingBalance.trim() || !form.note.trim() || !form.account.trim()} onClick={() => void saveSettings()}>Lưu số dư đầu kỳ</button>
        {data?.settings && <button className={buttonStyle} disabled={busy} onClick={() => setEditing(false)}>Hủy</button>}
      </div>
    </div>
  );

  return (
    <section className="fp-accounting fp-bank space-y-5">
      <div className="fp-bank-eyebrow">FINANCE DESK <span>•</span> SỔ QUỸ</div>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sổ quỹ <span className="fp-title-accent">{data?.settings?.account || "ACB"}</span></h1>
          <p className="text-sm text-slate-400">
            Số dư hệ thống tính từ các khoản chuyển khoản đã ghi, so với số dư kế toán nhập theo tin nhắn biến động ACB.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/accounting" className={buttonStyle}>← Không gian Kế toán</Link>
          {isSuperAdmin && data?.settings && !editing && (
            <button className={buttonStyle} onClick={() => {
              setForm({ account: data.settings!.account, openingBalance: data.settings!.openingBalance, openingDate: data.settings!.openingDate, note: "" });
              setEditing(true);
            }}>Sửa số dư đầu kỳ</button>
          )}
        </div>
      </header>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {message && <p role="status">{message}</p>}

      {data && !data.settings && (isSuperAdmin
        ? settingsForm
        : <p className="rounded-xl border border-slate-700 p-4 text-slate-300">Sổ quỹ chưa mở. SUPER_ADMIN cần đặt số dư đầu kỳ của tài khoản ACB trước.</p>)}
      {editing && settingsForm}

      {data?.settings && s && (
        <>
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-xl border border-slate-700 p-4">
              <p className="text-xs text-slate-400">Số dư hệ thống cuối kỳ</p>
              <p className="text-xl font-bold">{money(s.closingBalance)}</p>
              <p className="text-xs text-slate-500">Đầu kỳ {money(s.openingBalance)}</p>
            </div>
            <div className={`rounded-xl border p-4 ${s.lastBank && s.lastBank.diff !== "0" ? "border-red-500/60" : "border-slate-700"}`}>
              <p className="text-xs text-slate-400">Số dư ngân hàng gần nhất</p>
              <p className="text-xl font-bold">{s.lastBank ? money(s.lastBank.bank) : "—"}</p>
              <p className={`text-xs ${s.lastBank && s.lastBank.diff !== "0" ? "text-red-300" : "text-emerald-300"}`}>
                {!s.lastBank ? "Chưa có khoản nào nhập số dư NH" : s.lastBank.diff === "0" ? `Khớp hệ thống · ${dateLabel(s.lastBank.date)}` : `Lệch ${money(s.lastBank.diff)} so với hệ thống`}
              </p>
            </div>
            <div className="rounded-xl border border-slate-700 p-4">
              <p className="text-xs text-slate-400">Thu / chi trong kỳ</p>
              <p className="font-bold text-emerald-300">+{money(s.totalIn)}</p>
              <p className="font-bold text-rose-300">−{money(s.totalOut)}</p>
            </div>
            <div className={`rounded-xl border p-4 ${s.mismatchCount ? "border-red-500/60" : "border-slate-700"}`}>
              <p className="text-xs text-slate-400">Cần kiểm tra</p>
              <p className="text-xl font-bold">{s.mismatchCount} khoản lệch</p>
              <p className="text-xs text-slate-500">{s.missingBankCount} khoản trong kỳ chưa nhập số dư NH</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 p-4">
            <div className="fp-bank-filters">
              <label>Từ ngày<input type="date" className={inputStyle} value={range.from} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></label>
              <label>Đến ngày<input type="date" className={inputStyle} value={range.to} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></label>
              <button className={buttonStyle} onClick={() => setRange(currentWeek())}>Tuần này</button>
              <button className={buttonStyle} onClick={month}>Tháng này</button>
              <button className={buttonStyle} disabled={busy} onClick={() => void load()}>Tải lại</button>
              <button className={primaryStyle} disabled={busy} onClick={() => void exportExcel()}>Xuất Excel đối chiếu</button>
            </div>
            {s.totalsByCategory.length > 0 && (
              <p className="mt-3 text-sm text-slate-400">
                {s.totalsByCategory.map((c) => `${c.direction === "IN" ? "Thu" : "Chi"} · ${c.category}: ${money(c.total)}`).join("  •  ")}
              </p>
            )}
          </div>

          <div className="fp-transactions overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>{["Ngày / mã", "Hồ sơ", "Thu / chi", "Số dư hệ thống", "Số dư ngân hàng", "Đối chiếu"].map((h) => <th key={h} className="p-3 text-left">{h}</th>)}</tr>
              </thead>
              <tbody>
                {[...data.rows].reverse().map((r) => (
                  <tr key={r.id} className={`border-t border-slate-700 ${r.reversed ? "opacity-50" : r.isMatched === false ? "bg-red-500/10" : ""}`}>
                    <td className="p-3">{dateLabel(r.date)}<br /><span className="text-slate-400">{r.reference}</span></td>
                    <td className="p-3">{r.title}<br /><span className="text-slate-400">{r.category} · {r.party} · {r.actorName}</span></td>
                    <td className={`p-3 font-semibold ${r.reversed ? "line-through" : ""} ${r.direction === "IN" ? "text-emerald-300" : "text-rose-300"}`}>{r.direction === "IN" ? "+" : "−"}{money(r.amount)}</td>
                    <td className="p-3">{r.balanceAfter ? money(r.balanceAfter) : "—"}</td>
                    <td className="p-3">{r.bankBalanceAfter ? money(r.bankBalanceAfter) : "—"}</td>
                    <td className="p-3">
                      {r.reversed ? "Đã đảo · không tính" : r.isMatched === true ? <span className="text-emerald-300">Khớp</span> : r.isMatched === false ? <span className="font-semibold text-red-300">Lệch {money(r.mismatchAmount!)}</span> : <span className="text-slate-400">Chưa nhập số dư</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.rows.length && <p className="p-5 text-slate-400">Chưa có khoản chuyển khoản nào trong kỳ.</p>}
          </div>
        </>
      )}
    </section>
  );
}
