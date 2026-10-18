'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { setToken } from '../../lib/auth';
import { Radar, Lock, User, AlertCircle, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import ScrambleText from '../../components/fx/ScrambleText';

const CommandCenterGlobeCanvas = dynamic(
  () => import('../../components/three/CommandCenterGlobeCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center opacity-30">
        <div className="w-64 h-64 rounded-full border border-orange-500/20 animate-pulse" />
      </div>
    ),
  }
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // 3D Scene Interactive states
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isErrorFlash, setIsErrorFlash] = useState(false);
  const [cardShake, setCardShake] = useState(false);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // Mouse move parallax tracking
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { clientX, clientY, currentTarget } = e;
    const { width, height } = currentTarget.getBoundingClientRect();
    const x = (clientX / width) * 2 - 1;
    const y = -(clientY / height) * 2 + 1;
    setMousePos({ x, y });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    setIsErrorFlash(false);
    setCardShake(false);

    try {
      const res = await fetch(`${API_URL}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Đăng nhập thất bại');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      if (data.user?.role !== 'ADMIN' && data.user?.role !== 'IT' && data.user?.role !== 'SUPER_ADMIN') {
        setError('Bạn không có quyền truy cập FieldPulse Admin');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      // Success trigger 3D camera warp dive (~700ms)
      setIsSuccess(true);
      setToken(data.token, rememberMe);

      // Transition smoothly within 750ms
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
      className="flex-1 w-full min-h-screen flex items-center justify-center relative overflow-hidden select-none"
      style={{ background: 'var(--fp-bg-base)' }}
    >
      {/* 3D WebGL Background / Side Display: Fullscreen, no horizontal canvas clipping */}
      <div
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
        style={{
          opacity: 0.95,
          transition: 'opacity 0.5s ease',
        }}
      >
        <CommandCenterGlobeCanvas
          isPasswordFocused={isPasswordFocused}
          isSuccess={isSuccess}
          isError={isErrorFlash}
          mousePos={mousePos}
        />
      </div>

      {/* Cyber Grid Overlay */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(250,93,25,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(250,93,25,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
        }}
      />

      {/* Ambient Glow */}
      <div
        aria-hidden="true"
        className="absolute pointer-events-none z-0"
        style={{
          top: '25%',
          left: '25%',
          transform: 'translateX(-50%)',
          width: '550px',
          height: '450px',
          background: 'radial-gradient(ellipse at center, rgba(250,93,25,0.08) 0%, transparent 70%)',
          filter: 'blur(50px)',
        }}
      />

      {/* Success Flash Overlay */}
      {isSuccess && (
        <div
          className="absolute inset-0 z-50 pointer-events-none transition-opacity duration-700 bg-gradient-to-t from-orange-500/20 via-transparent to-white/10 animate-pulse"
        />
      )}

      {/* Container with responsive positioning */}
      <div className="relative z-10 w-full max-w-[1550px] mx-auto px-6 sm:px-10 lg:pl-16 xl:pl-20 lg:pr-12 flex items-center justify-between">
        {/* Left Side: Login Card */}
        <div
          className={`relative w-full max-w-md mx-auto lg:mx-0 backdrop-blur-2xl transition-transform duration-300 ${
            cardShake ? 'animate-fp-shake' : ''
          }`}
          style={{
            background: 'rgba(24, 24, 27, 0.88)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 'var(--fp-radius-xl)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(250, 93, 25, 0.15)',
            padding: '38px 34px',
          }}
        >
          {/* Brand */}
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
              <ScrambleText
                text="FieldPulse"
                loop={false}
                duration={1200}
                monospace={false}
                className="text-2xl font-black tracking-tight"
                settledColor="var(--fp-text-primary)"
                scrambleColor="#a1a1aa"
                flashColor="#ffffff"
              />
            </h1>
            <p
              className="text-xs mt-1 font-semibold tracking-wider uppercase flex items-center gap-1.5"
              style={{ color: 'var(--fp-accent)' }}
            >
              <ShieldCheck size={13} className="shrink-0" />
              <ScrambleText
                text="ADMIN COMMAND CENTER"
                loop={true}
                loopDelay={7000}
                duration={1400}
                className="text-xs font-semibold tracking-wider uppercase"
                scrambleColor="#fdba74"
                settledColor="var(--fp-accent)"
                flashColor="#fed7aa"
              />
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
                  className="absolute left-3.5 top-1/2 -translate-y-1/2"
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
                  className="w-full px-3 py-2.5 rounded-xl text-sm transition-all outline-none"
                  style={{
                    paddingLeft: '38px',
                    background: 'rgba(9, 9, 11, 0.7)',
                    border: '1px solid var(--fp-border-mid)',
                    color: 'var(--fp-text-primary)',
                  }}
                  onFocus={e => {
                    e.currentTarget.style.borderColor = 'var(--fp-accent)';
                    e.currentTarget.style.boxShadow = '0 0 0 2px var(--fp-accent-glow)';
                  }}
                  onBlur={e => {
                    e.currentTarget.style.borderColor = 'var(--fp-border-mid)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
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
                  className="absolute left-3.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--fp-text-muted)' }}
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onFocus={e => {
                    setIsPasswordFocused(true);
                    e.currentTarget.style.borderColor = 'var(--fp-accent)';
                    e.currentTarget.style.boxShadow = '0 0 0 2px var(--fp-accent-glow)';
                  }}
                  onBlur={e => {
                    setIsPasswordFocused(false);
                    e.currentTarget.style.borderColor = 'var(--fp-border-mid)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                  required
                  autoComplete="current-password"
                  className="w-full px-3 py-2.5 rounded-xl text-sm transition-all outline-none"
                  style={{
                    paddingLeft: '38px',
                    paddingRight: '38px',
                    background: 'rgba(9, 9, 11, 0.7)',
                    border: '1px solid var(--fp-border-mid)',
                    color: 'var(--fp-text-primary)',
                  }}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:text-white transition-colors"
                  style={{ color: 'var(--fp-text-muted)' }}
                >
                  {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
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
                    className="w-4 h-4 border rounded transition-all flex items-center justify-center group-hover:border-orange-400"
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

            {/* Error Banner */}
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

          {/* Footer */}
          <p
            className="text-center text-[10px] mt-6 font-medium tracking-wide"
            style={{ color: 'var(--fp-text-muted)' }}
          >
            FieldPulse Admin · Chỉ dành cho Quản trị viên
          </p>
        </div>

        {/* Right Side: Mission status readout (Desktop only) */}
        <div className="hidden lg:flex flex-col items-end gap-3 text-right max-w-xs pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-zinc-900/60 border border-zinc-800 backdrop-blur-md">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <ScrambleText
              text="VỆ TINH ĐỊA CẦU HOẠT ĐỘNG"
              loop={false}
              duration={1300}
              className="text-[11px] font-mono text-zinc-300"
              settledColor="#d4d4d8"
              scrambleColor="#71717a"
              flashColor="#ffffff"
            />
          </div>
          <div className="text-[12px] font-mono text-zinc-500 leading-relaxed">
            Hệ thống giám sát nhân sự & ca làm việc thời gian thực.
          </div>
        </div>
      </div>
    </div>
  );
}

