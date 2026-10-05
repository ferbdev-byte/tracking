'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { setToken } from '../../lib/auth';
import { Radar, Lock, User, AlertCircle, Eye, EyeOff } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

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

      if (data.user?.role !== 'ADMIN' && data.user?.role !== 'IT' && data.user?.role !== 'SUPER_ADMIN') {
        setError('Bạn không có quyền truy cập FieldPulse Admin');
        return;
      }

      setToken(data.token, rememberMe);
      router.push('/');
    } catch {
      setError('Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex-1 w-full min-h-screen flex items-center justify-center relative overflow-hidden"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      {/* Background grid pattern */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(59,130,246,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(59,130,246,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Ambient glow */}
      <div
        aria-hidden="true"
        className="absolute pointer-events-none"
        style={{
          top: '20%',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '600px',
          height: '400px',
          background: 'radial-gradient(ellipse at center, rgba(59,130,246,0.06) 0%, transparent 70%)',
          filter: 'blur(40px)',
        }}
      />

      {/* Login Card */}
      <div
        className="relative w-full max-w-sm mx-4 animate-fp-fade-up"
        style={{
          background: 'var(--fp-bg-panel)',
          border: '1px solid var(--fp-border-strong)',
          borderRadius: 'var(--fp-radius-lg)',
          boxShadow: 'var(--fp-shadow-lg)',
          padding: '36px 32px',
        }}
      >
        {/* Brand */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
            style={{
              background: 'var(--fp-accent)',
              boxShadow: '0 8px 24px var(--fp-accent-glow)',
            }}
          >
            <Radar size={26} className="text-white" strokeWidth={2.5} aria-hidden="true" />
          </div>
          <h1
            className="text-xl font-black tracking-tight"
            style={{ color: 'var(--fp-text-primary)' }}
          >
            FieldPulse
          </h1>
          <p
            className="text-sm mt-1 font-medium"
            style={{ color: 'var(--fp-text-muted)' }}
          >
            Admin Command Center
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4" noValidate>
          {/* Username */}
          <div className="space-y-1.5">
            <label
              htmlFor="username"
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: 'var(--fp-text-muted)' }}
            >
              Tên đăng nhập
            </label>
            <div className="relative">
              <User
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--fp-text-muted)' }}
                aria-hidden="true"
              />
              <input
                id="username"
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                required
                autoComplete="username"
                className="fp-input"
                style={{ paddingLeft: '34px' }}
                placeholder="username"
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: 'var(--fp-text-muted)' }}
            >
              Mật khẩu
            </label>
            <div className="relative">
              <Lock
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--fp-text-muted)' }}
                aria-hidden="true"
              />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="fp-input"
                style={{ paddingLeft: '34px', paddingRight: '36px' }}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5"
                style={{ color: 'var(--fp-text-muted)' }}
              >
                {showPassword ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Remember Me */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2.5 cursor-pointer group">
              <div className="relative flex items-center justify-center">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="peer sr-only"
                />
                <div 
                  className="w-4 h-4 border rounded transition-all flex items-center justify-center group-hover:border-blue-400"
                  style={{
                    borderColor: rememberMe ? 'var(--fp-accent)' : 'var(--fp-border-strong)',
                    background: rememberMe ? 'var(--fp-accent)' : 'transparent',
                  }}
                >
                  <svg 
                    className="w-3 h-3 text-white transition-transform" 
                    style={{ transform: rememberMe ? 'scale(1)' : 'scale(0)' }}
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
              <span className="text-[12px] font-medium select-none" style={{ color: 'var(--fp-text-primary)' }}>
                Ghi nhớ đăng nhập
              </span>
            </label>
          </div>

          {/* Error */}
          {error && (
            <div
              className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg animate-fp-fade-up"
              role="alert"
              style={{
                background: 'var(--fp-offline-bg)',
                border: '1px solid rgba(239,68,68,0.25)',
              }}
            >
              <AlertCircle size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--fp-offline)' }} aria-hidden="true" />
              <p className="text-sm" style={{ color: '#f87171' }}>{error}</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            id="login-submit"
            disabled={loading}
            className="btn-primary w-full mt-2"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span
                  className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                  aria-hidden="true"
                />
                Đang đăng nhập...
              </span>
            ) : 'Đăng nhập'}
          </button>
        </form>

        {/* Footer */}
        <p
          className="text-center text-[10px] mt-6 font-medium"
          style={{ color: 'var(--fp-text-muted)' }}
        >
          FieldPulse Admin · Chỉ dành cho Quản trị viên
        </p>
      </div>
    </div>
  );
}
