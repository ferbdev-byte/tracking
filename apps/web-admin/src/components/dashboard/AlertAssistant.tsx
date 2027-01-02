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
  CheckCircle2,
  Radio,
  Navigation,
  ExternalLink
} from '@/icons';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, findGeofenceForPoint } from '../../lib/geoUtils';
import { authFetch } from '../../lib/auth';
import { operationalFetch } from '../../lib/operationalCache';
import { useVisibilityInterval } from '../../hooks/useVisibilityInterval';
import { getTodayDateStringGMT7 } from '../../lib/dateUtils';
import { isAdminRole, getUnifiedEmployeeStatus } from '../../lib/trackingStatusUtils';
import { Chip, type ChipTone } from '../calm/Chip';
import { CalmDialog } from '../calm/dashboard/CalmDialog';
import styles from './AlertAssistant.module.css';
import '../calm/dashboard/calm-dashboard.css';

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
      // Đếm như ô Vào ca: ca còn mở từ hôm trước không tính là "đang làm" hôm nay (cảnh báo bên dưới vẫn dùng isWorking).
      if (unifiedStatus.isWorking) {
        workingCount++;
      }

      // Kiểm tra đi trễ (vào ca sau 08:15)
      // B179: người miễn chấm công (attendanceMode EXEMPT) không bị tính trễ, không bị báo "chưa vào ca"
      const exempt = String(emp.attendanceMode || '').toUpperCase() === 'EXEMPT';
      let startedLate = false;
      if (shift.startTime && !exempt) {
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
      if (!exempt && isAfter0815 && (shift.status === 'NOT_STARTED' || !shift.status) && !approvedLeaveUserIds.has(emp.id)) {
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

  // Chip mức độ: Cao / Vừa / Tin (DB-078)
  const SEVERITY_CHIP: Record<AlertSeverity, { label: string; tone: ChipTone }> = {
    HIGH: { label: 'Cao', tone: 'danger' },
    MEDIUM: { label: 'Vừa', tone: 'warn' },
    LOW: { label: 'Tin', tone: 'info' },
  };
  const renderSeverityBadge = (sev: AlertSeverity) => (
    <Chip tone={SEVERITY_CHIP[sev].tone}>{SEVERITY_CHIP[sev].label}</Chip>
  );

  // Icon theo loại cảnh báo (mặc định AlertCircle), màu theo mức độ
  const renderAlertIcon = (type: AssistantAlert['type'], severity: AlertSeverity) => {
    const cls = `calm-alert-icon ${severity === 'HIGH' ? 'is-high' : severity === 'MEDIUM' ? 'is-medium' : 'is-low'}`;
    switch (type) {
      case 'LOST_HEARTBEAT':
        return <Radio size={20} className={cls} aria-hidden="true" />;
      case 'GEOFENCE_VIOLATION':
        return <MapPinOff size={20} className={cls} aria-hidden="true" />;
      case 'FORGOT_END_SHIFT':
        return <Clock size={20} className={cls} aria-hidden="true" />;
      case 'LATE_OR_ABSENT':
        return <AlertTriangle size={20} className={cls} aria-hidden="true" />;
      case 'PENDING_LEAVE':
        return <Calendar size={20} className={cls} aria-hidden="true" />;
      case 'MISSING_DAILY_REPORT':
        return <FileText size={20} className={cls} aria-hidden="true" />;
      case 'OVERTIME':
        return <TrendingUp size={20} className={cls} aria-hidden="true" />;
      default:
        return <AlertCircle size={20} className={cls} aria-hidden="true" />;
    }
  };

  // Nút hành động của một dòng cảnh báo: "Mở đơn" (đơn nghỉ) hoặc "Lộ trình" + "Chi tiết" (nhân viên)
  const renderActions = (alt: AssistantAlert, closeAfter: boolean) => {
    const after = () => { if (closeAfter) setIsModalOpen(false); };
    if (alt.type === 'PENDING_LEAVE') {
      return (
        <button
          type="button"
          className="calm-btn calm-btn--sm"
          onClick={(e) => { handleOpenLeaves(e); after(); }}
          title="Mở trang đơn xin phép"
        >
          {closeAfter && <Calendar size={12} aria-hidden="true" />}
          Mở đơn
        </button>
      );
    }
    if (!alt.userId) return null;
    return (
      <>
        <button
          type="button"
          className="calm-btn calm-btn--sm"
          onClick={(e) => { handleViewRoute(alt.userId!, e); after(); }}
          title="Xem lộ trình hôm nay"
        >
          {closeAfter && <Navigation size={12} aria-hidden="true" />}
          Lộ trình
        </button>
        <button
          type="button"
          className="calm-btn calm-btn--sm"
          onClick={(e) => { handleViewDetail(alt.userId!, e); after(); }}
          title="Xem chi tiết nhân viên"
        >
          {closeAfter && <ExternalLink size={12} aria-hidden="true" />}
          Chi tiết
        </button>
      </>
    );
  };

  const renderAlertRow = (alt: AssistantAlert, closeAfter: boolean) => (
    <div
      key={alt.id}
      className="calm-alert-row"
      onClick={() => {
        handleAlertClick(alt);
        if (closeAfter) setIsModalOpen(false);
      }}
    >
      {renderAlertIcon(alt.type, alt.severity)}
      <div className="calm-alert-body">
        <button
          type="button"
          className="calm-link-btn"
          onClick={(e) => { e.stopPropagation(); handleAlertClick(alt); if (closeAfter) setIsModalOpen(false); }}
        >
          {alt.userName}
          {alt.userCode ? <span className="calm-small calm-amt"> {closeAfter ? `#${alt.userCode}` : `(${alt.userCode})`}</span> : null}
          {closeAfter && alt.department ? <> <Chip tone="mute">{alt.department}</Chip></> : null}
        </button>
        <div className="calm-alert-reason">{alt.reason}</div>
      </div>
      <div className="calm-alert-actions">
        {renderSeverityBadge(alt.severity)}
        {renderActions(alt, closeAfter)}
      </div>
    </div>
  );

  return (
    <>
      {/* DB-ALERT · card "Trợ lý AI" */}
      <section
        className={`${styles.card} calm-card calm-alert-card ${className}`}
        aria-labelledby="calm-alert-title"
      >
        {/* Keep the accent inside a one-pixel track, clear of text and controls. */}
        {alerts.length > 0 && (
          <div key={alerts.length} aria-hidden="true" className={styles.signalTrack} />
        )}

        <div className="calm-alert-head">
          <span
            aria-hidden="true"
            className={`${styles.statusDot} calm-alert-dot`}
            style={{ background: alerts.length > 0 ? 'var(--calm-warning-text)' : 'var(--calm-success-text)' }}
          />
          <h2 id="calm-alert-title" className="calm-alert-title">Trợ lý AI</h2>
          {!loading && alerts.length > 0 && (
            <Chip tone="warn" aria-label={`${alerts.length} cảnh báo`}>{alerts.length}</Chip>
          )}
          <span style={{ flex: 1 }} />
          {loading ? (
            <span className="calm-small">Đang quét...</span>
          ) : alerts.length > 0 ? (
            <button
              type="button"
              className="calm-btn calm-btn--sm"
              onClick={() => setIsModalOpen(true)}
              title="Mở rộng danh sách cảnh báo"
            >
              Xem hết
            </button>
          ) : null}
        </div>

        {loading ? (
          <div aria-busy="true" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="calm-alert-sk" style={{ width: '80%' }} />
            <span className="calm-alert-sk" style={{ width: '60%' }} />
          </div>
        ) : (
          <>
            {/* Dòng tóm tắt đầu khối */}
            <p className={`calm-alert-summary ${stats.attention > 0 ? 'is-attention' : 'is-ok'}`} style={{ margin: 0 }}>
              {summaryText}
            </p>

            {/* Danh sách 2 cảnh báo ưu tiên hàng đầu */}
            {alerts.length === 0 ? (
              <div className="calm-card calm-card--sunk" style={{ padding: 14, display: 'flex', gap: 8, alignItems: 'center', color: 'var(--calm-ink-muted)' }}>
                <CheckCircle2 size={16} aria-hidden="true" style={{ color: 'var(--calm-success-text)', flex: 'none' }} />
                <span>
                  {employees.length === 0
                    ? 'Chưa có dữ liệu nhân viên hôm nay.'
                    : 'Hệ thống bình thường, chưa có cảnh báo phát sinh.'}
                </span>
              </div>
            ) : (
              <div className="calm-alert-list">
                {alerts.slice(0, 2).map((alt) => renderAlertRow(alt, false))}
              </div>
            )}
          </>
        )}
      </section>

      {/* Modal "Bảng cảnh báo thông minh" */}
      <CalmDialog
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Bảng cảnh báo thông minh"
        titleExtra={<Chip tone="warn">{alerts.length} cảnh báo</Chip>}
        closeLabel="Đóng bảng cảnh báo"
        width={720}
        footer={
          <>
            <span className="calm-small">Tự làm mới mỗi 30 giây</span>
            <span style={{ flex: 1 }} />
            <button type="button" className="calm-btn" onClick={() => setIsModalOpen(false)}>Đóng</button>
          </>
        }
      >
        <p className={`calm-alert-summary ${stats.attention > 0 ? 'is-attention' : 'is-ok'}`} style={{ margin: 0 }}>
          {summaryText}
        </p>
        {alerts.length === 0 ? (
          <div className="calm-card calm-card--sunk" style={{ padding: 14, color: 'var(--calm-ink-muted)' }}>
            Không có cảnh báo nào trong hôm nay.
          </div>
        ) : (
          <div className="calm-alert-list">
            {alerts.map((alt) => renderAlertRow(alt, true))}
          </div>
        )}
      </CalmDialog>
    </>
  );
});
