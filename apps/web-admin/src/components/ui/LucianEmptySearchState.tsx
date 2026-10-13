// Lucian UX/UI Prompt #092 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#092
'use client';

import React from 'react';
import './lucian-092.css';

export interface FilterSuggestion {
  filterKey: string;
  label: string;
  gainCount?: number;
  onRemove: () => void;
}

export interface LucianEmptySearchStateProps {
  title?: string;
  description?: string;
  suggestions?: FilterSuggestion[];
  onResetAll?: () => void;
}

export default function LucianEmptySearchState({
  title = 'Không tìm thấy kết quả',
  description = 'Không có dữ liệu nào khớp với điều kiện tìm kiếm và bộ lọc hiện tại.',
  suggestions = [],
  onResetAll,
}: LucianEmptySearchStateProps) {
  const activeSuggestions = suggestions.filter((s) => Boolean(s.label));

  return (
    <div className="ux u092-empty-container" role="status" aria-live="polite">
      {/* Scanning Lens Artwork */}
      <div className="u092-art" aria-hidden="true">
        <svg viewBox="0 0 150 92">
          <path className="u092-shelf" d="M8 30h134M8 56h134M8 82h134" />
          <g className="u092-lens">
            <circle cx="34" cy="38" r="20" />
            <path className="gl" d="M24 30a12 12 0 0 1 8-5" />
            <path d="M48 52l14 14" />
          </g>
        </svg>
      </div>

      <h4 className="u092-nt">{title}</h4>
      <p className="u092-ns">{description}</p>

      {/* Suggestion buttons to loosen active filters */}
      {activeSuggestions.length > 0 && (
        <div className="u092-sgs" role="group" aria-label="Gợi ý nới lỏng bộ lọc">
          {activeSuggestions.map((sug) => (
            <button
              key={sug.filterKey}
              type="button"
              className="u092-sg"
              onClick={sug.onRemove}
              aria-label={`Bỏ lọc ${sug.label}${
                sug.gainCount !== undefined ? `, hiển thị thêm ${sug.gainCount} kết quả` : ''
              }`}
            >
              <s>{sug.label}</s>
              <span>
                Bỏ bộ lọc này
                {sug.gainCount !== undefined && sug.gainCount > 0 && (
                  <b>(+{sug.gainCount} kết quả)</b>
                )}
              </span>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M6 12l4-4-4-4" />
              </svg>
            </button>
          ))}
        </div>
      )}

      {/* Reset all button */}
      {onResetAll && activeSuggestions.length > 1 && (
        <button
          type="button"
          onClick={onResetAll}
          className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--fp-accent)] hover:bg-[var(--fp-accent-subtle)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
        >
          Xóa toàn bộ bộ lọc
        </button>
      )}
    </div>
  );
}
