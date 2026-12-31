'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import { CONTRACTS_HOME, isContractsOnly, setToken } from '../../lib/auth';
import { PUNCH_TOKEN_KEY } from '../../lib/chamCong';
import { Lock, User, AlertCircle, ShieldCheck } from '@/icons';
import ScrambleText from '../../components/fx/ScrambleText';
import AnimatedLogo from '../../components/login/AnimatedLogo';
import SciFiInput from '../../components/login/SciFiInput';
import BurstCheckbox from '../../components/login/BurstCheckbox';
import AppDownload from '../../components/login/AppDownload';
import { useGfxQuality } from '../../components/three/hooks/useGfxQuality';
import { useReducedMotion } from '../../components/three/hooks/useReducedMotion';
import '../../components/calm/sys/calm-login.css';

const CommandCenterGlobeCanvas = dynamic(
  () => import('../../components/three/CommandCenterGlobeCanvas'),
  {
    ssr: false,
    loading: () => (
      <div className="calm-login-globe-fallback" aria-hidden="true">
        <span />
      </div>
    ),
  }
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const ROLE_DENIED_MESSAGE = 'Bạn không có quyền truy cập Bảo Long Scrap Hub';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  // Mã hai lớp: chỉ hiện ô này khi máy chủ báo tài khoản đã bật (TOTP_REQUIRED)
  const [needTotp, setNeedTotp] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // 3D Scene Interactive states (SH-041, SH-042)
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isErrorFlash, setIsErrorFlash] = useState(false);
  const [cardShake, setCardShake] = useState(false);
  const mousePosRef = useRef({ x: 0, y: 0 });

  const formRef = useRef<HTMLFormElement>(null);
  const { tier } = useGfxQuality();
  const prefersReduced = useReducedMotion();
  const isMinimalFx = tier === 'off' || prefersReduced;

  // Intro Stagger animation from bottom up (60ms/item) — bỏ khi minimal FX (SH-046)
  useEffect(() => {
    if (!formRef.current || isMinimalFx) return;

    const items = formRef.current.querySelectorAll('.login-form-stagger');
    if (items.length > 0) {
      gsap.fromTo(
        items,
        { opacity: 0, y: 16 },
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }
  }, [isMinimalFx]);

  // Mouse move parallax tracking — chỉ ghi ref, không re-render (login-motion-budget)
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { clientX, clientY, currentTarget } = e;
    const { width, height } = currentTarget.getBoundingClientRect();
    const x = (clientX / width) * 2 - 1;
    const y = -(clientY / height) * 2 + 1;
    mousePosRef.current = { x, y };
  };

  // SH-035…SH-040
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
        body: JSON.stringify(needTotp ? { username, password, totpCode } : { username, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.code === 'TOTP_REQUIRED' || data.code === 'TOTP_INVALID') { setNeedTotp(true); setTotpCode(''); }
        setError(data.error || 'Đăng nhập thất bại');
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      // Văn phòng has no admin web: its token goes under the staff key (as at /cham-cong) and it lands on its tasks page.
      if (data.user?.role === 'OFFICE') {
        localStorage.setItem(PUNCH_TOKEN_KEY, data.token);
        router.push('/cong-viec');
        return;
      }

      if (!['ADMIN', 'IT', 'SUPER_ADMIN', 'ACCOUNTANT'].includes(data.user?.role) && !isContractsOnly(data.user?.role)) {
        setError(ROLE_DENIED_MESSAGE);
        setIsErrorFlash(true);
        setCardShake(true);
        setTimeout(() => setCardShake(false), 600);
        return;
      }

      // Success trigger 3D camera warp dive (~700ms)
      setIsSuccess(true);
      setToken(data.token, rememberMe);
      if (data.totpReminder) sessionStorage.setItem('nhac-ma-hai-lop', '1');

      // Transition smoothly within 750ms
      // ACCOUNTANT has no dashboard: go straight to accounting, so the dashboard never mounts and calls APIs it may not use
      setTimeout(() => {
        // Quản lý has only Hồ sơ và hợp đồng on the web (B266)
        if (isContractsOnly(data.user?.role)) router.push(CONTRACTS_HOME);
        else router.push(data.user?.role === 'ACCOUNTANT' ? '/accounting' : '/');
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

  const hasError = isErrorFlash || !!error;

  return (
    <div onMouseMove={handleMouseMove} className="fp-calm calm-login">
      {/* 3D WebGL Background (SH-041): tier off / không WebGL → gradient tĩnh; dừng khi ẩn tab */}
      <div className="calm-login-globe">
        <CommandCenterGlobeCanvas
          isPasswordFocused={isPasswordFocused}
          isSuccess={isSuccess}
          isError={isErrorFlash}
          mousePosRef={mousePosRef}
        />
      </div>

      {/* Lưới + ánh sáng nền (trang trí) */}
      <div aria-hidden="true" className="calm-login-grid" />
      <div aria-hidden="true" className="calm-login-glow" />

      {/* Success Flash Overlay (SH-039) */}
      {isSuccess && !isMinimalFx && <div aria-hidden="true" className="calm-login-flash" />}

      <div className="calm-login-wrap">
        {/* Left: thương hiệu + thẻ form */}
        <div className="calm-login-col">
          <div className="calm-login-brand">
            <AnimatedLogo
              isPasswordFocused={isPasswordFocused}
              isSuccess={isSuccess}
              isError={isErrorFlash}
              mousePosRef={mousePosRef}
            />
            <div>
              <div className="calm-login-brand-name">
                <ScrambleText
                  text="Bảo Long Scrap Hub"
                  loop={false}
                  duration={1200}
                  monospace={false}
                  settledColor="#ffffff"
                  scrambleColor="rgba(255,255,255,0.55)"
                  flashColor="#ffffff"
                />
              </div>
              <div className="calm-login-brand-sub">
                <ShieldCheck size={13} aria-hidden="true" />
                <ScrambleText
                  text="TRUNG TÂM QUẢN TRỊ"
                  loop={true}
                  loopDelay={7000}
                  duration={1400}
                  scrambleColor="rgba(255,255,255,0.45)"
                  settledColor="rgba(255,255,255,0.7)"
                  flashColor="#ffffff"
                />
              </div>
            </div>
          </div>

          <form
            ref={formRef}
            onSubmit={handleLogin}
            className={`calm-login-card${hasError ? ' is-error' : ''}${cardShake ? ' is-shake' : ''}`}
            noValidate
            aria-labelledby="login-h"
          >
            <h1 id="login-h" className="calm-login-h1 login-form-stagger">Đăng nhập</h1>

            {/* Error Banner (SH-036, SH-037, SH-040) */}
            {error && (
              <div className={`calm-login-alert${error === ROLE_DENIED_MESSAGE ? ' calm-login-alert--warn' : ''} login-form-stagger`} role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}

            {/* Username (SH-031) */}
            <div className="login-form-stagger">
              <SciFiInput
                id="username"
                type="text"
                label="Tên đăng nhập"
                value={username}
                onChange={setUsername}
                placeholder="username"
                icon={<User size={14} />}
                autoComplete="username"
                required
                hasError={hasError}
              />
            </div>

            {/* Password (SH-032, SH-033) */}
            <div className="login-form-stagger">
              <SciFiInput
                id="password"
                type="password"
                label="Mật khẩu"
                value={password}
                onChange={setPassword}
                placeholder="••••••••"
                icon={<Lock size={14} />}
                autoComplete="current-password"
                required
                hasError={hasError}
                onFocusChange={setIsPasswordFocused}
              />
            </div>

            {needTotp && (
              <div className="login-form-stagger">
                <SciFiInput
                  id="totp-code"
                  type="text"
                  label="Mã 6 số trong ứng dụng xác thực"
                  value={totpCode}
                  onChange={setTotpCode}
                  placeholder="123456"
                  icon={<Lock size={14} />}
                  autoComplete="one-time-code"
                  required
                  hasError={hasError}
                />
                <p className="calm-login-hint">Mất điện thoại thì nhập một mã khôi phục (dạng XXXXX-XXXXX).</p>
              </div>
            )}

            {/* Remember Me (SH-034) */}
            <div className="login-form-stagger">
              <BurstCheckbox id="login-remember-me" checked={rememberMe} onChange={setRememberMe} label="Ghi nhớ đăng nhập" />
              <p className="calm-login-hint">
                {rememberMe ? 'Bật: giữ đăng nhập qua các tab và lần mở sau.' : 'Tắt: chỉ đăng nhập trong tab này.'}
              </p>
            </div>

            {/* Submit (SH-035, SH-039) */}
            <button
              type="submit"
              id="login-submit"
              disabled={loading || isSuccess}
              className={`calm-login-submit login-form-stagger${isSuccess ? ' is-success' : ''}`}
            >
              {!loading && !isSuccess && !isMinimalFx && (
                <span className="calm-login-sheen" aria-hidden="true"><span /></span>
              )}
              {loading && !isMinimalFx && <span className="calm-login-shimmer" aria-hidden="true" />}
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
            {isSuccess && <p className="calm-login-ok" role="status">Đang chuyển về Bảng điều khiển…</p>}
          </form>

          {/* Ứng dụng điện thoại (09/11/2026): Android và iPhone */}
          <AppDownload />

          {/* Footer (SH-044) */}
          <p className="calm-login-footer">Bảo Long Scrap Hub · Chỉ dành cho Quản trị viên</p>
        </div>

        {/* Right: Mission status readout (Desktop only, SH-043) */}
        <div className="calm-login-side">
          <span className="calm-login-pill">
            <i aria-hidden="true" />
            <ScrambleText
              text="HỆ THỐNG ĐANG HOẠT ĐỘNG"
              loop={false}
              duration={1300}
              settledColor="#ffffff"
              scrambleColor="rgba(255,255,255,0.5)"
              flashColor="#ffffff"
            />
          </span>
          <p>Chấm công, kế toán, lương và website của Bảo Long Scrap, trong một hệ thống.</p>
        </div>
      </div>
    </div>
  );
}
