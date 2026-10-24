'use client';

import React, { useState, useEffect, useMemo, useCallback, memo } from 'react';
import { useRouter } from 'next/navigation';
import { 
  AlertTriangle, 
  AlertCircle, 
  Clock, 
  MapPinOff, 
  FileText, 
  Calendar, 
  TrendingUp, 
  ChevronRight, 
  CheckCircle2, 
  Maximize2, 
  X,
  Radio,
  Navigation,
  ExternalLink
} from 'lucide-react';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, findGeofenceForPoint } from '../../lib/geoUtils';
import { authFetch } from '../../lib/auth';
import { operationalFetch } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import { getTodayDateStringGMT7 } from '../../lib/dateUtils';
import { isAdminRole, getUnifiedEmployeeStatus } from '../../lib/trackingStatusUtils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';


/* ────────────────────────────────────────────────────────
   CẤU HÌNH HẰNG SỐ NGHIỆP VỤ (RÕ RÀNG & DỄ BẢO TRÌ)
   ──────────────────────────────────────────────────────── */
export const HEARTBEAT_STALE_MINUTES = 15;        // Quá N phút mất GPS/heartbeat tính là mất tín hiệu
export const SILENT_REFRESH_INTERVAL_MS = 60_000;  // Tự động làm mới im lặng mỗi 60 giây (giảm tải polling HTTP)
export const SHIFT_START_LIMIT_MINUTES = 8 * 60 + 15; // 08:15 sáng (495 phút)
export const SHIFT_END_LIMIT_MINUTES = 17 * 60 + 30;  // 17:30 chiều (1050 phút)

export type AlertSeverity = 'HIGH' | 'MEDIUM' | 'LOW';

export interface AssistantAlert {
  id: string;
  userId?: string;
  userName: string;
  userCode?: string;
  department?: string;
  reason: string;
  severity: AlertSeverity;
  type:
    | 'LATE_OR_ABSENT'
    | 'LOST_HEARTBEAT'
    | 'GEOFENCE_VIOLATION'
    | 'FORGOT_END_SHIFT'
    | 'PENDING_LEAVE'
    | 'MISSING_DAILY_REPORT'
    | 'OVERTIME';
  actionType: 'EMPLOYEE' | 'LEAVE_PAGE';
}

interface AlertAssistantProps {
  employees: EmployeeDetail[];
  markers: Record<string, any>;
  checkins: any[];
  geofences: Geofence[];
  onSelectEmployee: (id: string) => void;
  loading?: boolean;
  className?: string;
}

export const AlertAssistant = memo(function AlertAssistant({
  employees,
  markers,
  checkins,
  geofences,
  onSelectEmployee,
  loading = false,
  className = '',
}: AlertAssistantProps) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [leaves, setLeaves] = useState<any[]>([]);
  const [dailyReports, setDailyReports] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 1. Silent fetch leaves and daily reports
  const fetchAuxData = async (maxAgeMs?: number) => {
    const today = getTodayDateStringGMT7();
    try {
      const [leavesRes, reportsRes] = await Promise.all([
        operationalFetch(`${API_URL}/api/v1/leaves`, undefined, maxAgeMs).catch(() => null),
        operationalFetch(`${API_URL}/api/v1/reports?date=${today}`, undefined, maxAgeMs).catch(() => null),
      ]);

      if (leavesRes && leavesRes.ok) {
        const data = await leavesRes.json();
        setLeaves(data.data || data || []);
      }
      if (reportsRes && reportsRes.ok) {
        const data = await reportsRes.json();
        setDailyReports(data.data || data || []);
      }
    } catch {
      // Im lặng bỏ qua lỗi mạng khi auto-refresh để không làm gián đoạn UI
    }
  };

  useEffect(() => {
    fetchAuxData();
  }, []);

  // Silent periodic refresh every 30 seconds (maxAgeMs = 10s khi poll định kỳ, undefined khi quay lại tab)
  useVisibilityInterval((isPeriodic) => {
    setNowMs(Date.now());
    fetchAuxData(isPeriodic ? 10000 : undefined);
  }, SILENT_REFRESH_INTERVAL_MS);

  // 2. Phân tích các quy tắc cảnh báo từ dữ liệu thời gian thực hôm nay
  const { alerts, summaryText, stats } = useMemo(() => {
    const todayStr = getTodayDateStringGMT7();
    const now = new Date(nowMs);
    // Tính số phút trong ngày theo giờ VN (Asia/Ho_Chi_Minh = UTC+7)
    const vnHours = (now.getUTCHours() + 7) % 24;
    const vnMinutes = now.getUTCMinutes();
    const currentDayMinutes = vnHours * 60 + vnMinutes;

    const isAfter0815 = currentDayMinutes > SHIFT_START_LIMIT_MINUTES;
    const isAfter1730 = currentDayMinutes >= SHIFT_END_LIMIT_MINUTES;

    const resultAlerts: AssistantAlert[] = [];

    // Pre-index latest checkin of today by userId
    const latestCheckinMap = new Map<string, any>();
    for (const chk of checkins) {
      const existing = latestCheckinMap.get(chk.userId);
      if (!existing || new Date(chk.deviceTime).getTime() > new Date(existing.deviceTime).getTime()) {
        latestCheckinMap.set(chk.userId, chk);
      }
    }

    // Approved leaves covering today
    const approvedLeaveUserIds = new Set<string>();
    const pendingLeaves: any[] = [];
    for (const l of leaves) {
      if (l.status === 'PENDING') {
        pendingLeaves.push(l);
      }
      if (l.status === 'APPROVED') {
        const start = l.startDate ? l.startDate.split('T')[0] : '';
        const end = l.endDate ? l.endDate.split('T')[0] : '';
        if (todayStr >= start && todayStr <= end) {
          approvedLeaveUserIds.add(l.userId);
        }
      }
    }

    // Daily reports user IDs today
    const submittedReportUserIds = new Set<string>();
    for (const r of dailyReports) {
      if (r.userId) submittedReportUserIds.add(r.userId);
    }

    let workingCount = 0;
    let lateCount = 0;

    for (const emp of employees) {
      // LOẠI TRỪ TÀI KHOẢN QUẢN TRỊ VIÊN (ADMIN / SUPER_ADMIN) KHỎI NHÓM CẦN CHẤM CÔNG
      if (isAdminRole(emp.role, emp.roleName)) {
        continue;
      }

      const empName = emp.fullName || emp.name || emp.username;
      const empCode = emp.employeeCode || emp.username;
      const marker = markers[emp.id];
      const shift = emp.shift || {};
      const chk = latestCheckinMap.get(emp.id);

      const unifiedStatus = getUnifiedEmployeeStatus(emp, nowMs);
      const isWorking =
        shift.status === 'WORKING' ||
        shift.status === 'ACTIVE' ||
        shift.status === 'ON_BREAK' ||
        shift.status === 'OVERTIME' ||
        unifiedStatus.isWorking;
      if (isWorking) {
        workingCount++;
      }

      // Kiểm tra đi trễ (vào ca sau 08:15)
      let startedLate = false;
      if (shift.startTime) {
        const sDate = new Date(shift.startTime);
        const sVnHours = (sDate.getUTCHours() + 7) % 24;
        const sVnMin = sDate.getUTCMinutes();
        const startTotalMin = sVnHours * 60 + sVnMin;
        if (startTotalMin > SHIFT_START_LIMIT_MINUTES && startTotalMin < SHIFT_END_LIMIT_MINUTES) {
          startedLate = true;
          lateCount++;
        }
      }

      // QUY TẮC 1: Chưa vào ca sau 08:15 (và chưa có đơn nghỉ phép đã duyệt)
      if (isAfter0815 && (shift.status === 'NOT_STARTED' || !shift.status) && !approvedLeaveUserIds.has(emp.id)) {
        resultAlerts.push({
          id: `absent_${emp.id}`,
          userId: emp.id,
          userName: empName,
          userCode: empCode,
          department: emp.department,
          reason: 'Chưa vào ca sau 08:15 (chưa có phép đã duyệt)',
          severity: 'MEDIUM',
          type: 'LATE_OR_ABSENT',
          actionType: 'EMPLOYEE',
        });
      }

      // QUY TẮC 2: Đang trong ca nhưng mất tín hiệu/heartbeat quá N phút (Dùng chung hàm trạng thái thống nhất)
      // Bỏ qua nhân viên đang tạm rời ca (ON_BREAK) vì họ chủ động tạm dừng GPS
      if (isWorking && shift.status !== 'ON_BREAK') {
        const isStaleSignal =
          unifiedStatus.category === 'STALE' ||
          unifiedStatus.category === 'OFFLINE' ||
          emp.isLocationStale === true ||
          marker?.isLocationStale === true;

        if (isStaleSignal) {
          resultAlerts.push({
            id: `heartbeat_${emp.id}`,
            userId: emp.id,
            userName: empName,
            userCode: empCode,
            department: emp.department,
            reason: `Đang làm nhưng mất tín hiệu > ${HEARTBEAT_STALE_MINUTES} phút (${unifiedStatus.statusLabel})`,
            severity: 'HIGH',
            type: 'LOST_HEARTBEAT',
            actionType: 'EMPLOYEE',
          });
        }
      }


      // QUY TẮC 3: Check-in ngoài vùng geofence của điểm đã chọn
      if (chk) {
        const lat = chk.latitude ?? chk.startLatitude;
        const lng = chk.longitude ?? chk.startLongitude;
        if (lat != null && lng != null && geofences.length > 0) {
          const matchedGf = findGeofenceForPoint(lat, lng, geofences);
          if (!matchedGf) {
            resultAlerts.push({
              id: `geofence_${emp.id}`,
              userId: emp.id,
              userName: empName,
              userCode: empCode,
              department: emp.department,
              reason: 'Check-in ngoài vùng geofence cho phép',
              severity: 'HIGH',
              type: 'GEOFENCE_VIOLATION',
              actionType: 'EMPLOYEE',
            });
          }
        }
      }

      // QUY TẮC 4: Quá 17:30 mà ca thường chưa kết thúc (quên kết thúc ca)
      // Ca đang tăng ca (OVERTIME) được phép làm đến 22:00, không bị cảnh báo quên kết thúc ca sau 17:30
      const isShiftOvertime = shift.status === 'OVERTIME';
      const isPastOvertimeLimit = currentDayMinutes >= 22 * 60; // 22:00 (1320 phút)
      if (isAfter1730 && isWorking) {
        const sDate = shift.startTime ? new Date(shift.startTime) : null;
        const sMin = sDate ? ((sDate.getUTCHours() + 7) % 24) * 60 + sDate.getUTCMinutes() : 0;
        if (!isShiftOvertime || isPastOvertimeLimit) {
          if (sMin < SHIFT_END_LIMIT_MINUTES) {
            resultAlerts.push({
              id: `forgot_end_${emp.id}`,
              userId: emp.id,
              userName: empName,
              userCode: empCode,
              department: emp.department,
              reason: isShiftOvertime
                ? 'Quá 22:00 chưa kết thúc ca tăng ca (nghi quên kết thúc ca)'
                : 'Quá 17:30 chưa kết thúc ca (nghi quên kết thúc ca)',
              severity: 'HIGH',
              type: 'FORGOT_END_SHIFT',
              actionType: 'EMPLOYEE',
            });
          }
        }
      }

      // QUY TẮC 6: Chưa gửi báo cáo ngày (sau 17:30)
      if (isAfter1730 && (isWorking || shift.status === 'ENDED')) {
        if (!submittedReportUserIds.has(emp.id)) {
          resultAlerts.push({
            id: `report_${emp.id}`,
            userId: emp.id,
            userName: empName,
            userCode: empCode,
            department: emp.department,
            reason: 'Đã qua 17:30 nhưng chưa nộp báo cáo ngày',
            severity: 'MEDIUM',
            type: 'MISSING_DAILY_REPORT',
            actionType: 'EMPLOYEE',
          });
        }
      }

      // QUY TẮC 7: Đang tăng ca
      if (isAfter1730 && isWorking) {
        resultAlerts.push({
          id: `overtime_${emp.id}`,
          userId: emp.id,
          userName: empName,
          userCode: empCode,
          department: emp.department,
          reason: 'Đang làm việc tăng ca sau 17:30',
          severity: 'LOW',
          type: 'OVERTIME',
          actionType: 'EMPLOYEE',
        });
      }
    }

    // QUY TẮC 5: Có đơn nghỉ phép đang chờ duyệt (đếm và dẫn tới trang Xin phép)
    if (pendingLeaves.length > 0) {
      resultAlerts.push({
        id: 'pending_leaves_alert',
        userName: `${pendingLeaves.length} đơn xin phép`,
        reason: 'Có đơn nghỉ phép đang chờ quản lý phê duyệt',
        severity: 'MEDIUM',
        type: 'PENDING_LEAVE',
        actionType: 'LEAVE_PAGE',
      });
    }

    // Sắp xếp cảnh báo: HIGH -> MEDIUM -> LOW
    const severityWeight: Record<AlertSeverity, number> = {
      HIGH: 3,
      MEDIUM: 2,
      LOW: 1,
    };
    resultAlerts.sort((a, b) => severityWeight[b.severity] - severityWeight[a.severity]);

    // Dòng tóm tắt đầu khối:
    // "Hôm nay: X đang làm, Y trễ, Z cần chú ý"
    const highAndMedCount = resultAlerts.filter(a => a.severity !== 'LOW').length;
    let summary = '';
    if (highAndMedCount === 0 && lateCount === 0) {
      summary = 'Mọi thứ ổn';
    } else {
      summary = `Hôm nay: ${workingCount} đang làm, ${lateCount} trễ, ${highAndMedCount} cần chú ý`;
    }

    return {
      alerts: resultAlerts,
      summaryText: summary,
      stats: {
        working: workingCount,
        late: lateCount,
        attention: highAndMedCount,
      },
    };
  }, [employees, markers, checkins, geofences, leaves, dailyReports, nowMs]);

  const handleViewRoute = useCallback((userId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const today = getTodayDateStringGMT7();
    router.push(`/employees/${userId}?date=${today}`);
  }, [router]);

  const handleViewDetail = useCallback((userId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onSelectEmployee(userId);
  }, [onSelectEmployee]);

  const handleOpenLeaves = useCallback((e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    router.push('/leaves');
  }, [router]);

  const handleAlertClick = useCallback((alert: AssistantAlert) => {
    if (alert.actionType === 'LEAVE_PAGE') {
      handleOpenLeaves();
    } else if (alert.userId) {
      handleViewDetail(alert.userId);
    }
  }, [handleOpenLeaves, handleViewDetail]);

  // Badge màu sắc theo mức độ
  const renderSeverityBadge = (sev: AlertSeverity) => {
    switch (sev) {
      case 'HIGH':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/25 shrink-0">
            Cao
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25 shrink-0">
            Vừa
          </span>
        );
      case 'LOW':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/25 shrink-0">
            Tin
          </span>
        );
    }
  };

  // Icon theo loại cảnh báo
  const renderAlertIcon = (type: AssistantAlert['type']) => {
    switch (type) {
      case 'LOST_HEARTBEAT':
        return <Radio size={13} className="text-red-400 shrink-0 mt-0.5" />;
      case 'GEOFENCE_VIOLATION':
        return <MapPinOff size={13} className="text-red-400 shrink-0 mt-0.5" />;
      case 'FORGOT_END_SHIFT':
        return <Clock size={13} className="text-red-400 shrink-0 mt-0.5" />;
      case 'LATE_OR_ABSENT':
        return <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />;
      case 'PENDING_LEAVE':
        return <Calendar size={13} className="text-amber-400 shrink-0 mt-0.5" />;
      case 'MISSING_DAILY_REPORT':
        return <FileText size={13} className="text-amber-400 shrink-0 mt-0.5" />;
      case 'OVERTIME':
        return <TrendingUp size={13} className="text-blue-400 shrink-0 mt-0.5" />;
      default:
        return <AlertCircle size={13} className="text-amber-400 shrink-0 mt-0.5" />;
    }
  };

  return (
    <>
      {/* Box ngoài giao diện chính (Trợ lý AI Dashboard) */}
      <div className={`rounded-2xl bg-gradient-to-br from-[var(--fp-bg-hover)] to-[var(--fp-bg-panel)] border border-[var(--fp-accent-border)] shadow-[var(--fp-shadow-sm)] p-3 flex flex-col justify-between animate-fp-fade-up relative overflow-hidden group ${className}`}>
        
        {/* Conic Glow Border Beam when alerts exist */}
        {alerts.length > 0 && (
          <div
            aria-hidden="true"
            className="absolute -inset-[2px] rounded-2xl overflow-hidden pointer-events-none z-0"
          >
            <div
              className="w-[200%] h-[200%] absolute -top-1/2 -left-1/2 animate-fp-conic"
              style={{
                background:
                  'conic-gradient(from 0deg, transparent 0deg, rgba(250,93,25,0.7) 35deg, transparent 80deg)',
              }}
            />
          </div>
        )}

        {/* Header với dòng tóm tắt */}
        <div className="relative z-10">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h3 className="text-[var(--fp-accent)] font-bold text-xs flex items-center gap-1.5 shrink-0">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500" />
              </span>
              ✨ Trợ lý AI
              {!loading && alerts.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[var(--fp-accent)]/20 text-[var(--fp-accent)] border border-[var(--fp-accent)]/30">
                  {alerts.length}
                </span>
              )}
            </h3>

            {loading ? (
              <span className="text-[10px] text-[var(--fp-text-muted)] animate-pulse">
                Đang quét...
              </span>
            ) : alerts.length > 0 ? (
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="text-[10px] font-medium text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-[var(--fp-bg-elevated)] transition-colors"
                title="Mở rộng danh sách cảnh báo"
              >
                <span>Xem hết</span>
                <ChevronRight size={12} />
              </button>
            ) : null}
          </div>

          {/* Dòng tóm tắt đầu khối */}
          {loading ? (
            <div className="h-4 w-44 rounded bg-slate-200 dark:bg-slate-700/60 animate-pulse my-0.5" />
          ) : (
            <p className={`text-xs font-semibold leading-relaxed tracking-tight ${
              stats.attention > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}>
              {summaryText}
            </p>
          )}
        </div>

        {/* Danh sách 2 cảnh báo ưu tiên hàng đầu hiển thị gọn gàng */}
        <div className="mt-2 flex flex-col gap-1.5">
          {loading ? (
            <>
              <div className="h-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/50 animate-pulse border border-[var(--fp-border)]/50" />
              <div className="h-8 rounded-lg bg-slate-200/70 dark:bg-slate-700/50 animate-pulse border border-[var(--fp-border)]/50" />
            </>
          ) : alerts.length === 0 ? (
            <div className="flex items-center gap-2 py-1 text-[11px] text-[var(--fp-text-muted)]">
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
              <span>
                {employees.length === 0
                  ? 'Chưa có dữ liệu nhân viên hôm nay.'
                  : 'Hệ thống bình thường, chưa có cảnh báo phát sinh.'}
              </span>
            </div>
          ) : (
            alerts.slice(0, 2).map((alt) => (
              <div
                key={alt.id}
                onClick={() => handleAlertClick(alt)}
                className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-[var(--fp-bg-panel)]/80 hover:bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)]/80 cursor-pointer transition-all hover:scale-[1.01]"
              >
                <div className="flex items-start gap-1.5 min-w-0">
                  {renderAlertIcon(alt.type)}
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[var(--fp-text-primary)] truncate">
                      {alt.userName} {alt.userCode ? `(${alt.userCode})` : ''}
                    </p>
                    <p className="text-[10px] text-[var(--fp-text-secondary)] truncate">
                      {alt.reason}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {renderSeverityBadge(alt.severity)}
                  {alt.type === 'PENDING_LEAVE' ? (
                    <button
                      type="button"
                      onClick={(e) => handleOpenLeaves(e)}
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 transition-colors"
                      title="Mở trang đơn xin phép"
                    >
                      Mở đơn
                    </button>
                  ) : alt.userId ? (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => handleViewRoute(alt.userId!, e)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 transition-colors"
                        title="Xem lộ trình hôm nay"
                      >
                        Lộ trình
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleViewDetail(alt.userId!, e)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] transition-colors"
                        title="Xem chi tiết nhân viên"
                      >
                        Chi tiết
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* MODAL MỞ RỘNG TOÀN BỘ DANH SÁCH CẢNH BÁO */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-[6000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fp-fade-in"
          onClick={() => setIsModalOpen(false)}
        >
          <div 
            className="w-full max-w-lg bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-fp-scale-in"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-[var(--fp-border)] flex items-center justify-between bg-[var(--fp-bg-panel)]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--fp-accent)]/15 text-[var(--fp-accent)] flex items-center justify-center border border-[var(--fp-accent)]/20">
                  <AlertCircle size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--fp-text-primary)] flex items-center gap-2">
                    Bảng cảnh báo thông minh
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--fp-accent)]/20 text-[var(--fp-accent)] font-bold">
                      {alerts.length} cảnh báo
                    </span>
                  </h3>
                  <p className="text-[11px] text-[var(--fp-text-secondary)]">{summaryText}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] rounded-lg hover:bg-[var(--fp-bg-elevated)] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal List Body */}
            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-2">
              {alerts.length === 0 ? (
                <div className="text-center py-8 text-xs text-[var(--fp-text-muted)]">
                  Không có cảnh báo nào trong hôm nay.
                </div>
              ) : (
                alerts.map((alt) => (
                  <div
                    key={alt.id}
                    onClick={() => {
                      handleAlertClick(alt);
                      setIsModalOpen(false);
                    }}
                    className="p-3 rounded-xl bg-[var(--fp-bg-elevated)]/80 hover:bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] flex items-center justify-between gap-3 cursor-pointer transition-all hover:border-[var(--fp-accent)]/50 group"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 p-1 rounded-md bg-[var(--fp-bg-card)]">
                        {renderAlertIcon(alt.type)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-[var(--fp-text-primary)] truncate">
                            {alt.userName}
                          </p>
                          {alt.userCode && (
                            <span className="text-[10px] text-[var(--fp-text-muted)]">
                              #{alt.userCode}
                            </span>
                          )}
                          {alt.department && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-[var(--fp-bg-panel)] text-[var(--fp-text-muted)] border border-[var(--fp-border)]">
                              {alt.department}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--fp-text-secondary)] mt-0.5">
                          {alt.reason}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {renderSeverityBadge(alt.severity)}
                      {alt.type === 'PENDING_LEAVE' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            handleOpenLeaves(e);
                            setIsModalOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 border border-amber-500/30 transition-colors flex items-center gap-1"
                          title="Mở trang đơn xin phép"
                        >
                          <Calendar size={12} />
                          <span>Mở đơn</span>
                        </button>
                      ) : alt.userId ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              handleViewRoute(alt.userId!, e);
                              setIsModalOpen(false);
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 transition-colors flex items-center gap-1"
                            title="Xem lộ trình hôm nay"
                          >
                            <Navigation size={12} />
                            <span>Lộ trình</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              handleViewDetail(alt.userId!, e);
                              setIsModalOpen(false);
                            }}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--fp-bg-panel)] hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-primary)] border border-[var(--fp-border)] transition-colors flex items-center gap-1"
                            title="Xem chi tiết nhân viên"
                          >
                            <ExternalLink size={12} />
                            <span>Chi tiết</span>
                          </button>
                        </div>
                      ) : null}
                      <ChevronRight size={14} className="text-[var(--fp-text-muted)] group-hover:text-[var(--fp-text-primary)] group-hover:translate-x-0.5 transition-all" />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-between text-[11px] text-[var(--fp-text-muted)]">
              <span>Tự làm mới mỗi 30 giây</span>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-3 py-1.5 rounded-lg font-semibold bg-[var(--fp-bg-elevated)] hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-primary)] transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});
