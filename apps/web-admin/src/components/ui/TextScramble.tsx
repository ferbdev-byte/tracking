'use client';

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface TextScrambleProps {
  text: string;
  className?: string;
  duration?: number;
  delay?: number;
}

const GLYPHS = '!<>-_\\/[]{}—=+*^?#________0123456789ABCDEF';

export default function TextScramble({
  text,
  className = '',
  duration = 1.0,
  delay = 0.2,
}: TextScrambleProps) {
  const [displayText, setDisplayText] = useState(text);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const totalFrames = Math.max(15, Math.floor(duration * 60));
    const chars = text.split('');
    const queue = chars.map((char, index) => {
      const start = Math.floor(Math.random() * 20);
      const end = start + Math.floor(Math.random() * 30);
      return { char, start, end, current: '' };
    });

    let animationFrameId: number;

    const timeout = setTimeout(() => {
      const update = () => {
        let output = '';
        let complete = 0;

        for (let i = 0; i < queue.length; i++) {
          const item = queue[i];
          if (frame >= item.end) {
            complete++;
            output += item.char;
          } else if (frame >= item.start) {
            if (!item.current || Math.random() < 0.28) {
              item.current = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            }
            output += `<span class="opacity-60 text-orange-400 font-mono">${item.current}</span>`;
          } else {
            output += `<span class="opacity-30">${item.current || '_'}</span>`;
          }
        }

        if (containerRef.current) {
          containerRef.current.innerHTML = output;
        }

        if (complete < queue.length) {
          frame++;
          animationFrameId = requestAnimationFrame(update);
        } else {
          if (containerRef.current) {
            containerRef.current.innerText = text;
          }
        }
      };

      animationFrameId = requestAnimationFrame(update);
    }, delay * 1000);

    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(animationFrameId);
    };
  }, [text, duration, delay]);

  return (
    <span ref={containerRef} className={className}>
      {displayText}
    </span>
  );
}
