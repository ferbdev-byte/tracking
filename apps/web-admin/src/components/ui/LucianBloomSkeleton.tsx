// Lucian UX/UI Prompt #079 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#079
'use client';

import React from 'react';
import './lucian-079.css';

interface LucianBloomSkeletonProps {
  className?: string;
  style?: React.CSSProperties;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

export function LucianBloomSkeleton({
  className = '',
  style,
  rounded = 'md',
}: LucianBloomSkeletonProps) {
  const radiusMap = {
    sm: '6px',
    md: '10px',
    lg: '16px',
    full: '9999px',
  };

  return (
    <div
      className={`u079-s ${className}`}
      style={
        {
          '--radius': radiusMap[rounded],
          ...style,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      <span className="u079-sk" />
    </div>
  );
}

/**
 * Skeleton tailored for EmployeeList items
 * Matches EmployeeRow exactly to ensure Cumulative Layout Shift (CLS) = 0
 */
export function LucianEmployeeListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-[var(--fp-border)]/40 p-1" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-2.5 px-3 py-2.5">
          {/* 32px Avatar */}
          <LucianBloomSkeleton className="w-8 h-8 shrink-0" rounded="full" />

          {/* Name & department info */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <LucianBloomSkeleton className="h-3.5 w-28" rounded="sm" />
            <LucianBloomSkeleton className="h-2.5 w-20" rounded="sm" />
          </div>

          {/* Status badge */}
          <LucianBloomSkeleton className="h-4 w-14 shrink-0" rounded="full" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton tailored for Audit Log Table
 * Matches AuditLog table row structure exactly to ensure CLS = 0
 */
export function LucianAuditTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <tr key={`sk-audit-${idx}`}>
          <td className="py-3.5 px-4 w-44">
            <LucianBloomSkeleton className="h-4 w-28" rounded="sm" />
          </td>
          <td className="py-3.5 px-4 w-52">
            <div className="flex items-center gap-2">
              <LucianBloomSkeleton className="w-6 h-6 shrink-0" rounded="full" />
              <LucianBloomSkeleton className="h-4 w-24" rounded="sm" />
            </div>
          </td>
          <td className="py-3.5 px-4 w-48">
            <LucianBloomSkeleton className="h-5 w-28" rounded="full" />
          </td>
          <td className="py-3.5 px-4">
            <LucianBloomSkeleton className="h-4 w-36" rounded="sm" />
          </td>
          <td className="py-3.5 px-4 w-32">
            <LucianBloomSkeleton className="h-4 w-20" rounded="sm" />
          </td>
          <td className="py-3.5 px-4 w-24 text-right">
            <LucianBloomSkeleton className="h-6 w-12 ml-auto" rounded="md" />
          </td>
        </tr>
      ))}
    </>
  );
}

/**
 * Skeleton tailored for Reports Page
 * Matches 4 KPI cards, period trend chart, and breakdown table to ensure CLS = 0
 */
export function LucianReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      {/* 4 Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="p-5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-surface)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <LucianBloomSkeleton className="h-4 w-24" rounded="sm" />
              <LucianBloomSkeleton className="w-8 h-8" rounded="md" />
            </div>
            <LucianBloomSkeleton className="h-7 w-32" rounded="md" />
            <LucianBloomSkeleton className="h-3 w-40" rounded="sm" />
          </div>
        ))}
      </div>

      {/* Chart Card */}
      <div className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] space-y-4">
        <LucianBloomSkeleton className="h-5 w-48" rounded="sm" />
        <LucianBloomSkeleton className="h-64 w-full" rounded="lg" />
      </div>

      {/* Table Card */}
      <div className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] space-y-3">
        <LucianBloomSkeleton className="h-5 w-40" rounded="sm" />
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, r) => (
            <LucianBloomSkeleton key={r} className="h-10 w-full" rounded="md" />
          ))}
        </div>
      </div>
    </div>
  );
}
