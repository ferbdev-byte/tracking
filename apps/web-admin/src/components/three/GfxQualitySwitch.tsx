'use client';

import React from 'react';
import { useGfxQuality } from './hooks/useGfxQuality';
import { GfxSetting } from '@/lib/gfx';
import { Sparkles, EyeOff, Zap, Sliders } from 'lucide-react';

export default function GfxQualitySwitch({ compact = false }: { compact?: boolean }) {
  const { state, setSetting } = useGfxQuality();

  const options: { id: GfxSetting; label: string; icon: React.ReactNode; desc: string }[] = [
    { id: 'auto', label: 'Tự động', icon: <Sliders size={13} />, desc: 'Tự điều chỉnh theo máy' },
    { id: 'high', label: 'Cao', icon: <Sparkles size={13} />, desc: 'Đầy đủ hiệu ứng & hạt' },
    { id: 'low', label: 'Thấp', icon: <Zap size={13} />, desc: 'Tiết kiệm pin & mượt mà' },
    { id: 'off', label: 'Tắt', icon: <EyeOff size={13} />, desc: 'Tắt hoàn toàn 3D' },
  ];

  if (compact) {
    return (
      <div className="flex items-center gap-1 p-1 bg-slate-900/60 border border-slate-800 rounded-lg backdrop-blur-md">
        {options.map((opt) => {
          const isActive = state.setting === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSetting(opt.id)}
              title={`${opt.label}: ${opt.desc}`}
              className={`flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded transition-all ${
                isActive
                  ? 'bg-orange-500/20 text-orange-400 border border-orange-500/30 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {opt.icon}
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="p-3 bg-slate-900/80 border border-slate-800/80 rounded-xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
          <Sparkles size={14} className="text-orange-400" /> Hiệu ứng 3D
        </span>
        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-orange-400 border border-slate-700">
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
              className={`flex flex-col items-center justify-center p-2 rounded-lg border text-center transition-all ${
                isActive
                  ? 'bg-orange-500/20 border-orange-500/50 text-orange-300 shadow-sm'
                  : 'bg-slate-800/40 border-slate-700/40 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              <div className="mb-1">{opt.icon}</div>
              <span className="text-[11px] font-bold block">{opt.label}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[10px] text-slate-400 mt-2 italic">
        *Tự động dừng khi ẩn tab hoặc canvas ngoài màn hình.
      </p>
    </div>
  );
}
