'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { setToken } from '../../lib/auth';
import { AlertCircle, Check, Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import '../../components/calm/sys/calm-login.css';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const ROLE_DENIED_MESSAGE = 'Bạn không có quyền truy cập FieldPulse Admin';

/** What the product does, shown beside the form on wide screens (plain facts, no decoration). */
const FACTS = [
  'Chấm công theo ca, vị trí GPS và ảnh hiện trường',
  'Công & Lương: bảng công tháng và phiếu lương',
  'Kế toán: thu chi, tạm ứng, sao kê và đối soát',
];

/**
 * Đăng nhập (SH-031…SH-040, SH-044) — web restyle 06/11/2026 (taste-skill): trang sáng, một thẻ form, không hiệu ứng 3D
 * hay chữ chạy, không chờ hoạt cảnh trước khi chuyển trang. Giữ nguyên: ô nhập + autocomplete, nút hiện/ẩn mật khẩu,
 * ghi nhớ đăng nhập (mặc định bật), thông báo lỗi / không đủ quyền, ACCOUNTANT vào thẳng /accounting.
 */
export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [successTarget, setSuccessTarget] = useState<string | null>(null);

  // SH-035…SH-040
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Đăng nhập thất bại');
        return;
      }

      if (!['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(data.user?.role)) {
        setError(ROLE_DENIED_MESSAGE);
        return;
      }

      setToken(data.token, rememberMe);
      // ACCOUNTANT has no dashboard: go straight to accounting, so the dashboard never mounts and calls APIs it may not use
      const target = data.user?.role === 'ACCOUNTANT' ? '/accounting' : '/';
      setSuccessTarget(target);
      router.push(target);
    } catch {
      setError('Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
    }
  };

  const isSuccess = successTarget !== null;
  const hasError = !!error;

  return (
    <div className="fp-calm calm-login">
      <div className="calm-login-wrap">
        <section className="calm-login-intro" aria-label="Giới thiệu FieldPulse">
          <div className="calm-login-brand">
            <span className="calm-login-mark" aria-hidden="true">FP</span>
            <span className="calm-login-brand-name">FieldPulse</span>
          </div>
          <p className="calm-login-tagline">Hệ thống giám sát nhân sự &amp; ca làm việc thời gian thực.</p>
          <ul className="calm-login-facts">
            {FACTS.map((fact) => (
              <li key={fact}>
                <Check size={16} aria-hidden="true" />
                {fact}
              </li>
            ))}
          </ul>
        </section>

        <form onSubmit={handleLogin} className="calm-login-card" noValidate aria-labelledby="login-h">
          <h1 id="login-h" className="calm-login-h1">Đăng nhập</h1>
          <p className="calm-login-sub">Dùng tài khoản quản trị, kế toán hoặc IT.</p>

          {/* Error Banner (SH-036, SH-037, SH-040) */}
          {error && (
            <div className={`calm-login-alert${error === ROLE_DENIED_MESSAGE ? ' calm-login-alert--warn' : ''}`} role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          {/* Username (SH-031) */}
          <div className="calm-login-field">
            <label htmlFor="username" className="calm-login-label">Tên đăng nhập</label>
            <div className="calm-login-control">
              <User size={16} aria-hidden="true" className="calm-login-icon" />
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                autoComplete="username"
                required
                aria-invalid={hasError || undefined}
                className="calm-login-input"
              />
            </div>
          </div>

          {/* Password (SH-032, SH-033) */}
          <div className="calm-login-field">
            <label htmlFor="password" className="calm-login-label">Mật khẩu</label>
            <div className="calm-login-control">
              <Lock size={16} aria-hidden="true" className="calm-login-icon" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
                aria-invalid={hasError || undefined}
                className="calm-login-input has-eye"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={showPassword}
                className="calm-login-eye"
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Remember Me (SH-034) */}
          <div>
            <label htmlFor="login-remember-me" className="calm-login-check">
              <input id="login-remember-me" type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
              <span>Ghi nhớ đăng nhập</span>
            </label>
            <p className="calm-login-hint">
              {rememberMe ? 'Bật: giữ đăng nhập qua các tab và lần mở sau.' : 'Tắt: chỉ đăng nhập trong tab này.'}
            </p>
          </div>

          {/* Submit (SH-035, SH-039) */}
          <button type="submit" id="login-submit" disabled={loading || isSuccess} className="calm-login-submit">
            {loading ? (
              <span className="calm-login-submit-label">
                <span className="calm-login-spinner" aria-hidden="true" />
                Đang đăng nhập...
              </span>
            ) : isSuccess ? (
              <span className="calm-login-submit-label">
                <ShieldCheck size={16} aria-hidden="true" />
                Xác thực thành công
              </span>
            ) : (
              <span className="calm-login-submit-label">Đăng nhập</span>
            )}
          </button>
          {isSuccess && (
            <p className="calm-login-ok" role="status">
              {successTarget === '/accounting' ? 'Đang chuyển vào Kế toán…' : 'Đang chuyển về Bảng điều khiển…'}
            </p>
          )}
        </form>
      </div>

      {/* Footer (SH-044) */}
      <p className="calm-login-footer">FieldPulse Admin · Chỉ dành cho Quản trị viên</p>
    </div>
  );
}
