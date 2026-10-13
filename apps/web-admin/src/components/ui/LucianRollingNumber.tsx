'use client';

import React, { useState, useEffect, useRef } from 'react';
import './lucian-098.css';

interface LucianRollingNumberProps {
  value: number;
  label?: string;
  className?: string;
  formatter?: (val: number) => string;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Lucian UX/UI 098 - Number Ticker / Rolling Digits
 * Hỗ trợ chuyển động chữ số theo phong cách Lucian 098,
 * có throttle 1000ms cho socket realtime, hỗ trợ screen-reader (aria-live="polite")
 * và tôn trọng prefers-reduced-motion.
 */
export const LucianRollingNumber = React.memo(function LucianRollingNumber({
  value,
  label,
  className = '',
  formatter,
}: LucianRollingNumberProps) {
  // Giá trị hiển thị đã được throttle
  const [displayValue, setDisplayValue] = useState<number>(value);
  const latestValueRef = useRef<number>(value);
  latestValueRef.current = value;

  const throttleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastUpdateTimeRef = useRef<number>(0);

  useEffect(() => {
    const now = Date.now();
    const elapsed = now - lastUpdateTimeRef.current;

    // Nếu đã qua 1000ms kể từ lần update trước -> cập nhật ngay
    if (elapsed >= 1000) {
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
      lastUpdateTimeRef.current = now;
      setDisplayValue(value);
    } else {
      // Nếu chưa đủ 1000ms, xếp hàng cập nhật sau phần thời gian còn lại
      if (!throttleTimerRef.current) {
        throttleTimerRef.current = setTimeout(() => {
          lastUpdateTimeRef.current = Date.now();
          setDisplayValue(latestValueRef.current);
          throttleTimerRef.current = null;
        }, 1000 - elapsed);
      }
    }

    return () => {
      if (throttleTimerRef.current) {
        clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
    };
  }, [value]);

  const formattedStr = formatter ? formatter(displayValue) : displayValue.toString();
  const fullAccessibleText = label ? `${label}: ${displayValue}` : `${displayValue}`;

  return (
    <span
      className={`u098-roll ${className}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      aria-label={fullAccessibleText}
    >
      {formattedStr.split('').map((char, index) => {
        const isDigit = /\d/.test(char);
        if (!isDigit) {
          return (
            <span key={`sym-${index}`} className="u098-sym" aria-hidden="true">
              {char}
            </span>
          );
        }

        const digitNum = parseInt(char, 10);
        return (
          <span
            key={`col-${index}`}
            className="u098-col"
            style={{ '--d': digitNum } as React.CSSProperties}
            aria-hidden="true"
          >
            {DIGITS.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </span>
        );
      })}
    </span>
  );
});
