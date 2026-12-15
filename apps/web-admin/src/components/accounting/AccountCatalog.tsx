"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useState } from "react";
import { BookOpen, Plus } from "@/icons";
import { authFetch, getToken, getUserInfo } from "@/lib/auth";
import { money, inputStyle, buttonStyle, primaryStyle, dateLabel } from "./types";
import { errorWithFix } from "../guide/errorCatalog";
import {
  Account, Form, blankForm, formFrom, validateForm, toBody, missingSetup,
  holderLabels, treatmentLabels, treatmentHelp,
} from "./accountCatalogLogic";
import { AccountingChecking, AccountingForbidden } from "./AccountingShell";
import { StateBlock } from "../calm/StateBlock";
import { Drawer } from "../calm/Drawer";
import { groupSigned, signedDigits } from "./entryForm";
import "./accounting-calm.css";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function AccountCatalog() {
  const uid = useId();
  const [role, setRole] = useState<string | null>(null);
  const [rows, setRows] = useState<Account[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [form, setForm] = useState<Form>(blankForm());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [similar, setSimilar] = useState<{ id: string; name: string }[] | null>(null);
  const canDecideTreatment = role === "SUPER_ADMIN";

  const request = useCallback(async (path: string, options: RequestInit = {}) => {
    const token = getToken();
    const res = await authFetch(`${API}/api/v1/accounting${path}`, {
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      signal: AbortSignal.timeout(20000),
    });
    if (token !== getToken()) throw Error("Phiên hoặc tài khoản đã thay đổi.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(Error(body.error || "Chưa xử lý được. Tải lại để kiểm tra."), { code: body.code, similar: body.similar });
    return body;
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await request(`/accounts?all=${showInactive ? 1 : 0}`);
      setRows(data.data);
      setError("");
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setLoaded(true);
    }
  }, [request, showInactive]);

  useEffect(() => {
    setRole(getUserInfo()?.role ?? "");
  }, []);
  useEffect(() => {
    if (role && ["ACCOUNTANT", "SUPER_ADMIN"].includes(role)) void load();
    const reset = () => { setRows([]); setEditing(null); setRole(""); };
    window.addEventListener("auth-logout", reset);
    window.addEventListener("auth-account-changed", reset);
    return () => {
      window.removeEventListener("auth-logout", reset);
      window.removeEventListener("auth-account-changed", reset);
    };
  }, [role, load]);

  const open = (target: Account | "new") => {
    setEditing(target);
    setForm(target === "new" ? blankForm() : formFrom(target));
    setErrors({});
    setError("");
    setNotice("");
    setSimilar(null);
  };
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  async function save(confirmDistinct = false) {
    const problems = validateForm(form);
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    setError("");
    try {
      const isNew = editing === "new";
      const sent = toBody(form, { canDecideTreatment, version: isNew ? undefined : (editing as Account).version, confirmDistinct }) as Record<string, unknown>;
      const saved = (await request(isNew ? "/accounts" : `/accounts/${(editing as Account).id}`, {
        method: isNew ? "POST" : "PUT",
        body: JSON.stringify(sent),
      }))?.data as Partial<Account> | undefined;
      // Release safety (web may go live before the API): a server without Đợt 1 silently ignores the company part. Never report it as saved.
      if (sent.companyOpeningBalance != null && String(saved?.companyOpeningBalance ?? "") !== String(sent.companyOpeningBalance)) {
        setError("Máy chủ chưa cập nhật phiên bản mới nên CHƯA lưu phần tiền công ty tại đầu ngày D. Các thông tin khác đã lưu. Chờ cập nhật máy chủ rồi nhập lại phần này.");
        setEditing(null);
        await load();
        return;
      }
      setNotice(isNew ? "Đã thêm tài khoản vào danh mục. Chưa có giao dịch nào bị ảnh hưởng." : "Đã lưu thay đổi tài khoản.");
      setEditing(null);
      await load();
    } catch (e) {
      // Bank + last 4 digits can coincide for different accounts: ask, never decide for the person.
      if ((e as { code?: string }).code === "ACCOUNT_POSSIBLE_DUPLICATE") setSimilar((e as { similar?: { id: string; name: string }[] }).similar ?? []);
      else setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggleActive(a: Account) {
    setBusy(true);
    setError("");
    try {
      await request(`/accounts/${a.id}`, { method: "PUT", body: JSON.stringify({ version: a.version, isActive: !a.isActive }) });
      setNotice(a.isActive ? "Đã ngừng dùng tài khoản. Lịch sử vẫn được giữ." : "Đã bật lại tài khoản.");
      await load();
    } catch (e) {
      setError(errorWithFix(e));
    } finally {
      setBusy(false);
    }
  }

  if (role === null) return <AccountingChecking />;
  if (!["ACCOUNTANT", "SUPER_ADMIN"].includes(role))
    return <AccountingForbidden role={role} sentence="Chỉ kế toán và chủ công ty được xem danh mục tài khoản." />;

  const formId = `${uid}-form`;
  const errorCount = Object.keys(errors).length;

  return (
    <section id="tai-khoan" className="flex flex-col gap-4" aria-labelledby={`${uid}-title`} style={{ scrollMarginTop: 16 }}>
      <header className="acct-head">
        <div>
          <p className="acct-eyebrow">Kế toán › Thiết lập</p>
          <h1 id={`${uid}-title`} className="acct-title">Tài khoản & quỹ tiền</h1>
          <p className="acct-lead">Nơi giữ tiền có thật: tài khoản ngân hàng hoặc quỹ tiền mặt.</p>
        </div>
        <div className="acct-actions">
          <Link href="/accounting" className={buttonStyle}>Không gian Kế toán</Link>
          <Link href="/accounting/guide" className={buttonStyle}><BookOpen size={16} aria-hidden="true" />Hướng dẫn</Link>
          <button type="button" className={primaryStyle} onClick={() => open("new")} disabled={busy}><Plus size={16} aria-hidden="true" />Thêm tài khoản</button>
        </div>
      </header>

      <nav aria-label="Mục Thiết lập" className="acct-seg">
        <a href="#tai-khoan" aria-current="true">Tài khoản & quỹ</a>
        <a href="#muc-duyet">Mức chi phải duyệt</a>
        <a href="#nguoi-giu">Người giữ & nối tự động</a>
        <a href="#luu-tru">Lưu trữ chứng từ</a>
        <a href="#ket-noi">Kết nối (nâng cao)</a>
        <Link href="/accounting/guide">Hướng dẫn</Link>
      </nav>

      <div className="acct-card text-sm leading-6">
        <h2 className="acct-h3">Đọc trước khi thêm</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 acct-muted">
          <li>Mỗi dòng ở đây là <strong className="acct-strong">một tài khoản hoặc quỹ có thật</strong>. “Kinh doanh”, “mua hàng”, “lương”, “vận hành” là <strong className="acct-strong">mục đích</strong> của giao dịch, không phải tài khoản.</li>
          <li>Hệ thống <strong className="acct-strong">không tự tạo tài khoản, không tự đặt số dư</strong> và không tự đoán ai đứng tên hay ai có quyền chuyển tiền. Những gì bạn khai báo ở đây chỉ để mô tả.</li>
          <li>Chỉ nhập <strong className="acct-strong">4 số cuối</strong> của tài khoản. Không nhập mật khẩu hoặc OTP.</li>
          <li>Thêm tài khoản chưa làm thay đổi bất kỳ khoản thu/chi hay số dư nào.</li>
        </ul>
      </div>

      {error && <p role="alert" className="acct-alert">{error}</p>}
      {notice && <p role="status" className="acct-notice">{notice}</p>}

      <label className="acct-check" style={{ minHeight: 44, alignItems: "center" }}>
        <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Hiện cả tài khoản đã ngừng dùng
      </label>

      {!loaded && !error && <StateBlock kind="loading" title="Đang tải danh mục tài khoản…" lines={3} />}

      {loaded && rows.length === 0 && !error && (
        <StateBlock
          kind="empty"
          title="Chưa có tài khoản nào."
          message="Hãy thêm các tài khoản và quỹ tiền thực tế công ty đang dùng. Nếu chưa biết số dư đầu kỳ, cứ để trống; bạn có thể bổ sung sau."
          actionLabel="Thêm tài khoản"
          onAction={() => open("new")}
        />
      )}

      {rows.length > 0 && (
        <ul className="acct-grid-2 list-none m-0 p-0" aria-label="Danh mục tài khoản">
          {rows.map((a) => {
            const todo = missingSetup(a);
            return (
              <li key={a.id} className={`acct-card ${a.isActive ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="acct-h3">{a.name} {!a.isActive && <span className="acct-caption">(đã ngừng dùng)</span>}</h3>
                    <p className="acct-caption mt-0.5">
                      {a.type === "CASH" ? "Quỹ tiền mặt" : `${a.bankName || "Ngân hàng chưa ghi"}${a.accountLast4 ? ` · …${a.accountLast4}` : ""}`}
                    </p>
                  </div>
                  <div className="acct-actions">
                    <button type="button" className={buttonStyle} disabled={busy} onClick={() => open(a)}>Sửa</button>
                    <button type="button" className={buttonStyle} disabled={busy} onClick={() => void toggleActive(a)}>{a.isActive ? "Ngừng dùng" : "Bật lại"}</button>
                  </div>
                </div>
                <dl className="acct-dl mt-3">
                  {a.holderType === "PERSONAL" && a.bookTreatment === "COMPANY" && <div><dt>Vai trò</dt><dd className="acct-strong">Tài khoản cá nhân kế toán · dùng thu/chi hộ công ty</dd></div>}
                  <div><dt>Chủ tài khoản</dt><dd>{holderLabels[a.holderType]}{a.holderNote ? ` · ${a.holderNote}` : ""}</dd></div>
                  <div><dt>Cách tính vào sổ công ty</dt><dd>{treatmentLabels[a.bookTreatment]}</dd></div>
                  <div><dt>Số dư đầu ngày D</dt><dd>{a.openingBalance === null ? "Chưa đặt" : `${money(a.openingBalance)} · đầu ngày ${dateLabel(a.openingDate || "")}`}</dd></div>
                  {a.openingBalance !== null && a.holderType === "PERSONAL" && <div><dt>Trong đó tiền công ty</dt><dd>{a.companyOpeningBalance == null ? "Chưa nhập" : `${money(a.companyOpeningBalance)} · tiền riêng ${money((BigInt(a.openingBalance) - BigInt(a.companyOpeningBalance)).toString())}`}</dd></div>}
                  {a.type === "BANK" && <div><dt>Mã trên sao kê</dt><dd>{a.statementKey || "Chưa có"}</dd></div>}
                </dl>
                {todo.length > 0 && (
                  <p className="acct-warn mt-3 text-xs">Còn thiếu: {todo.join(" · ")}.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Drawer
        open={!!editing}
        onClose={() => { if (!busy) setEditing(null); }}
        title={editing === "new" || !editing ? "Thêm tài khoản / quỹ" : `Sửa: ${editing.name}`}
        width={520}
        closeLabel="Đóng, không lưu"
        footer={
          <>
            <button type="button" className={buttonStyle} disabled={busy} onClick={() => setEditing(null)}>Hủy</button>
            <button type="submit" form={formId} className={`${primaryStyle} ml-auto`} disabled={busy}>{busy ? "Đang lưu…" : "Lưu tài khoản"}</button>
          </>
        }
      >
        {editing && (
          <form
            id={formId}
            noValidate
            aria-label={editing === "new" ? "Thêm tài khoản" : "Sửa tài khoản"}
            onSubmit={(e) => { e.preventDefault(); void save(); }}
          >
            <div className="acct-form-grid">
              <Field id={`${uid}-name`} label="Tên gọi dễ nhớ" error={errors.name}>
                <input id={`${uid}-name`} className={inputStyle} maxLength={100} value={form.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={errors.name ? true : undefined} />
              </Field>
              <Field id={`${uid}-type`} label="Loại">
                <select id={`${uid}-type`} className={inputStyle} value={form.type} onChange={(e) => set({ type: e.target.value as Form["type"] })}>
                  <option value="BANK">Tài khoản ngân hàng</option>
                  <option value="CASH">Quỹ tiền mặt</option>
                </select>
              </Field>
              {form.type === "BANK" && (
                <>
                  <Field id={`${uid}-bank`} label="Ngân hàng (tùy chọn)" error={errors.bankName}>
                    <input id={`${uid}-bank`} className={inputStyle} maxLength={60} value={form.bankName} onChange={(e) => set({ bankName: e.target.value })} />
                  </Field>
                  <Field id={`${uid}-last4`} label="4 số cuối tài khoản (tùy chọn)" error={errors.accountLast4} hint="Chỉ 4 số cuối, không nhập số tài khoản đầy đủ.">
                    <input id={`${uid}-last4`} className={inputStyle} inputMode="numeric" maxLength={4} value={form.accountLast4} onChange={(e) => set({ accountLast4: e.target.value.replace(/\D/g, "") })} aria-invalid={errors.accountLast4 ? true : undefined} />
                  </Field>
                  <Field id={`${uid}-stmt`} label="Mã tài khoản trên sao kê (tùy chọn)" hint="Đúng như cột tài khoản trong file sao kê bạn nhập; dùng để tự chọn tài khoản khi nhập sao kê sau này.">
                    <input id={`${uid}-stmt`} className={inputStyle} maxLength={80} value={form.statementKey} onChange={(e) => set({ statementKey: e.target.value })} />
                  </Field>
                </>
              )}
              {form.type === "CASH" && <p className="acct-hint sm:col-span-2 mb-3">Quỹ tiền mặt không có ngân hàng hay số tài khoản.</p>}
              <Field id={`${uid}-holder`} label="Chủ tài khoản (theo khai báo)" hint="Người đứng tên tài khoản. Mục này không làm giao dịch thành khoản riêng: giao dịch chỉ là khoản riêng khi chủ công ty phân loại như vậy. Với tài khoản cá nhân, nội dung dòng chưa phân loại chỉ chủ công ty xem.">
                <select id={`${uid}-holder`} className={inputStyle} value={form.holderType} onChange={(e) => set({ holderType: e.target.value as Form["holderType"] })}>
                  {Object.entries(holderLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field id={`${uid}-hnote`} label="Ghi chú chủ tài khoản (tùy chọn)">
                <input id={`${uid}-hnote`} className={inputStyle} maxLength={300} value={form.holderNote} onChange={(e) => set({ holderNote: e.target.value })} />
              </Field>
              <Field id={`${uid}-balance`} label="Số dư đầu ngày D (VND, tùy chọn)" error={errors.openingBalance} hint="Số dư NGAY TRƯỚC giao dịch đầu tiên của ngày D (theo giờ Việt Nam), lấy trên sao kê. Không nhập số dư cuối ngày. Hệ thống không tự đặt số dư.">
                <input id={`${uid}-balance`} className={inputStyle} inputMode="numeric" autoComplete="off" value={groupSigned(form.openingBalance)} onChange={(e) => set({ openingBalance: signedDigits(e.target.value).slice(0, 13) })} aria-invalid={errors.openingBalance ? true : undefined} />
              </Field>
              <Field id={`${uid}-bdate`} label="Ngày D (bắt đầu theo dõi)" error={errors.openingDate} hint="Mọi giao dịch từ ngày D trở đi được tính; giao dịch trước ngày D đã nằm trong số dư đầu ngày.">
                <input id={`${uid}-bdate`} type="date" className={inputStyle} value={form.openingDate} onChange={(e) => set({ openingDate: e.target.value })} aria-invalid={errors.openingDate ? true : undefined} />
              </Field>
              {form.type === "BANK" && form.holderType === "PERSONAL" && (
                <Field id={`${uid}-company`} label="Trong đó tiền công ty tại đầu ngày D (VND)" error={errors.companyOpeningBalance} hint={canDecideTreatment ? "Phần còn lại của số dư là tiền riêng của chủ tài khoản. Chủ sở hữu tài khoản vẫn là cá nhân." : "Chỉ chủ công ty nhập mục này."}>
                  <input id={`${uid}-company`} className={inputStyle} inputMode="numeric" autoComplete="off" disabled={!canDecideTreatment} value={groupSigned(form.companyOpeningBalance)} onChange={(e) => set({ companyOpeningBalance: signedDigits(e.target.value).replace("-", "").slice(0, 12) })} aria-invalid={errors.companyOpeningBalance ? true : undefined} />
                </Field>
              )}
              <Field id={`${uid}-treat`} label="Cách tính vào sổ công ty" hint={canDecideTreatment ? treatmentHelp[form.bookTreatment] : "Chỉ chủ công ty quyết định mục này. Mặc định: chưa quyết định."}>
                <select id={`${uid}-treat`} className={inputStyle} value={form.bookTreatment} disabled={!canDecideTreatment} onChange={(e) => set({ bookTreatment: e.target.value as Form["bookTreatment"] })}>
                  {Object.entries(treatmentLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
            </div>
            {similar && (
              <div role="alert" className="acct-warn mt-2">
                <p>Đã có tài khoản cùng ngân hàng và 4 số cuối: {similar.map((a) => `“${a.name}”`).join(", ")}. 4 số cuối trùng chưa chắc là cùng một tài khoản.</p>
                <div className="acct-actions mt-2">
                  <button type="button" className={buttonStyle} disabled={busy} onClick={() => setSimilar(null)}>Quay lại sửa</button>
                  <button type="button" className={primaryStyle} disabled={busy} onClick={() => { setSimilar(null); void save(true); }}>Đây là tài khoản khác: vẫn thêm</button>
                </div>
              </div>
            )}
            {errorCount > 0 && <p role="alert" className="acct-error mt-3 text-sm">Còn {errorCount} mục cần sửa (chữ đỏ ở trên).</p>}
            {error && <p role="alert" className="acct-alert mt-3">{error}</p>}
          </form>
        )}
      </Drawer>
    </section>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="acct-field">
      <label htmlFor={id} className="acct-label">{label}</label>
      {children}
      {error ? <p className="acct-error">{error}</p> : hint ? <p className="acct-hint">{hint}</p> : null}
    </div>
  );
}
