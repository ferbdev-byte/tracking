"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Cloud, HardDrive } from "lucide-react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { buttonStyle, primaryStyle, dangerStyle } from "./types";
import { Chip } from "../calm/Chip";
import { StateBlock } from "../calm/StateBlock";
import {
  callbackMessage, connectErrorText, countsText, dateTimeLabel, migrateDone, migrateText, setupText, whereText, withoutCallback,
  ROOT_FOLDER, type StorageStatus,
} from "./driveStorageLogic";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function call<T = unknown>(path: string, post = false): Promise<T> {
  const token = getToken();
  const res = await authFetch(`${API}/api/v1/accounting${path}`, post ? { method: "POST", body: "{}" } : {});
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code as string | undefined });
  return data as T;
}

/**
 * Thiết lập › Lưu trữ chứng từ (owner 09/11/2026): the SUPER_ADMIN connects the company's Google Drive once; new documents then
 * go there by themselves (folder per year and month). Old files move with one button. Disconnecting keeps files already on Drive.
 */
export default function DriveStorage() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"" | "connect" | "migrate" | "disconnect">("");
  const [confirmOff, setConfirmOff] = useState(false);

  const load = useCallback(async () => {
    try { setStatus(await call<StorageStatus>("/storage")); }
    catch (e) { setError(e instanceof Error ? e.message : "Chưa tải được phần lưu trữ."); setStatus((s) => s ?? { configured: false, connection: null, counts: { drive: 0, database: 0 } }); }
  }, []);
  useEffect(() => {
    if (getUserInfo()?.role !== "SUPER_ADMIN") return;
    // back from Google: show its answer once, then drop it from the address
    const back = callbackMessage(window.location.search);
    if (back) {
      if (back.ok) setNotice(back.text); else setError(back.text);
      window.history.replaceState(null, "", withoutCallback(window.location.pathname, window.location.search, window.location.hash));
    }
    void load().then(() => { if (window.location.hash === "#luu-tru") document.getElementById("luu-tru")?.scrollIntoView(); });
  }, [load]);

  async function connect() {
    if (busy) return;
    setBusy("connect"); setError(""); setNotice("");
    try {
      const { url } = await call<{ url: string }>("/storage/google/start", true);
      window.location.assign(url); // Google's sign-in page; it sends the browser back to this section
    } catch (e) { const code = (e as { code?: string }).code; setError(code ? connectErrorText(code) : (e as Error).message); setBusy(""); }
  }

  async function migrate() {
    if (busy) return;
    setBusy("migrate"); setError(""); setNotice("");
    let moved = 0, left = status?.counts.database ?? 0;
    try {
      for (let round = 0; round < 500; round++) {
        const r = await call<{ moved: number; left: number }>("/storage/migrate", true);
        moved += r.moved; left = r.left;
        setNotice(`Đang chuyển… đã chuyển ${moved.toLocaleString("vi-VN")} tệp, còn ${left.toLocaleString("vi-VN")}.`);
        if (migrateDone(r)) break;
      }
      if (left > 0) { setNotice(""); setError(migrateText(moved, left)); } else setNotice(migrateText(moved, left));
    } catch (e) { setNotice(""); setError(`${moved ? `Đã chuyển ${moved} tệp rồi dừng: ` : ""}${(e as Error).message}`); }
    finally { setBusy(""); await load(); }
  }

  async function disconnect() {
    if (busy) return;
    setBusy("disconnect"); setError(""); setNotice("");
    try {
      await call("/storage/google/disconnect", true);
      setNotice("Đã ngắt kết nối Google Drive. Tệp đã lưu trên Drive vẫn còn ở đó; tệp mới sẽ lưu trong database. Muốn mở lại tệp trên Drive: kết nối lại đúng tài khoản Google cũ.");
      setConfirmOff(false);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); await load(); }
  }

  if (status === null) return <StateBlock kind="loading" title="Đang tải phần lưu trữ chứng từ…" lines={2} />;
  const c = status.connection;
  const active = c?.status === "ACTIVE";
  return (
    <section id="luu-tru" className="flex flex-col gap-4" aria-labelledby="storage-title" style={{ scrollMarginTop: 16 }}>
      <header className="acct-head">
        <div>
          <h2 id="storage-title" className="acct-title">Lưu trữ chứng từ</h2>
          <p className="acct-lead">Nơi cất ảnh hóa đơn, biên nhận, hợp đồng mà kế toán tải lên. Kết nối Google Drive của công ty một lần là xong: tệp mới tự lưu lên Drive. Hệ thống chỉ thấy các tệp do nó tạo, không đọc phần còn lại của Drive.</p>
        </div>
      </header>
      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}
      <div className="acct-card acct-keeper-card">
        <div className="acct-money-card-head">
          <span className="acct-feed-bank" aria-hidden="true">{active ? <Cloud size={20} /> : <HardDrive size={20} />}</span>
          <div className="min-w-0">
            <h3 className="acct-h3">{active ? "Google Drive của công ty" : "Database của hệ thống"}</h3>
            <p className="acct-caption" style={{ margin: 0 }}>{whereText(status)}</p>
          </div>
          <span style={{ marginLeft: "auto" }}><Chip tone={active ? "ok" : "warn"}>{active ? "Đã kết nối" : "Chưa kết nối Drive"}</Chip></span>
        </div>
        <p className="acct-caption" style={{ margin: 0 }}>{countsText(status)}</p>
        {active && c && <p className="acct-caption" style={{ margin: 0 }}>Kết nối bởi {c.connectedByName} lúc {dateTimeLabel(c.connectedAt)}.</p>}
        {!active && c?.status === "REVOKED" && <p className="acct-caption" style={{ margin: 0 }}>Đã ngắt kết nối {c.accountEmail ? `tài khoản ${c.accountEmail}` : ""}. Tệp đã lưu trên Drive cần kết nối lại đúng tài khoản đó mới mở được.</p>}
        {active && c?.lastError && <p role="alert" className="acct-warn" style={{ margin: 0 }}><strong>Lần gần nhất ({dateTimeLabel(c.lastErrorAt)}):</strong> {c.lastError}</p>}
        {!status.configured && <p className="acct-warn" style={{ margin: 0 }}>{setupText(status)}</p>}
        {active && <p className="acct-caption" style={{ margin: 0 }}>Đừng xóa tệp trong thư mục “{ROOT_FOLDER}” trên Drive: hệ thống mở chứng từ từ chính các tệp đó (đổi tên, chuyển thư mục thì không sao).</p>}
        <div className="acct-actions">
          {!active && <button type="button" className={primaryStyle} disabled={!!busy || !status.configured} onClick={() => void connect()}>{busy === "connect" ? "Đang mở Google…" : c ? "Kết nối lại Google Drive" : "Kết nối Google Drive"}</button>}
          {active && status.counts.database > 0 && <button type="button" className={primaryStyle} disabled={!!busy} onClick={() => void migrate()}>{busy === "migrate" ? "Đang chuyển…" : `Chuyển ${status.counts.database.toLocaleString("vi-VN")} tệp cũ lên Drive`}</button>}
          {active && !confirmOff && <button type="button" className={dangerStyle} disabled={!!busy} onClick={() => setConfirmOff(true)}>Ngắt kết nối</button>}
        </div>
        {active && confirmOff && (
          <div className="acct-keeper-form" role="group" aria-label="Xác nhận ngắt kết nối Google Drive">
            <p style={{ margin: 0 }}>Ngắt kết nối thì tệp mới sẽ lưu trong database. Tệp đã ở trên Drive vẫn còn nhưng chỉ mở được khi kết nối lại đúng tài khoản Google này.</p>
            <div className="acct-actions">
              <button type="button" className={dangerStyle} disabled={!!busy} onClick={() => void disconnect()}>{busy === "disconnect" ? "Đang ngắt…" : "Ngắt kết nối"}</button>
              <button type="button" className={buttonStyle} disabled={!!busy} onClick={() => setConfirmOff(false)}>Thôi</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
