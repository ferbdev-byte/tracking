'use client';
import { useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/auth';
import '@/components/calm/dialogs/calm-dialogs.css';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
interface Status { enabled: boolean; mustKeep: boolean; recoveryLeft: number }
/** "ABCDEFGHIJ" → "ABCD EFGH IJ": a 32-letter key typed by hand is easier read in blocks; authenticator apps ignore the spaces. */
export const groupKey = (key: string) => (key.match(/.{1,4}/g) ?? []).join(' ');
/**
 * B116 GĐ3: mã hai lớp. Mỗi người tự bật: lấy khoá → nhập khoá vào ứng dụng xác thực → gõ mã 6 số → nhận 8 mã khôi phục (một lần).
 * SUPER_ADMIN, ACCOUNTANT đã bật thì không có nút tắt. Chữ to (16px), lời thường cho người mới.
 */
export default function TwoFactorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<{ key: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    dialog.current?.showModal(); setError(''); setCode(''); setPassword('');
    void authFetch(`${API}/api/v1/auth/2fa`).then(async (res) => {
      if (!res.ok) throw Error();
      setStatus(await res.json());
    }).catch(() => setError('Chưa tải được. Kiểm tra mạng rồi mở lại.'));
  }, [open, refresh]);
  async function call(path: string, body: object = {}) {
    setBusy(true); setError('');
    try {
      const res = await authFetch(`${API}/api/v1/auth/2fa/${path}`, { method: 'POST', body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Chưa làm được. Thử lại.'); return null; }
      return data;
    } catch { setError('Không kết nối được máy chủ.'); return null; } finally { setBusy(false); }
  }
  const close = () => { setSetup(null); setCodes([]); sessionStorage.removeItem('nhac-ma-hai-lop'); onClose(); };
  const big = { fontSize: 16, lineHeight: '24px' };
  // B121: inputs had no border; people did not see where to type
  const input = { ...big, padding: '8px 10px', width: '100%', maxWidth: 260, border: '1px solid var(--calm-border, #a1a1aa)', borderRadius: 8, background: '#fff' };
  const [copied, setCopied] = useState(false);
  return <dialog ref={dialog} onCancel={close} aria-labelledby="totp-title" className="fp-calm calm-ses-dialog">
    <div className="calm-dlg-h">
      <h2 id="totp-title" className="calm-dlg-title">Mã hai lớp khi đăng nhập</h2>
      <button type="button" className="calm-dlg-btn calm-dlg-btn--sm" onClick={close}>Đóng</button>
    </div>
    <div className="calm-dlg-b" style={big}>
      <p style={{ margin: 0 }}>Màn này để bật thêm một lớp khoá: ngoài mật khẩu, khi đăng nhập phải gõ mã 6 số trên điện thoại.</p>
      {error && <div role="alert" className="calm-dlg-alert">{error}</div>}
      {codes.length > 0 ? <>
        <p style={{ margin: 0 }}><b>Đã bật.</b> Chép 8 mã dưới đây ra giấy, cất kỹ. Mất điện thoại thì gõ một mã thay cho mã 6 số. Mỗi mã dùng một lần. Mã chỉ hiện lần này.</p>
        <pre style={{ ...big, margin: 0, padding: 12, background: 'var(--calm-surface-2, #f4f4f5)', borderRadius: 8 }}>{codes.join('\n')}</pre>
        <button type="button" className="calm-dlg-btn calm-dlg-btn--sm" onClick={() => {
          void navigator.clipboard?.writeText(codes.join('\n')).then(() => setCopied(true), () => setError('Máy không cho sao chép. Chép tay ra giấy.'));
        }}>{copied ? 'Đã sao chép 8 mã' : 'Sao chép 8 mã'}</button>
        <button type="button" className="calm-dlg-btn" onClick={() => { setCodes([]); setCopied(false); setRefresh((n) => n + 1); }}>Tôi đã chép xong</button>
      </> : !status ? <div role="status" className="calm-dlg-status">Đang tải…</div>
      : setup ? <>
        <p style={{ margin: 0 }}>1. Mở ứng dụng xác thực (Google Authenticator hoặc Microsoft Authenticator), chọn thêm tài khoản, chọn <b>Nhập khoá</b>.</p>
        <p className="calm-dlg-caption" style={{ margin: 0 }}>Chưa có ứng dụng thì cài Google Authenticator từ CH Play (Android) hoặc App Store (iPhone), miễn phí.</p>
        <p style={{ margin: 0 }}>2. Gõ khoá này. Khoá chia nhóm 4 chữ cho dễ đọc, gõ liền cũng được:</p>
        <code style={{ ...big, fontWeight: 600, letterSpacing: 1, userSelect: 'all', wordSpacing: 6 }}>{groupKey(setup.key)}</code>
        <p style={{ margin: 0 }}>3. Gõ mã 6 số ứng dụng đang hiện:</p>
        <input aria-label="Mã 6 số" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={input} />
        <button type="button" disabled={busy || code.length !== 6} className="calm-dlg-btn" onClick={async () => {
          const data = await call('enable', { code });
          if (data?.recoveryCodes) { setSetup(null); setCode(''); setCodes(data.recoveryCodes); }
        }}>Xác nhận và bật</button>
      </> : !status.enabled ? <>
        <p style={{ margin: 0 }}>Trạng thái: <b>chưa bật</b>.{status.mustKeep ? ' Vai của bạn giữ tiền hoặc quyền cao nhất: nên bật. Bật rồi thì không tắt được.' : ' Bật hay không là tuỳ bạn.'}</p>
        <label style={{ display: 'grid', gap: 4 }}>Mật khẩu đăng nhập
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={input} /></label>
        <button type="button" disabled={busy || !password} className="calm-dlg-btn" onClick={async () => { const d = await call('setup', { password }); if (d?.key) { setPassword(''); setSetup(d); } }}>Bật mã hai lớp</button>
      </> : <>
        <p style={{ margin: 0 }}>Trạng thái: <b>đã bật</b>. Còn {status.recoveryLeft} mã khôi phục.</p>
        <label style={{ display: 'grid', gap: 4 }}>Mã 6 số trong ứng dụng (hoặc một mã khôi phục)
          <input autoComplete="one-time-code" maxLength={11} value={code} onChange={(e) => setCode(e.target.value.trim())} style={input} /></label>
        <button type="button" disabled={busy || code.length < 6} className="calm-dlg-btn" onClick={async () => {
          const d = await call('recovery', { code }); if (d?.recoveryCodes) { setCode(''); setCodes(d.recoveryCodes); }
        }}>Lấy 8 mã khôi phục mới</button>
        <label style={{ display: 'grid', gap: 4 }}>Mật khẩu (để đổi điện thoại hoặc tắt)
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={input} /></label>
        <button type="button" disabled={busy || code.length < 6 || !password} className="calm-dlg-btn" onClick={async () => {
          const d = await call('setup', { password, code }); if (d?.key) { setCode(''); setPassword(''); setSetup(d); }
        }}>Đổi điện thoại</button>
        {!status.mustKeep && <>
          <button type="button" disabled={busy || code.length < 6 || !password} className="calm-dlg-btn calm-dlg-btn--danger-outline" onClick={async () => {
            const d = await call('disable', { code, password }); if (d) { setCode(''); setPassword(''); setRefresh((n) => n + 1); }
          }}>Tắt mã hai lớp</button>
        </>}
        {status.mustKeep && <p className="calm-dlg-caption" style={{ margin: 0 }}>Vai của bạn phải giữ mã hai lớp. Mất cả điện thoại lẫn mã khôi phục thì nhờ Quản trị cao nhất gỡ.</p>}
      </>}
    </div>
  </dialog>;
}
