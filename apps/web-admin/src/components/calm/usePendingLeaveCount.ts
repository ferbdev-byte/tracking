'use client';

import { useEffect, useState } from 'react';
import { operationalFetch } from '@/lib/operationalCache';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { getUserInfo, isContractsOnly } from '@/lib/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const LEAVES_URL = `${API_URL}/api/v1/leaves`;
/** Poll khi tab hiện (như LucianSideRail / LucianBottomTabBar). */
export const LEAVES_POLL_INTERVAL_MS = 60000;
/** Cache operationalFetch cho lần tải đầu và poll định kỳ. */
export const LEAVES_CACHE_MAX_AGE_MS = 10000;

/**
 * Vai trò dùng dữ liệu vận hành (đơn nghỉ phép, báo cáo ngày, bảng điều khiển, vùng địa lý) trên web. Vai trò khác (ví dụ
 * ACCOUNTANT) không gọi các API này: máy chủ vẫn từ chối nếu có ai gọi, nhưng khung giao diện không gọi thừa để nhận 403.
 */
export const OPERATIONS_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'IT'];
// B266: MANAGER stays listed, but on the web they open Hồ sơ và hợp đồng only, so nothing of this is read for them yet
export const canSeeOperationalAlerts = (role: string | null | undefined): boolean => OPERATIONS_ROLES.includes(role ?? '') && !isContractsOnly(role);

/** Đếm đơn `status === 'PENDING'` từ phản hồi mảng hoặc `{ data: [] }`; dữ liệu lạ → 0. */
export function countPendingLeaves(data: unknown): number {
  const list: Array<{ status?: string }> = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)
      ? ((data as { data: Array<{ status?: string }> }).data)
      : [];
  return list.filter((l) => l?.status === 'PENDING').length;
}

/**
 * Badge "Đơn nghỉ phép chờ duyệt" dùng chung cho rail và tab bar: tải khi mount (cache 10 s),
 * tải lại khi `leaves-updated`, poll 60 s khi tab hiện; lỗi được nuốt. operationalFetch dedupe giữa hai nơi gọi.
 */
export function usePendingLeaveCount(): number {
  const [pendingLeaveCount, setPendingLeaveCount] = useState<number>(0);

  useEffect(() => {
    let active = true;

    const loadLeaves = (maxAge?: number) => {
      if (!canSeeOperationalAlerts(getUserInfo()?.role)) return;
      void operationalFetch(LEAVES_URL, undefined, maxAge)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data) return;
          setPendingLeaveCount(countPendingLeaves(data));
        })
        .catch(() => {});
    };

    loadLeaves(LEAVES_CACHE_MAX_AGE_MS);

    const handleLeavesUpdated = () => loadLeaves(0);
    window.addEventListener('leaves-updated', handleLeavesUpdated);

    return () => {
      active = false;
      window.removeEventListener('leaves-updated', handleLeavesUpdated);
    };
  }, []);

  useVisibilityInterval((isPeriodic) => {
    if (!canSeeOperationalAlerts(getUserInfo()?.role)) return;
    void operationalFetch(LEAVES_URL, undefined, isPeriodic ? LEAVES_CACHE_MAX_AGE_MS : undefined)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setPendingLeaveCount(countPendingLeaves(data));
      })
      .catch(() => {});
  }, LEAVES_POLL_INTERVAL_MS);

  return pendingLeaveCount;
}
