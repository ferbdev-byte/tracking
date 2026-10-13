'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Activity, Disc, Gauge } from 'lucide-react';
import { operationalFetch } from '@/lib/operationalCache';
import { isAdminRole, getUnifiedEmployeeStatus } from '@/lib/trackingStatusUtils';
import { EmployeeDetail } from '@/hooks/useRealtimeTracking';
import { LucianBarChart } from '../ui/LucianBarChart';
import { LucianActivityRings } from '../ui/LucianActivityRings';
import { LucianBulletGauge } from '../ui/LucianBulletGauge';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface CheckinItem {
  id?: string;
  userId?: string;
  deviceTime?: string;
  time?: string;
  createdAt?: string;
  isLate?: boolean;
}

interface LeaveRecord {
  id: string;
  userId: string;
  status: string;
  startDate: string;
  endDate: string;
}

interface DashboardAnalyticsSectionProps {
  checkins?: CheckinItem[];
  employees?: EmployeeDetail[];
  countCheckedIn: number;
  countLive: number;
  isLoading?: boolean;
}

/**
 * Lấy ngày theo giờ Việt Nam (UTC+7) định dạng YYYY-MM-DD
 */
function getTodayVN(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  return formatter.format(new Date());
}

/**
 * Component Dashboard Analytics tích hợp đầy đủ 3 thành phần Nhóm 3 của Lucian UX/UI:
 * - 095: Morphing Bar Chart (Hôm nay / Tuần / Tháng)
 * - 099: Activity Rings (Chuyên cần, Đúng giờ, GPS; tính mẫu số chuẩn loại trừ nghỉ phép/inactive)
 * - 163: Bullet Gauge Chart (Tỷ lệ đúng giờ trong kỳ so với mục tiêu KPI chuẩn)
 */
export const DashboardAnalyticsSection = React.memo(function DashboardAnalyticsSection({
  checkins = [],
  employees = [],
  countLive,
  isLoading = false,
}: DashboardAnalyticsSectionProps) {
  const [activeTab, setActiveTab] = useState<'barchart' | 'rings' | 'bullet'>('barchart');

  // 1. Fetch danh sách đơn nghỉ phép để loại trừ nhân viên nghỉ phép được duyệt hôm nay (cho 099)
  const [leaves, setLeaves] = useState<LeaveRecord[]>([]);

  // 2. Fetch tỷ lệ đúng giờ trong kỳ từ báo cáo tổng hợp (cho 163)
  const [reportOnTimeRate, setReportOnTimeRate] = useState<number | null>(null);

  const fetchOperationalData = useCallback(async () => {
    try {
      const [leavesRes, reportsRes] = await Promise.all([
        operationalFetch(`${API_URL}/api/v1/leaves`, undefined, 30000).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/admin/reports/summary?groupBy=user`, undefined, 60000).catch(() => null),
      ]);

      if (leavesRes && leavesRes.ok) {
        const json = await leavesRes.json();
        const list = Array.isArray(json) ? json : json.data || [];
        setLeaves(list);
      }

      if (reportsRes && reportsRes.ok) {
        const json = await reportsRes.json();
        const data = json.data || json;
        if (data?.overview?.onTimeRate != null) {
          setReportOnTimeRate(Number(data.overview.onTimeRate));
        }
      }
    } catch (err) {
      console.warn('[DashboardAnalyticsSection] Fetch operational data error:', err);
    }
  }, []);

  useEffect(() => {
    void fetchOperationalData();
  }, [fetchOperationalData]);

  // Tập hợp User ID có đơn nghỉ phép APPROVED hôm nay
  const approvedLeaveUserIds = useMemo(() => {
    const todayStr = getTodayVN();
    const set = new Set<string>();
    for (const l of leaves) {
      if (l.status === 'APPROVED' && l.startDate <= todayStr && l.endDate >= todayStr) {
        set.add(l.userId);
      }
    }
    return set;
  }, [leaves]);

  // Tính mẫu số tổng nhân viên đủ điều kiện làm việc hôm nay:
  // LOẠI TRỪ tài khoản ngừng hoạt động (status !== 'ACTIVE')
  // VÀ LOẠI TRỪ nhân viên đang nghỉ phép được duyệt hôm nay
  const { eligibleCount, excludedInactiveCount, excludedLeaveCount } = useMemo(() => {
    let inactive = 0;
    let onLeave = 0;
    let eligible = 0;

    for (const emp of employees) {
      if (isAdminRole(emp.role, emp.roleName)) continue;
      if (emp.status && emp.status !== 'ACTIVE') {
        inactive++;
        continue;
      }
      if (approvedLeaveUserIds.has(emp.id)) {
        onLeave++;
        continue;
      }
      eligible++;
    }

    return {
      eligibleCount: Math.max(1, eligible),
      excludedInactiveCount: inactive,
      excludedLeaveCount: onLeave,
    };
  }, [employees, approvedLeaveUserIds]);

  // Tính số lượng nhân viên ĐỦ ĐIỀU KIỆN đang vào ca hôm nay (nhất quán với mẫu số: loại trừ nghỉ phép & inactive)
  const countCheckedInEligible = useMemo(() => {
    let count = 0;
    for (const emp of employees) {
      if (isAdminRole(emp.role, emp.roleName)) continue;
      if (emp.status && emp.status !== 'ACTIVE') continue;
      if (approvedLeaveUserIds.has(emp.id)) continue;
      const s = getUnifiedEmployeeStatus(emp);
      if (s.isWorking) count++;
    }
    return Math.min(count, eligibleCount);
  }, [employees, approvedLeaveUserIds, eligibleCount]);

  // Tính số lượng check-in đúng giờ hôm nay từ dữ liệu thực tế
  const onTimeCheckinCount = useMemo(() => {
    let onTime = 0;
    for (const chk of checkins) {
      if (chk.isLate === false) {
        onTime++;
      } else if (chk.deviceTime) {
        const d = new Date(chk.deviceTime);
        const vnHr = (d.getUTCHours() + 7) % 24;
        const vnMin = d.getUTCMinutes();
        if (vnHr < 8 || (vnHr === 8 && vnMin <= 30)) {
          onTime++;
        }
      }
    }
    return onTime;
  }, [checkins]);

  // Tỷ lệ đúng giờ hôm nay (để fallback cho 163 nếu chưa có report kỳ)
  const todayOnTimeRate = useMemo(() => {
    if (countCheckedInEligible <= 0) return 0;
    return Math.min(100, Math.round((onTimeCheckinCount / countCheckedInEligible) * 100));
  }, [onTimeCheckinCount, countCheckedInEligible]);

  const effectiveReportOnTimeRate = reportOnTimeRate ?? todayOnTimeRate;

  return (
    <div className="w-full h-full flex flex-col bg-[var(--fp-bg-panel)] rounded-2xl border border-[var(--fp-border)] overflow-hidden shadow-[var(--fp-shadow-md)]">
      {/* Tab Switcher trên Header */}
      <div className="p-2.5 border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]/40 flex items-center justify-between gap-2 shrink-0">
        <div className="flex bg-[var(--fp-bg-elevated)] p-1 rounded-xl border border-[var(--fp-border)] gap-1 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('barchart')}
            className={`flex-1 sm:flex-initial py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'barchart'
                ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
            }`}
            title="Biểu đồ lưu lượng check-in (Lucian 095)"
          >
            <Activity size={13} />
            <span>Lưu lượng (095)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rings')}
            className={`flex-1 sm:flex-initial py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'rings'
                ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
            }`}
            title="3 Vòng hoạt động KPI hôm nay (Lucian 099)"
          >
            <Disc size={13} />
            <span>Vòng KPI (099)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bullet')}
            className={`flex-1 sm:flex-initial py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'bullet'
                ? 'bg-[var(--fp-accent)] text-white shadow-sm'
                : 'text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)]'
            }`}
            title="Thước đo đúng giờ trong kỳ (Lucian 163)"
          >
            <Gauge size={13} />
            <span>Đúng giờ (163)</span>
          </button>
        </div>
      </div>

      {/* Content panel */}
      <div className="flex-1 min-h-0 overflow-y-auto p-1">
        {activeTab === 'barchart' && (
          <LucianBarChart checkins={checkins} isLoading={isLoading} />
        )}

        {activeTab === 'rings' && (
          <LucianActivityRings
            countCheckedIn={countCheckedInEligible}
            countLive={countLive}
            eligibleEmployeesCount={eligibleCount}
            onTimeCheckinCount={onTimeCheckinCount}
            excludedLeaveCount={excludedLeaveCount}
            excludedInactiveCount={excludedInactiveCount}
          />
        )}

        {activeTab === 'bullet' && (
          <LucianBulletGauge
            actualRate={effectiveReportOnTimeRate}
            periodLabel="7 ngày gần nhất"
          />
        )}
      </div>
    </div>
  );
});

export default DashboardAnalyticsSection;
