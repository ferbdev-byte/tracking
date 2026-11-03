/* Lucian UX/UI Prompt #036 · MIT License (c) 2026 Seokwoooo · Password strength meter */
'use client';

import React, { useState, useId } from 'react';
import './lucian-036.css';

interface LucianPasswordStrengthProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  required?: boolean;
  name?: string;
  className?: string;
  showRules?: boolean;
}

const STRENGTH_LEVELS = [
  { label: 'Chưa nhập', color: 'var(--ux-line-2, #3f3f46)' },
  { label: 'Yếu', color: 'var(--fp-offline, #ef4444)' },
  { label: 'Trung bình', color: 'var(--fp-attention, #f97316)' },
  { label: 'Khá', color: 'var(--fp-stale, #eab308)' },
  { label: 'Mạnh', color: 'var(--ux-mint, #22c55e)' },
];

/**
 * Lucian UX/UI #036 - Password Strength Meter
 * Đo độ mạnh mật khẩu với thanh chuyển màu 4 cấp độ và phản hồi quy tắc trực quan.
 * Có nút toggle mí mắt ẩn/hiện mật khẩu mượt mà.
 */
export function LucianPasswordStrength({
  value,
  onChange,
  label = 'Mật khẩu *',
  placeholder = 'Nhập mật khẩu',
  required = false,
  name = 'password',
  className = '',
  showRules = true,
}: LucianPasswordStrengthProps) {
  const [showPassword, setShowPassword] = useState(false);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const rulesId = `${baseId}-rules`;

  // Kiểm tra 4 tiêu chí
  const hasMinLength = value.length >= 6;
  const hasUppercase = /[A-Z]/.test(value);
  const hasNumber = /\d/.test(value);
  const hasSymbol = /[^A-Za-z0-9]/.test(value);

  // Tính điểm độ mạnh từ 0 đến 4
  const passedCount =
    (hasMinLength ? 1 : 0) +
    (hasUppercase ? 1 : 0) +
    (hasNumber ? 1 : 0) +
    (hasSymbol ? 1 : 0);

  const levelIndex = value.length === 0 ? 0 : Math.max(1, passedCount);
  const currentLevel = STRENGTH_LEVELS[levelIndex];

  return (
    <div
      className={`u036 ${showPassword ? 'is-show' : ''} ${className}`}
      style={{ '--lv': currentLevel.color } as React.CSSProperties}
    >
      {label && (
        <label htmlFor={inputId} className="u036-lab">
          {label}
        </label>
      )}

      <div className="u036-box">
        <input
          id={inputId}
          name={name}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className="u036-in"
          autoComplete="new-password"
          aria-describedby={showRules ? rulesId : undefined}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          className="u036-eye"
          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={showPassword}
          title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <g className="u036-lid">
              <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
            </g>
            <circle className="u036-pupil" cx="12" cy="12" r="3" />
            <path className="u036-slash" d="M4 4l16 16" />
          </svg>
        </button>
      </div>

      {/* Thanh 4 vạch độ mạnh */}
      {value.length > 0 && (
        <>
          <div className="u036-meter" aria-hidden="true">
            <i className={levelIndex >= 1 ? 'on' : ''} />
            <i className={levelIndex >= 2 ? 'on' : ''} />
            <i className={levelIndex >= 3 ? 'on' : ''} />
            <i className={levelIndex >= 4 ? 'on' : ''} />
          </div>

          <div className="u036-lv">
            <span>Độ mạnh mật khẩu:</span>
            <b aria-live="polite">{currentLevel.label}</b>
          </div>
        </>
      )}

      {/* Danh sách quy tắc */}
      {showRules && (
        <ul id={rulesId} className="u036-rules">
          <li className={`u036-r ${hasMinLength ? 'ok' : ''}`}>
            <i aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M5.5 10.5l3 3 6-6.5" />
              </svg>
            </i>
            Từ 6 ký tự trở lên
          </li>
          <li className={`u036-r ${hasUppercase ? 'ok' : ''}`}>
            <i aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M5.5 10.5l3 3 6-6.5" />
              </svg>
            </i>
            Chữ in hoa (A-Z)
          </li>
          <li className={`u036-r ${hasNumber ? 'ok' : ''}`}>
            <i aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M5.5 10.5l3 3 6-6.5" />
              </svg>
            </i>
            Chữ số (0-9)
          </li>
          <li className={`u036-r ${hasSymbol ? 'ok' : ''}`}>
            <i aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <path d="M5.5 10.5l3 3 6-6.5" />
              </svg>
            </i>
            Ký tự đặc biệt (!@#...)
          </li>
        </ul>
      )}
    </div>
  );
}

export default LucianPasswordStrength;
