'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authFetch, setToken } from '../../lib/auth';
import { User, Lock, ShieldCheck, Radar } from 'lucide-react';
import CommandCenterGlobeCanvas from '../../components/three/CommandCenterGlobeCanvas';
import TextScramble from '../../components/ui/TextScramble';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function LoginPage() {
  const router = useRouter();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [cardShake, setCardShake] = useState(false);
  const [isErrorFlash, setIsErrorFlash] = useState(false);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    // Parallax mouse position in range [-1, 1]
    const x = (e.clientX / window.innerWidth) * 2 - 1;
    const y = -(e.clientY / window.innerHeight) * 2 + 1;
    setMousePos({ x, y });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsErrorFlash(false);

    if (!username.trim() || !password) {
      setError('Vui lòng nhập tên đăng nhập và mật khẩu');
      setCardShake(true);
      setIsErrorFlash(true);
      setTimeout(() => setCardShake(false), 600);
      return;
    }

    setLoading(true);

    try {
      const res = await authFetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || 'Đăng nhập thất bại');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      const role = data.data?.user?.role || data.user?.role;
      if (role !== 'ADMIN' && role !== 'IT' && role !== 'SUPER_ADMIN') {
        setError('Tài khoản này không có quyền truy cập trang quản trị');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      const token = data.data?.token || data.token;
      if (!token) {
        setError('Không nhận được token xác thực');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      setToken(token);
      setIsSuccess(true);

      // Smooth transition after camera warp zoom (~750ms)
      setTimeout(() => {
        router.push('/');
      }, 750);
    } catch {
      setError('Không thể kết nối đến máy chủ');
      setIsErrorFlash(true);
      setCardShake(true);
      setTimeout(() => setCardShake(false), 600);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className="w-full h-[100dvh] max-h-[100dvh] overflow-y-auto lg:overflow-hidden select-none relative"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      {/* Subtle Cyber Grid Overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(250,93,25,0.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(250,93,25,0.025) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />

      {/* Success Flash Overlay */}
      {isSuccess && (
        <div
          className="absolute inset-0 z-50 pointer-events-none transition-opacity duration-700 bg-gradient-to-t from-orange-500/25 via-transparent to-white/10 animate-pulse"
        />
      )}

      {/* Main Symmetric 2-Column Split Screen Grid (1fr 1fr, 100dvh) */}
      <div className="relative z-10 w-full h-full min-h-full grid grid-cols-1 lg:grid-cols-2">
        {/* ============================================================== */}
        {/* LEFT COLUMN: Login Card (Vertically & Horizontally Centered)   */}
        {/* ============================================================== */}
        <div className="flex items-center justify-center p-6 sm:p-8 lg:p-12 h-full w-full relative z-10">
          <div
            className={`relative w-full max-w-[420px] backdrop-blur-2xl transition-transform duration-300 ${
              cardShake ? 'animate-fp-shake' : ''
            }`}
            style={{
              background: 'rgba(24, 24, 27, 0.90)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: 'var(--fp-radius-xl, 24px)',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(250, 93, 25, 0.15)',
              padding: '36px 32px',
            }}
          >
            {/* Brand Logo & Scramble Title */}
            <div className="flex flex-col items-center mb-7">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3 relative group"
                style={{
                  background: 'linear-gradient(135deg, #fa5d19 0%, #ea580c 100%)',
                  boxShadow: '0 10px 25px rgba(250, 93, 25, 0.35)',
                }}
              >
                <Radar size={28} className="text-white animate-spin-slow" strokeWidth={2.5} aria-hidden="true" />
                <div className="absolute -inset-1 rounded-2xl bg-orange-500/20 blur-sm pointer-events-none" />
              </div>
              <h1
                className="text-2xl font-black tracking-tight"
                style={{ color: 'var(--fp-text-primary)' }}
              >
                FieldPulse
              </h1>
              <p
                className="text-xs mt-1 font-semibold tracking-wider uppercase flex items-center gap-1.5"
                style={{ color: 'var(--fp-accent)' }}
              >
                <ShieldCheck size={13} />
                <TextScramble text="Admin Command Center" duration={0.9} />
              </p>
            </div>

            {/* Login Form */}
            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              {/* Username Input */}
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
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none"
                    style={{ color: 'var(--fp-text-muted)' }}
                    aria-hidden="true"
                  />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="admin"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading || isSuccess}
                    className="w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl border outline-none transition-all placeholder:text-zinc-600 focus:border-[#fa5d19] focus:ring-1 focus:ring-[#fa5d19]/40"
                    style={{
                      background: 'rgba(9, 9, 11, 0.65)',
                      borderColor: 'rgba(255, 255, 255, 0.08)',
                      color: 'var(--fp-text-primary)',
                    }}
                  />
                </div>
              </div>

              {/* Password Input */}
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
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none"
                    style={{ color: 'var(--fp-text-muted)' }}
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onFocus={() => setIsPasswordFocused(true)}
                    onBlur={() => setIsPasswordFocused(false)}
                    disabled={loading || isSuccess}
                    className="w-full text-sm pl-10 pr-3.5 py-2.5 rounded-xl border outline-none transition-all placeholder:text-zinc-600 focus:border-[#fa5d19] focus:ring-1 focus:ring-[#fa5d19]/40"
                    style={{
                      background: 'rgba(9, 9, 11, 0.65)',
                      borderColor: 'rgba(255, 255, 255, 0.08)',
                      color: 'var(--fp-text-primary)',
                    }}
                  />
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div
                  className="p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 animate-fp-shake"
                  style={{
                    background: 'rgba(239, 68, 68, 0.12)',
                    borderColor: 'rgba(239, 68, 68, 0.35)',
                    color: '#fca5a5',
                  }}
                  role="alert"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                  <p className="text-sm" style={{ color: '#f87171' }}>{error}</p>
                </div>
              )}

              {/* Submit Button with futuristic shimmer */}
              <button
                type="submit"
                id="login-submit"
                disabled={loading || isSuccess}
                className="relative overflow-hidden w-full mt-3 py-3 px-4 rounded-xl font-bold text-sm text-white transition-all transform active:scale-95 disabled:opacity-70 shadow-lg cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, #fa5d19 0%, #ea580c 100%)',
                  boxShadow: '0 8px 24px rgba(250, 93, 25, 0.35)',
                }}
              >
                {loading && (
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-shimmer"
                    style={{
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 1.5s infinite linear',
                    }}
                  />
                )}
                {loading ? (
                  <span className="relative flex items-center justify-center gap-2">
                    <span
                      className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"
                      aria-hidden="true"
                    />
                    Đang đăng nhập...
                  </span>
                ) : isSuccess ? (
                  <span className="relative flex items-center justify-center gap-2">
                    <ShieldCheck size={16} />
                    Xác thực thành công
                  </span>
                ) : (
                  <span className="relative">Đăng nhập</span>
                )}
              </button>
            </form>

            {/* Footer Notice */}
            <p
              className="text-center text-[10px] mt-6 font-medium tracking-wide"
              style={{ color: 'var(--fp-text-muted)' }}
            >
              FieldPulse Admin · Chỉ dành cho Quản trị viên
            </p>
          </div>
        </div>

        {/* ============================================================== */}
        {/* RIGHT COLUMN: 3D Stage (Symmetric, Fully Contained Frame)      */}
        {/* ============================================================== */}
        <div className="flex items-center justify-center p-6 sm:p-8 lg:p-12 h-[340px] lg:h-full w-full relative z-10">
          {/* Glass Stage Frame: Overflow Hidden, Rounded, Contained Globe */}
          <div
            className="relative w-full max-w-[480px] h-[320px] lg:h-[520px] rounded-3xl overflow-hidden border border-white/10 bg-[#0c0c0e]/95 backdrop-blur-xl shadow-2xl flex items-center justify-center"
            style={{
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
            }}
          >
            {/* Top Stage Header Chip (Outside Globe area, no overlap) */}
            <div className="absolute top-4 left-5 right-5 z-20 flex items-center justify-between pointer-events-none">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900/80 border border-zinc-800 backdrop-blur-md">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  LIVE TRACKING
                </span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 tracking-wider">
                ORBITAL STAGE 01
              </span>
            </div>

            {/* Canvas WebGL: Centered inside Stage Frame */}
            <div className="relative w-full h-full flex items-center justify-center">
              <CommandCenterGlobeCanvas
                isPasswordFocused={isPasswordFocused}
                isSuccess={isSuccess}
                isError={isErrorFlash}
                mousePos={mousePos}
                className="w-full h-full"
              />
            </div>

            {/* Bottom Status Text: Below Globe, Centered, Outside Canvas Area */}
            <div className="absolute bottom-4 left-5 right-5 z-20 flex flex-col items-center gap-1 text-center pointer-events-none">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900/90 border border-zinc-800/90 backdrop-blur-md shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-[10px] sm:text-[11px] font-mono font-bold tracking-wider uppercase text-zinc-200">
                  VỆ TINH ĐỊA CẦU HOẠT ĐỘNG
                </span>
              </div>
              <p className="text-[10px] font-mono text-zinc-400 max-w-xs leading-relaxed">
                Hệ thống giám sát nhân sự & ca làm việc thời gian thực.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
