/* Lucian UX/UI Prompt #044 · MIT License (c) 2026 Seokwoooo · FAQ accordion */
'use client';

import React, { useState, useRef, useId } from 'react';
import './lucian-044.css';

export interface FaqItem {
  question: string;
  answer: string;
  cause?: string;
  solution?: string;
}

interface LucianFaqAccordionProps {
  items: FaqItem[];
  className?: string;
  defaultOpenIndex?: number;
}

/**
 * Lucian UX/UI #044 - FAQ Accordion
 * Mở từng đề mục câu hỏi mượt mà với chuyển động trượt êm ái,
 * icon dấu cộng xoay chuyển thành dấu trừ linh hoạt.
 * Hỗ trợ điều hướng bằng bàn phím (mũi tên Lên/Xuống, Home, End, Enter/Space).
 */
export function LucianFaqAccordion({
  items,
  className = '',
  defaultOpenIndex = 0,
}: LucianFaqAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(defaultOpenIndex);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();

  const handleToggle = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowDown') {
      nextIndex = (index + 1) % items.length;
    } else if (e.key === 'ArrowUp') {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = items.length - 1;
    }

    if (nextIndex !== -1) {
      e.preventDefault();
      buttonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className={`u044 ${className}`} role="region" aria-label="Câu hỏi thường gặp & Xử lý sự cố">
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        const qId = `${baseId}-q-${idx}`;
        const aId = `${baseId}-a-${idx}`;
        const numStr = (idx + 1).toString().padStart(2, '0');

        return (
          <div key={idx} className={`u044-it ${isOpen ? 'open' : ''}`}>
            <button
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              id={qId}
              type="button"
              className="u044-q"
              aria-expanded={isOpen}
              aria-controls={aId}
              onClick={() => handleToggle(idx)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span className="u044-n">{numStr}</span>
              <span className="u044-t">{item.question}</span>
              <span className="u044-pm" aria-hidden="true" />
            </button>

            <div
              id={aId}
              className="u044-body"
              role="region"
              aria-labelledby={qId}
            >
              <div>
                <div className="u044-a">
                  <p>{item.answer}</p>
                  {(item.cause || item.solution) && (
                    <div className="u044-detail-box space-y-1.5 mt-2.5 text-xs">
                      {item.cause && (
                        <div>
                          <strong className="text-zinc-300">Nguyên nhân: </strong>
                          <span className="text-zinc-400">{item.cause}</span>
                        </div>
                      )}
                      {item.solution && (
                        <div>
                          <strong className="text-[var(--fp-accent)]">Cách xử lý: </strong>
                          <span className="text-zinc-300">{item.solution}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default LucianFaqAccordion;
