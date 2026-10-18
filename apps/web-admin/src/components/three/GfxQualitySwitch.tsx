'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useGfxQuality } from './hooks/useGfxQuality';
import { GfxSetting } from '@/lib/gfx';
import { Sparkles, EyeOff, Zap, Sliders, Check, ChevronUp } from 'lucide-react';

interface GfxQualitySwitchProps {
  compact?: boolean;
  isWide?: boolean;
}

export default function GfxQualitySwitch({ compact = false, isWide = true }: GfxQualitySwitchProps) {
  const { state, setSetting } = useGfxQuality();
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const options: { id: GfxSetting; label: string; icon: React.ReactNode; desc: string }[] = [
    { id: 'auto', label: 'Tự động', icon: <Sliders size={13} />, desc: 'Tự điều chỉnh theo máy' },
    { id: 'high', label: 'Cao', icon: <Sparkles size={13} />, desc: 'Đầy đủ hiệu ứng & hạt' },
    { id: 'low', label: 'Thấp', icon: <Zap size={13} />, desc: 'Tiết kiệm pin & mượt mà' },
    { id: 'off', label: 'Tắt', icon: <EyeOff size={13} />, desc: 'Tắt hoàn toàn 3D' },
  ];

  const currentOption = options.find((opt) => opt.id === state.setting) || options[0];

  // Close popover on outside click or ESC key
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [isOpen]);

  // Synchronize focusedIndex with selected setting when opened
  useEffect(() => {
    if (isOpen) {
      const idx = options.findIndex((opt) => opt.id === state.setting);
      setFocusedIndex(idx >= 0 ? idx : 0);
    } else {
      setFocusedIndex(-1);
    }
  }, [isOpen, state.setting]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setIsOpen(true);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerButtonRef.current?.focus();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % options.length);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + options.length) % options.length);
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (focusedIndex >= 0 && focusedIndex < options.length) {
          setSetting(options[focusedIndex].id);
          setIsOpen(false);
          triggerButtonRef.current?.focus();
        }
      }
    },
    [isOpen, focusedIndex, options, setSetting]
  );

  // Non-compact view for SettingsModal
  if (!compact) {
    return (
      <div className="p-3 bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-xl backdrop-blur-md">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-[var(--fp-text-primary)] flex items-center gap-1.5">
            <Sparkles size={14} className="text-[var(--fp-accent)]" /> Hiệu ứng 3D
          </span>
          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-[var(--fp-bg-elevated)] text-[var(--fp-accent)] border border-[var(--fp-border)]">
            {state.tier === 'off' ? 'Đã tắt' : `Mức: ${state.tier}`}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {options.map((opt) => {
            const isActive = state.setting === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSetting(opt.id)}
                title={opt.desc}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-center transition-all cursor-pointer ${
                  isActive
                    ? 'bg-orange-500/20 border-orange-500/50 text-orange-300 shadow-sm'
                    : 'bg-zinc-800/40 border-zinc-700/40 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                <div className="mb-1">{opt.icon}</div>
                <span className="text-[11px] font-bold block">{opt.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[10px] text-[var(--fp-text-muted)] mt-2 italic">
          *Tự động dừng render khi ẩn tab hoặc canvas ngoài màn hình.
        </p>
      </div>
    );
  }

  // Compact Popover view for Sidebar footer (both collapsed & expanded states)
  return (
    <div ref={containerRef} className="relative w-full" onKeyDown={handleKeyDown}>
      {/* Small Button on Sidebar */}
      <button
        ref={triggerButtonRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-controls="gfx-quality-popover-menu"
        title={`Hiệu ứng 3D: ${currentOption.label} (${currentOption.desc})`}
        className={`flex items-center rounded-lg border transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-orange-500 ${
          isWide
            ? 'w-full px-2.5 py-1.5 justify-between bg-zinc-900/80 border-zinc-800/80 hover:border-zinc-700 text-zinc-300 hover:text-white'
            : 'w-9 h-9 mx-auto justify-center bg-zinc-900/80 border-zinc-800/80 hover:border-zinc-700 text-orange-400 hover:bg-zinc-800'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-orange-400 shrink-0">{currentOption.icon}</span>
          {isWide && (
            <span className="text-[11px] font-mono truncate font-medium">
              3D: {currentOption.label}
            </span>
          )}
        </div>
        {isWide && (
          <ChevronUp
            size={12}
            className={`text-zinc-500 transition-transform duration-200 shrink-0 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Floating Popover Menu */}
      {isOpen && (
        <div
          ref={menuRef}
          id="gfx-quality-popover-menu"
          role="menu"
          aria-label="Tùy chọn chất lượng 3D"
          className={`absolute z-50 w-52 p-1.5 rounded-xl bg-zinc-900/95 backdrop-blur-xl border border-zinc-800 shadow-2xl shadow-black/80 flex flex-col gap-0.5 animate-in fade-in duration-150 ${
            isWide
              ? 'bottom-full mb-2 left-0 slide-in-from-bottom-2'
              : 'left-full ml-3 bottom-0 slide-in-from-left-2'
          }`}
        >
          <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500 border-b border-zinc-800/60 mb-1 flex items-center justify-between select-none">
            <span>Hiệu ứng 3D</span>
            <span className="text-orange-400 font-bold">{state.tier.toUpperCase()}</span>
          </div>

          {options.map((opt, idx) => {
            const isActive = state.setting === opt.id;
            const isFocused = focusedIndex === idx;

            return (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                aria-selected={isActive}
                tabIndex={isFocused ? 0 : -1}
                onMouseEnter={() => setFocusedIndex(idx)}
                onClick={() => {
                  setSetting(opt.id);
                  setIsOpen(false);
                  triggerButtonRef.current?.focus();
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer outline-none ${
                  isActive
                    ? 'bg-orange-500/20 text-orange-300 font-bold'
                    : isFocused
                    ? 'bg-zinc-800 text-white'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={isActive ? 'text-orange-400' : 'text-zinc-400'}>
                    {opt.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold leading-tight truncate">
                      {opt.label}
                    </div>
                    <div className="text-[9px] text-zinc-500 leading-tight truncate">
                      {opt.desc}
                    </div>
                  </div>
                </div>
                {isActive && <Check size={12} className="text-orange-400 shrink-0 ml-1" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

