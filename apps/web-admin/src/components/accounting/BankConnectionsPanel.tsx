"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { inputStyle, buttonStyle, primaryStyle, dangerStyle } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import VisualGuide from "../guide/VisualGuide";
import { Connection, connectionLabel, syncSummary } from "./cashflowLogic";
import {
  ConnectionForm, blankConnection, validateConnection, ActivateForm, validateActivation, SYNCED_DATA, shareScopeText,
  environmentText, webhookUrl, looksPublicHttps, disconnectWarning, TOKEN_WARNING, syncModeText, POLLING_ACTIVATED,
} from "./connectionsLogic";
import { Chip, type ChipTone } from "../calm/Chip";
import { Drawer } from "../calm/Drawer";
import { StateBlock } from "../calm/StateBlock";
import "./accounting-calm.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Row = Connection & { version: number; ingestMode: "POLLING" | "WEBHOOK"; lastError: string | null; hasApiToken: boolean; hasSecret: boolean; apiVerifiedAt: string | null; providerAccountRef: string | null };
type Acct = { id: string; name: string; type: string; isActive: boolean; accountLast4: string | null };
const tone = { ok: "acct-ok", warn: "acct-warn-text", error: "acct-danger-text", muted: "acct-subtle" } as const;
const chipTone: Record<keyof typeof tone, ChipTone> = { ok: "ok", warn: "warn", error: "danger", muted: "mute" };

async function call(path: string, body?: unknown, base = "/api/v1/bank-integration") {
  const token = getToken();
  const res = await authFetch(`${API}${base}${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi. Mở lại màn hình.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(Error(data.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: data.code });
  return data;
}

export default function BankConnectionsPanel() {
  const uid = useId();
  const [role, setRole] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [accounts, setAccounts] = useState<Acct[]>([]);
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [webhooksEnabled, setWebhooksEnabled] = useState(false);
  const [pollSecs, setPollSecs] = useState(45);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<ConnectionForm | null>(null);
  const [formErr, setFormErr] = useState<Record<string, string>>({});
  const [act, setAct] = useState<{ row: Row; f: ActivateForm } | null>(null);
  const [actErr, setActErr] = useState<Record<string, string>>({});
  const [cut, setCut] = useState<{ row: Row; reason: string; sure: boolean } | null>(null);
  const [scope, setScope] = useState<{ row: Row; evidence: string } | null>(null);
  const [secretOnce, setSecretOnce] = useState<{ url: string; secret: string | null } | null>(null);
  const admin = role === "SUPER_ADMIN";

  const load = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([call("/connections"), call("/accounts?all=0", undefined, "/api/v1/accounting")]);
      setRows(c.data); setLiveEnabled(Boolean(c.liveEnabled)); setWebhooksEnabled(Boolean(c.webhooksEnabled)); setPollSecs(Number(c.pollSeconds) || 45);
      setAccounts((a.data as Acct[]).filter((x) => x.type === "BANK" && x.isActive));
      setError("");
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { setRole(getUserInfo()?.role ?? ""); }, []);
  useEffect(() => {
    if (role && ["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) void load();
    const reset = () => { setRows([]); setForm(null); setAct(null); setCut(null); setScope(null); setSecretOnce(null); setRole(""); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => { window.removeEventListener("auth-logout", reset); window.removeEventListener("auth-account-changed", reset); };
  }, [role, load]);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(""); setNotice("");
    try { await fn(); await load(); } catch (e) { setError(errorWithFix(e)); } finally { setBusy(false); }
  }

  const free = accounts.filter((a) => !rows.some((r) => r.status !== "REVOKED" && (r as unknown as { accountId: string }).accountId === a.id));

  // Vai trò bị từ chối: AccountCatalog (cùng trang) đã hiện khối "Không có quyền" chung — không lặp lại khối thứ hai.
  if (role === null || !["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) return null;
  const formId = `${uid}-form`, actId = `${uid}-act`;
  return (
    <section id="ket-noi" className="mt-4 flex flex-col gap-4" aria-labelledby={`${uid}-t`} style={{ scrollMarginTop: 16 }}>
      <header className="acct-head">
        <div>
          <h2 id={`${uid}-t`} className="acct-title">Kết nối ngân hàng tự động</h2>
          <p className="acct-lead">Nhận biến động tài khoản gần thời gian thực. Chỉ chủ tài khoản mới cấp được quyền, tại nhà cung cấp hoặc ngân hàng.</p>
        </div>
        <div className="acct-actions">
        <VisualGuide area="accounting" section="bank-connections" />
        {admin ? (
          <button type="button" className={primaryStyle} disabled={busy || free.length === 0} onClick={() => { setForm(blankConnection()); setFormErr({}); }}><Plus size={16} aria-hidden="true" />Thêm kết nối</button>
        ) : (
          <p className="acct-caption">Chỉ SUPER_ADMIN thêm, kích hoạt, tạm dừng hay ngắt kết nối.</p>
        )}
        </div>
      </header>

      <div className="acct-card text-sm leading-6">
        <ul className="list-disc space-y-1 pl-5 acct-muted">
          <li>Tracking <strong className="acct-strong">không lưu mật khẩu Internet Banking hay OTP</strong> và <strong className="acct-strong">không chuyển tiền</strong>.</li>
          <li>Không kích hoạt được nếu chủ tài khoản chưa cấp quyền. Bạn phải ghi lại bằng chứng chủ tài khoản đã tự cấp.</li>
          <li>Thử nghiệm và thật được tách hoàn toàn: dữ liệu thử nghiệm không bao giờ được tính là dòng tiền thật.</li>
          <li>Dữ liệu đồng bộ: {SYNCED_DATA}</li>
        </ul>
        {!liveEnabled && <p className="acct-warn mt-3">Kết nối thật đang <strong>tắt</strong> trên máy chủ. Hiện chỉ tạo được kết nối thử nghiệm.</p>}
      </div>

      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}

      {secretOnce && (
        <div role="alert" className="acct-info text-sm">
          <p className="font-semibold">Dán vào cấu hình webhook của nhà cung cấp (khóa chỉ hiện một lần)</p>
          <p className="mt-2 break-all">URL: <code>{secretOnce.url}</code></p>
          {!looksPublicHttps(secretOnce.url) && <p className="acct-danger-text mt-1">Địa chỉ này chưa phải HTTPS công khai nên nhà cung cấp không gọi tới được. Cần cấu hình địa chỉ máy chủ công khai trước khi dùng thật.</p>}
          {secretOnce.secret ? <p className="mt-2 break-all">Khóa bí mật: <code>{secretOnce.secret}</code></p> : <p className="mt-2">Khóa bí mật là khóa bạn đã nhập. Tracking lưu bản mã hóa, không hiển thị lại.</p>}
          <button type="button" className={`${buttonStyle} mt-3`} onClick={() => setSecretOnce(null)}>Tôi đã sao chép, đóng</button>
        </div>
      )}

      {!loaded && !error && <StateBlock kind="loading" title="Đang tải kết nối…" lines={2} />}
      {loaded && rows.length === 0 && !error && <StateBlock kind="empty" title="Chưa có kết nối nào." message="Chưa có kết nối nào. Giao dịch hiện chỉ đến từ sao kê nhập tay." />}
      {rows.length > 0 && (
        <ul className="acct-grid-2 list-none m-0 p-0" aria-label="Danh sách kết nối">
          {rows.map((r) => {
            const label = connectionLabel(r);
            const sync = syncSummary(r);
            return (
              <li key={r.id} className="acct-card text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="acct-h3">{r.accountName}</h3>
                    <p className="acct-caption mt-0.5">{environmentText(r.provider, r.environment)}</p>
                  </div>
                  <Chip tone={chipTone[label.tone]}>{label.text}</Chip>
                </div>
                <p className="acct-muted mt-2 text-xs">{syncModeText(r.ingestMode, r.health.sync?.intervalSeconds)}</p>
                <dl className="acct-dl mt-3">
                  <div><dt>Cập nhật gần nhất</dt><dd>{sync.updated}</dd></div>
                  <div><dt>Trạng thái đồng bộ</dt><dd className={tone[sync.tone]}>{r.hasApiToken || r.ingestMode === "POLLING" ? sync.status : "Chưa có mã API để đồng bộ bù"}</dd></div>
                  <div><dt>Xác minh</dt><dd>{r.apiVerifiedAt ? "Qua API nhà cung cấp (mã tài khoản UUID + số tài khoản băm + ngân hàng)" : r.environment === "SANDBOX" ? "Thử nghiệm: chỉ khớp 4 số cuối (định danh yếu)" : "Chưa xác minh"}</dd></div>
                  <div><dt>Phạm vi chia sẻ</dt><dd>{shareScopeText(r.shareScope)}</dd></div>
                  <div><dt>Mã API</dt><dd>{r.hasApiToken ? "Đã cấu hình" : "Chưa có"}</dd></div>
                  <div><dt>Khóa webhook (HMAC)</dt><dd>{r.ingestMode === "POLLING" ? "Không dùng" : r.hasSecret ? "Đã cấu hình" : "Chưa có"}</dd></div>
                </dl>
                {r.lastError && <p className="acct-danger-text mt-2 text-xs">Lỗi gần nhất: {r.lastError}</p>}
                {r.health.alerts.length > 0 && (
                  <ul className="acct-chips mt-2" aria-label="Cảnh báo kết nối">
                    {r.health.alerts.map((a) => <li key={a.code}><Chip tone={a.level === "ERROR" ? "danger" : "warn"}>{a.code} · {a.message}</Chip></li>)}
                  </ul>
                )}
                {r.status === "ACTIVE" && r.ingestMode === "POLLING" && (
                  <div className="mt-3"><button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { const s = await call(`/connections/${r.id}/sync`, {}); setNotice(`Đã đồng bộ ngay: ${s.found} giao dịch trong khoảng đọc, ${s.backfilled} mới.`); })}><RefreshCw size={15} aria-hidden="true" />Đồng bộ ngay</button></div>
                )}
                {admin && r.status !== "REVOKED" && (
                  <div className="acct-actions mt-3">
                    {r.status === "PENDING_OWNER_GRANT" && <button type="button" className={primaryStyle} disabled={busy} onClick={() => { setAct({ row: r, f: { ownerConfirmed: false, evidence: "", webhookSecret: "", apiToken: "" } }); setActErr({}); }}>Ghi nhận chủ tài khoản đã cấp quyền</button>}
                    {r.status === "ACTIVE" && <button type="button" className={buttonStyle} disabled={busy} onClick={() => void run(async () => { await call(`/connections/${r.id}/status`, { version: r.version, status: "PAUSED" }); setNotice("Đã tạm dừng. Giao dịch mới sẽ không được nhận."); })}>Tạm dừng</button>}
                    {r.status === "PAUSED" && <button type="button" className={buttonStyle} disabled={busy} title="Không bù kỳ tạm dừng" onClick={() => void run(async () => { await call(`/connections/${r.id}/status`, { version: r.version, status: "ACTIVE" }); setNotice("Đã bật lại kết nối."); })}>Bật lại</button>}
                    {r.status !== "PENDING_OWNER_GRANT" && <button type="button" className={buttonStyle} disabled={busy} onClick={() => setScope({ row: r, evidence: "" })}>{r.shareScope === "ALL" ? "Chuyển sang giữ kín" : "Mở chia sẻ toàn bộ"}</button>}
                    <button type="button" className={dangerStyle} disabled={busy} onClick={() => setCut({ row: r, reason: "", sure: false })}>Ngắt kết nối</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {admin && form && (
        <Drawer
          open
          onClose={() => { if (!busy) setForm(null); }}
          title="Thêm kết nối"
          width={520}
          footer={<><button type="button" className={buttonStyle} disabled={busy} onClick={() => setForm(null)}>Hủy</button><button type="submit" form={formId} className={`${primaryStyle} ml-auto`} disabled={busy}>Tạo (chưa kết nối)</button></>}
        >
        <form id={formId} noValidate aria-label="Thêm kết nối ngân hàng" onSubmit={(e) => {
          e.preventDefault();
          const problems = validateConnection(form, liveEnabled, webhooksEnabled); setFormErr(problems);
          if (Object.keys(problems).length) return;
          void run(async () => {
            await call("/connections", { accountId: form.accountId, provider: form.provider, environment: form.provider === "SANDBOX" ? "SANDBOX" : form.environment, providerAccountLast4: form.last4, authMode: form.authMode, shareScope: form.shareScope, ingestMode: form.provider === "SANDBOX" ? "WEBHOOK" : form.ingestMode, ...(form.providerAccountRef ? { providerAccountRef: form.providerAccountRef } : {}) });
            setForm(null); setNotice("Đã tạo kết nối ở trạng thái chờ chủ tài khoản cấp quyền. Chưa nhận dữ liệu nào.");
          });
        }}>
          <div className="acct-form-grid">
            <label className="acct-label acct-field">Tài khoản (đã khai báo ở danh mục)
              <select className={inputStyle} value={form.accountId} onChange={(e) => { const a = accounts.find((x) => x.id === e.target.value); setForm({ ...form, accountId: e.target.value, last4: a?.accountLast4 ?? form.last4 }); }}>
                <option value="">Chọn…</option>{free.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              {formErr.accountId && <span className="acct-error">{formErr.accountId}</span>}
            </label>
            <label className="acct-label acct-field">Nhà cung cấp
              <select className={inputStyle} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value as ConnectionForm["provider"] })}>
                <option value="SEPAY">SePay</option><option value="SANDBOX">Mô phỏng nội bộ (chỉ để thử)</option>
              </select>
            </label>
            {form.provider === "SEPAY" && (
              <label className="acct-label acct-field">Cách nhận giao dịch
                <select className={inputStyle} value={form.ingestMode} onChange={(e) => setForm({ ...form, ingestMode: e.target.value as ConnectionForm["ingestMode"] })}>
                  <option value="POLLING">Đồng bộ định kỳ (khuyên dùng, không cần webhook)</option>
                  <option value="WEBHOOK" disabled={!webhooksEnabled}>Webhook (dự phòng){webhooksEnabled ? "" : " (đang tắt)"}</option>
                </select>
                {formErr.ingestMode && <span className="acct-error">{formErr.ingestMode}</span>}
              </label>
            )}
            {form.provider === "SEPAY" && (
              <label className="acct-label acct-field">Môi trường
                <select className={inputStyle} value={form.environment} onChange={(e) => setForm({ ...form, environment: e.target.value as ConnectionForm["environment"] })}>
                  <option value="SANDBOX">Test mode của SePay (thử nghiệm)</option>
                  <option value="LIVE" disabled={!liveEnabled}>Kết nối thật{liveEnabled ? "" : " (đang tắt)"}</option>
                </select>
                {formErr.environment && <span className="acct-error">{formErr.environment}</span>}
              </label>
            )}
            <label className="acct-label acct-field">4 số cuối tài khoản
              <input className={inputStyle} inputMode="numeric" maxLength={4} value={form.last4} onChange={(e) => setForm({ ...form, last4: e.target.value.replace(/\D/g, "") })} />
              {formErr.last4 && <span className="acct-error">{formErr.last4}</span>}
            </label>
            <label className="acct-label acct-field">Mã tài khoản của SePay (UUID, tùy chọn)
              <input className={inputStyle} value={form.providerAccountRef} onChange={(e) => setForm({ ...form, providerAccountRef: e.target.value.trim() })} placeholder="Chỉ cần khi nhiều tài khoản cùng 4 số cuối" />
              {formErr.providerAccountRef && <span className="acct-error">{formErr.providerAccountRef}</span>}
            </label>
            <label className="acct-label acct-field">Phạm vi chia sẻ
              <select className={inputStyle} value={form.shareScope} onChange={(e) => setForm({ ...form, shareScope: e.target.value as ConnectionForm["shareScope"] })}>
                <option value="HELD">Giữ kín (khuyên dùng cho tài khoản cá nhân)</option><option value="ALL">Chia sẻ toàn bộ</option>
              </select>
            </label>
          </div>
        </form>
        </Drawer>
      )}

      {admin && act && (
        <Drawer
          open
          onClose={() => { if (!busy) setAct(null); }}
          title={`Ghi nhận chủ tài khoản đã cấp quyền: ${act.row.accountName}`}
          width={520}
          footer={<><button type="button" className={buttonStyle} disabled={busy} onClick={() => setAct(null)}>Hủy</button><button type="submit" form={actId} className={`${primaryStyle} ml-auto`} disabled={busy}>{busy ? "Đang kiểm tra…" : "Kích hoạt"}</button></>}
        >
        <form id={actId} noValidate className="text-sm" aria-label="Kích hoạt kết nối" onSubmit={(e) => {
          e.preventDefault();
          const polling = act.row.ingestMode === "POLLING";
          const problems = validateActivation(act.f, act.row.environment, polling ? "POLLING" : "WEBHOOK"); setActErr(problems);
          if (Object.keys(problems).length) return;
          void run(async () => {
            const r = await call(`/connections/${act.row.id}/activate`, { version: act.row.version, ownerConfirmed: true, ownerGrantEvidence: act.f.evidence.trim(), ...(!polling && act.f.webhookSecret ? { webhookSecret: act.f.webhookSecret.trim() } : {}), ...(act.f.apiToken ? { apiToken: act.f.apiToken.trim() } : {}) });
            if (polling) { setAct(null); setNotice(POLLING_ACTIVATED(pollSecs)); return; }
            setSecretOnce({ url: webhookUrl(API, act.row.id), secret: r.secretShownOnce });
            setAct(null); setNotice("Đã kích hoạt. Hoàn tất cấu hình webhook ở nhà cung cấp để bắt đầu nhận giao dịch.");
          });
        }}>
          <p className="acct-caption">Bước này chỉ <strong>ghi lại</strong> việc chủ tài khoản đã tự cấp quyền ở nhà cung cấp. Tracking không thực hiện hay giả lập việc cấp quyền, và không nhận mật khẩu hay OTP.</p>
          <label className="acct-check mt-3"><input type="checkbox" checked={act.f.ownerConfirmed} onChange={(e) => setAct({ ...act, f: { ...act.f, ownerConfirmed: e.target.checked } })} /> Chính chủ tài khoản đã tự cấp quyền kết nối này.</label>
          {actErr.ownerConfirmed && <p className="acct-error">{actErr.ownerConfirmed}</p>}
          <label className="acct-label mt-3">Bằng chứng cấp quyền (ai, ngày nào, qua kênh nào)
            <input className={inputStyle} value={act.f.evidence} maxLength={500} onChange={(e) => setAct({ ...act, f: { ...act.f, evidence: e.target.value } })} />
          </label>
          {actErr.evidence && <p className="acct-error">{actErr.evidence}</p>}
          <label className="acct-label mt-3">Mã API của nhà cung cấp {act.row.ingestMode === "POLLING" ? "(bắt buộc: Tracking dùng mã này để tự hỏi SePay về giao dịch mới)" : act.row.environment === "LIVE" ? "(bắt buộc cho kết nối thật)" : "(khuyên dùng)"}
            <input className={inputStyle} type="password" autoComplete="off" value={act.f.apiToken} onChange={(e) => setAct({ ...act, f: { ...act.f, apiToken: e.target.value } })} />
          </label>
          {actErr.apiToken && <p className="acct-error">{actErr.apiToken}</p>}
          <p className="acct-warn mt-2 text-xs">{TOKEN_WARNING}</p>
          <p className="acct-caption mt-1">Không nhập mật khẩu Internet Banking hay OTP ở đây.</p>
          {act.row.ingestMode === "POLLING" ? (
            <p className="acct-muted mt-3 text-xs">Đồng bộ định kỳ không dùng webhook: không có khóa bí mật, không cần địa chỉ công khai.</p>
          ) : (
            <>
              <label className="acct-label mt-3">Khóa bí mật webhook (để trống để hệ thống tự tạo)
                <input className={inputStyle} type="password" autoComplete="off" value={act.f.webhookSecret} onChange={(e) => setAct({ ...act, f: { ...act.f, webhookSecret: e.target.value } })} />
              </label>
              {actErr.webhookSecret && <p className="acct-error">{actErr.webhookSecret}</p>}
            </>
          )}
        </form>
        </Drawer>
      )}

      {admin && cut && (
        <Drawer
          open
          onClose={() => { if (!busy) setCut(null); }}
          title={`Ngắt kết nối: ${cut.row.accountName}`}
          width={480}
          footer={<>
            <button type="button" className={dangerStyle} disabled={busy || !cut.sure || !cut.reason.trim()} onClick={() => void run(async () => { await call(`/connections/${cut.row.id}/status`, { version: cut.row.version, status: "REVOKED", reason: cut.reason.trim() }); setCut(null); setNotice("Đã ngắt kết nối và xóa khóa bí mật. Nhớ thu hồi quyền ở nhà cung cấp."); })}>Ngắt kết nối</button>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setCut(null)}>Đóng</button>
          </>}
        >
          <div className="text-sm">
            <p className="acct-alert">{disconnectWarning}</p>
            <label className="acct-label mt-3">Lý do<input className={inputStyle} value={cut.reason} maxLength={300} onChange={(e) => setCut({ ...cut, reason: e.target.value })} /></label>
            <label className="acct-check mt-3"><input type="checkbox" checked={cut.sure} onChange={(e) => setCut({ ...cut, sure: e.target.checked })} /> Tôi hiểu việc này xóa khóa bí mật và ngừng nhận giao dịch.</label>
          </div>
        </Drawer>
      )}

      {admin && scope && (
        <Drawer
          open
          onClose={() => { if (!busy) setScope(null); }}
          title={`${scope.row.shareScope === "ALL" ? "Chuyển sang giữ kín" : "Mở chia sẻ toàn bộ"}: ${scope.row.accountName}`}
          width={480}
          footer={<>
            <button type="button" className={primaryStyle} disabled={busy || (scope.row.shareScope !== "ALL" && scope.evidence.trim().length < 10)} onClick={() => void run(async () => { await call(`/connections/${scope.row.id}/share-scope`, { version: scope.row.version, shareScope: scope.row.shareScope === "ALL" ? "HELD" : "ALL", ...(scope.row.shareScope !== "ALL" ? { ownerConsentEvidence: scope.evidence.trim(), releaseExisting: false } : {}) }); setScope(null); setNotice("Đã đổi phạm vi chia sẻ."); })}>Xác nhận</button>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setScope(null)}>Đóng</button>
          </>}
        >
          <div className="text-sm">
            <p className="acct-muted">{scope.row.shareScope === "ALL" ? "Giao dịch mới sẽ được giữ kín. Giao dịch đã chia sẻ trước đó không bị thu hồi." : "Giao dịch mới của tài khoản sẽ hiện cho bộ phận kế toán. Giao dịch cũ đang giữ kín vẫn giữ kín."}</p>
            {scope.row.shareScope !== "ALL" && <label className="acct-label mt-3">Bằng chứng chủ tài khoản đồng ý chia sẻ (ít nhất 10 ký tự)<input className={inputStyle} value={scope.evidence} maxLength={500} onChange={(e) => setScope({ ...scope, evidence: e.target.value })} /></label>}
          </div>
        </Drawer>
      )}

      <p className="acct-caption">Lịch đồng bộ định kỳ: mỗi kết nối được hỏi nhà cung cấp theo chu kỳ máy chủ cấu hình ({pollSecs} giây); "Đồng bộ ngay" chỉ dùng được với kết nối đang hoạt động theo chế độ định kỳ.</p>
    </section>
  );
}
