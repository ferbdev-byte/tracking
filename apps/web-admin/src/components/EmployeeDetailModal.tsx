'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { X, MapPin, Clock, Briefcase, Users, CheckCircle2, AlertTriangle, Camera, Play, Calendar, Trash2, Info } from 'lucide-react';
import Link from 'next/link';
import { EmployeeDetail } from '../hooks/useRealtimeTracking';
import { getTodayDateStringGMT7 } from '../lib/dateUtils';
import { authFetch } from '../lib/auth';
import CheckinPhotoModal from './CheckinPhotoModal';
import { useGSAP, animateFadeUp, animateStagger, gsap, isReducedMotion } from '../lib/motion';
import { Chip } from './calm/Chip';
import './calm/dashboard/calm-dashboard.css';

interface EmployeeDetailModalProps {
  employee: EmployeeDetail | null;
  open: boolean;
  onClose: () => void;
}

/** DB-222 · nhãn banner theo trạng thái theo dõi (giữ ánh xạ hôm nay, kể cả mặc định "CHƯA VÀO CA"). */
export function getTrackingBadge(status: string, _isStale: boolean): { label: string; tone: 'is-live' | 'is-recent' | 'is-stale' | 'is-offline' | 'is-mute' } {
  switch (status) {
    case 'LIVE':
      return { label: 'TRỰC TUYẾN', tone: 'is-live' };
    case 'RECENT':
      return { label: 'GẦN ĐÂY', tone: 'is-recent' };
    case 'STALE':
      return { label: 'TRỄ TÍN HIỆU', tone: 'is-stale' };
    case 'GPS_STALE_HEARTBEAT_RECENT':
      return { label: 'ĐỢI GPS', tone: 'is-recent' };
    case 'OFFLINE':
      return { label: 'NGOẠI TUYẾN', tone: 'is-offline' };
    case 'NOT_TRACKING':
      return { label: 'MẤT GPS', tone: 'is-mute' };
    default:
      return { label: 'CHƯA VÀO CA', tone: 'is-mute' };
  }
}

const timeHMS = (value: string) =>
  new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const timeHM = (value: string) =>
  new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export default function EmployeeDetailModal({ employee, open, onClose }: EmployeeDetailModalProps) {
  const [historyData, setHistoryData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCheckinId, setSelectedCheckinId] = useState<string | null>(null);

  // State for EXEMPT Days Off
  const [exemptMonth, setExemptMonth] = useState(() => getTodayDateStringGMT7().substring(0, 7));
  const [exemptData, setExemptData] = useState<any>(null);
  const [exemptLoading, setExemptLoading] = useState(false);
  const [exemptError, setExemptError] = useState<string | null>(null);
  const [newExemptDate, setNewExemptDate] = useState('');
  const [newExemptNote, setNewExemptNote] = useState('');
  const [exemptActionLoading, setExemptActionLoading] = useState(false);

  const fetchExemptDays = useCallback(async () => {
    if (!employee?.id || employee.attendanceMode !== 'EXEMPT') return;
    setExemptLoading(true);
    setExemptError(null);
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await authFetch(`${API_URL}/api/v1/admin/users/${employee.id}/exempt-days?month=${exemptMonth}`);
      if (!res.ok) {
        throw new Error('Không thể tải danh sách ngày nghỉ');
      }
      const data = await res.json();
      setExemptData(data);
    } catch (err: any) {
      setExemptError(err.message || 'Lỗi khi tải ngày nghỉ');
    } finally {
      setExemptLoading(false);
    }
  }, [employee?.id, employee?.attendanceMode, exemptMonth]);

  useEffect(() => {
    if (open && employee?.attendanceMode === 'EXEMPT') {
      fetchExemptDays();
    }
  }, [open, employee?.attendanceMode, fetchExemptDays]);

  const handleAddExemptDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExemptDate || !employee?.id) return;
    setExemptActionLoading(true);
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await authFetch(`${API_URL}/api/v1/admin/users/${employee.id}/exempt-days`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: newExemptDate, note: newExemptNote })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Thêm ngày nghỉ thất bại');
      }
      setNewExemptDate('');
      setNewExemptNote('');
      await fetchExemptDays();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setExemptActionLoading(false);
    }
  };

  const handleDeleteExemptDay = async (date: string) => {
    if (!employee?.id || !confirm(`Xác nhận xóa ngày nghỉ ${date}?`)) return;
    setExemptActionLoading(true);
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
      const res = await authFetch(`${API_URL}/api/v1/admin/users/${employee.id}/exempt-days/${date}`, {
        method: 'DELETE'
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Xóa ngày nghỉ thất bại');
      }
      await fetchExemptDays();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setExemptActionLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !employee?.id) {
      setHistoryData(null);
      return;
    }

    const controller = new AbortController();
    const fetchHistory = async () => {
      setLoading(true);
      setError(null);
      try {
        const todayStr = getTodayDateStringGMT7();
        const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
        const res = await authFetch(`${API_URL}/api/v1/admin/employees/${employee.id}/history?date=${todayStr}`, { signal: controller.signal });

        if (!res.ok) {
           if (res.status === 404) throw new Error("Không tìm thấy dữ liệu");
           throw new Error("Không thể tải lịch sử");
        }

        const data = await res.json();
        if (!controller.signal.aborted) {
          setHistoryData(data);
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchHistory();
    return () => controller.abort();
  }, [employee?.id, open]);

  const attendances = historyData?.attendances || [];
  const checkins = historyData?.checkins || [];
  const timelineEvents: any[] = [];

  attendances.forEach((a: any) => {
    timelineEvents.push({ type: 'start', time: new Date(a.startTime), label: 'Bắt đầu ca', id: `start-${a.id}` });
    if (a.endTime) {
      timelineEvents.push({ type: 'end', time: new Date(a.endTime), label: 'Kết thúc ca', id: `end-${a.id}` });
    }
  });
  checkins.forEach((c: any) => {
    timelineEvents.push({ type: 'checkin', time: new Date(c.deviceTime), label: 'Check-in', data: c, id: `chk-${c.id}` });
  });

  timelineEvents.sort((a, b) => b.time.getTime() - a.time.getTime());

  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (open && containerRef.current) {
      if (isReducedMotion()) {
        gsap.set(containerRef.current, { autoAlpha: 1, clearProps: 'all' });
      } else {
        const sections = containerRef.current.querySelectorAll('.emp-detail-section');
        if (sections.length > 0) {
          animateStagger(sections, { duration: 0.28 }, 0.04);
        } else {
          animateFadeUp(containerRef.current, { duration: 0.25 });
        }
      }
    }
  }, { scope: containerRef, dependencies: [open, employee?.id] });

  if (!open || !employee) return null;

  const todayStr = getTodayDateStringGMT7();
  const badge = getTrackingBadge(employee.trackingStatus, employee.isLocationStale);
  const displayName = employee.fullName || employee.name || employee.username;
  const initials = (employee.fullName ? employee.fullName.substring(0, 2) : employee.username.substring(0, 2)).toUpperCase();
  const shiftStatus = employee.shift.status;
  const shiftChip = shiftStatus === 'WORKING'
    ? { label: 'ĐANG LÀM', tone: 'ok' as const }
    : shiftStatus === 'ENDED'
      ? { label: 'KẾT THÚC', tone: 'mute' as const }
      : { label: 'CHƯA VÀO CA', tone: 'warn' as const };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết nhân viên ${displayName}`}
      className="calm-drw"
    >
      {/* DB-221 · đầu drawer */}
      <div className="emp-detail-section calm-drw-head">
        <span className="calm-av calm-av--lg is-on" aria-hidden="true">
          {employee.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={employee.avatarUrl}
              alt=""
              className="calm-av-img"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          ) : initials}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="calm-drw-name" style={{ margin: 0 }}>{displayName}</h2>
          <div className="calm-small">
            <span className="calm-amt">{(employee.employeeCode || 'No ID').toUpperCase()}</span> • {employee.roleName || employee.role}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="calm-icon-btn"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {/* Content */}
      <div className="calm-drw-body">

        {/* DB-222 · banner trạng thái theo dõi */}
        <div className={`emp-detail-section calm-card calm-drw-banner ${badge.tone}`}>
          <span className="calm-drw-banner-text">{badge.label}</span>
          <span className="calm-small" style={{ color: 'inherit', opacity: 0.85 }}>
            {employee.secondsSinceLastGps != null
              ? `Cập nhật: ${employee.secondsSinceLastGps}s trước`
              : employee.trackingStatusLabel}
          </span>
          <span style={{ flex: 1 }} />
          {employee.isLocationStale && (
            <Chip tone="warn">
              <AlertTriangle size={10} aria-hidden="true" style={{ verticalAlign: '-1px', marginRight: 3 }} /> STALE
            </Chip>
          )}
        </div>

        {/* DB-223 · banner EXEMPT + DB-224…228 thẻ Ngày nghỉ linh hoạt */}
        {employee.attendanceMode === 'EXEMPT' && !employee.hideAttendanceMode && (
          <>
            <div className="emp-detail-section calm-card calm-drw-banner" style={{ background: 'var(--calm-navy-tint)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>Chế độ: Miễn chấm công</div>
                <div className="calm-small">{employee.attendanceExemptNote || 'Founder duyệt - Làm việc linh hoạt'}</div>
              </div>
              <Chip tone="info">EXEMPT</Chip>
            </div>

            {/* Exempt Days Off Management Card */}
            <div className="emp-detail-section calm-card calm-drw-card" style={{ gap: 10 }}>
              <div className="calm-drw-card-head">
                <Calendar size={14} aria-hidden="true" style={{ color: 'var(--calm-navy)', flex: 'none' }} />
                <span className="calm-drw-card-title">Ngày nghỉ linh hoạt</span>
                {exemptData && (
                  <Chip tone={exemptData.usedCount === 2 ? 'info' : 'warn'}>
                    {exemptData.usedCount} / {exemptData.maxAllowed ?? 4} ngày
                  </Chip>
                )}
              </div>

              {/* Month Picker & Stats */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
                <div>
                  <label className="calm-label" htmlFor="calm-drw-month">Tháng:</label>
                  <input
                    id="calm-drw-month"
                    type="month"
                    value={exemptMonth}
                    onChange={(e) => setExemptMonth(e.target.value)}
                    className="calm-input"
                    style={{ width: 'auto' }}
                  />
                </div>
                {exemptData && (
                  <span className="calm-small" style={{ paddingBottom: 10 }}>
                    Chuẩn: <strong style={{ color: 'var(--calm-ink)' }}>{exemptData.standardWorkDays}</strong> công
                  </span>
                )}
              </div>

              {exemptLoading ? (
                <div className="calm-small" role="status" style={{ padding: '8px 0', textAlign: 'center' }}>
                  Đang tải dữ liệu ngày nghỉ...
                </div>
              ) : exemptError ? (
                <div className="calm-error-box" role="alert">{exemptError}</div>
              ) : (
                <>
                  {/* Declared Days */}
                  <div className="calm-sec">Ngày nghỉ đã chọn ({exemptData?.declaredDays?.length || 0})</div>
                  {exemptData?.declaredDays?.length === 0 ? (
                    <p className="calm-small" style={{ margin: 0 }}>Chưa chọn ngày nghỉ nào trong tháng này</p>
                  ) : (
                    exemptData?.declaredDays?.map((d: any) => {
                      const dateLabel = d.date.split('-').reverse().join('/');
                      return (
                        <div key={d.id} className="calm-drw-exempt-day">
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 600 }} className="calm-amt">
                              {dateLabel}
                              {d.note && <Chip tone="mute" style={{ marginLeft: 6, fontFamily: 'var(--calm-font-sans)' }}>{d.note}</Chip>}
                            </div>
                            <div className="calm-small">
                              Đặt bởi: {d.createdBy?.fullName || 'Hệ thống'} lúc {timeHM(d.createdAt)} {new Date(d.createdAt).toLocaleDateString('vi-VN')}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteExemptDay(d.date)}
                            disabled={exemptActionLoading}
                            title="Xóa ngày nghỉ"
                            aria-label={`Xóa ngày nghỉ ${dateLabel}`}
                            className="calm-btn calm-btn--sm"
                            style={{ color: 'var(--calm-danger-text)', borderColor: 'var(--calm-danger-text)' }}
                          >
                            <Trash2 size={13} aria-hidden="true" /> Xóa
                          </button>
                        </div>
                      );
                    })
                  )}

                  {/* Fallback Days */}
                  {exemptData?.fallbackDays && exemptData.fallbackDays.length > 0 && (
                    <>
                      <div className="calm-sec" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Info size={11} aria-hidden="true" /> Ngày nghỉ bù tự động ({exemptData.fallbackDays.length})
                      </div>
                      {exemptData.fallbackDays.map((fDate: string) => (
                        <div key={fDate} className="calm-drw-fallback-day calm-small">
                          <span className="calm-amt" style={{ color: 'var(--calm-ink)' }}>{fDate.split('-').reverse().join('/')}</span> · Chủ nhật mặc định
                        </div>
                      ))}
                    </>
                  )}

                  {/* Add Day Form (if count < 2) */}
                  {exemptData && exemptData.usedCount < 2 && (
                    <form onSubmit={handleAddExemptDay} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 8, borderTop: '1px solid var(--calm-line)' }}>
                      <div style={{ fontWeight: 600 }}>+ Thêm ngày nghỉ (còn {exemptData.remainingCount} ngày)</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
                        <div style={{ flex: '1 1 130px' }}>
                          <label className="calm-label" htmlFor="calm-drw-add-date">Ngày</label>
                          <input
                            id="calm-drw-add-date"
                            type="date"
                            value={newExemptDate}
                            onChange={(e) => setNewExemptDate(e.target.value)}
                            min={`${exemptMonth}-01`}
                            max={`${exemptMonth}-31`}
                            required
                            className="calm-input"
                          />
                        </div>
                        <div style={{ flex: '2 1 140px' }}>
                          <label className="calm-label" htmlFor="calm-drw-add-note">Ghi chú (tùy chọn)</label>
                          <input
                            id="calm-drw-add-note"
                            type="text"
                            value={newExemptNote}
                            onChange={(e) => setNewExemptNote(e.target.value)}
                            placeholder="Ghi chú (tùy chọn)"
                            className="calm-input"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={exemptActionLoading || !newExemptDate}
                          className="calm-btn calm-btn--primary"
                        >
                          Thêm
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </>
        )}

        {/* DB-229 · Phòng ban / Nhóm */}
        {(employee.department || employee.team) && (
          <div className="emp-detail-section calm-grid-2">
            {employee.department && (
              <div className="calm-card calm-drw-card">
                <span className="calm-small"><Briefcase size={10} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Phòng ban</span>
                <div style={{ fontWeight: 600 }}>{employee.department}</div>
              </div>
            )}
            {employee.team && (
              <div className="calm-card calm-drw-card">
                <span className="calm-small"><Users size={10} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 4 }} />Nhóm</span>
                <div style={{ fontWeight: 600 }}>{employee.team}</div>
              </div>
            )}
          </div>
        )}

        {/* DB-230 · Ca làm việc hôm nay */}
        <div className="emp-detail-section calm-card calm-drw-card">
          <div className="calm-drw-card-head">
            <Clock size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)', flex: 'none' }} />
            <span className="calm-drw-card-title">Ca làm việc hôm nay</span>
            <Chip tone={shiftChip.tone}>{shiftChip.label}</Chip>
          </div>
          <div className="calm-kv"><span>Check-in</span><span className="calm-amt">{employee.shift.startTime ? timeHMS(employee.shift.startTime) : '—'}</span></div>
          <div className="calm-kv"><span>Check-out</span><span className="calm-amt">{employee.shift.endTime ? timeHMS(employee.shift.endTime) : '—'}</span></div>
          <div className="calm-kv"><span>Heartbeat:</span><span className="calm-amt">{employee.shift.lastHeartbeatAt ? timeHMS(employee.shift.lastHeartbeatAt) : '—'}</span></div>
        </div>

        {/* DB-231/232 · Dữ liệu Vị trí */}
        <div className="emp-detail-section" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 className="calm-sec" style={{ margin: 0 }}>Dữ liệu Vị trí</h3>

          <div className="calm-card calm-drw-card">
            <div className="calm-drw-card-head">
              <CheckCircle2 size={14} aria-hidden="true" style={{ color: 'var(--calm-navy)', flex: 'none' }} />
              <span className="calm-drw-card-title">Vị trí Check-in</span>
              {employee.checkinLocation && (
                <span className="calm-small calm-amt">{timeHM(employee.checkinLocation.timestamp)}</span>
              )}
            </div>
            {employee.checkinLocation ? (
              <>
                <div className="calm-kv"><span>Lat/Lng</span><span className="calm-amt">{employee.checkinLocation.latitude.toFixed(6)}, {employee.checkinLocation.longitude.toFixed(6)}</span></div>
                {employee.checkinLocation.accuracy && (
                  <div className="calm-kv"><span>Sai số</span><span>±{Math.round(employee.checkinLocation.accuracy)}m</span></div>
                )}
              </>
            ) : (
              <p className="calm-small" style={{ margin: 0 }}>Chưa có vị trí check-in</p>
            )}
          </div>

          <div className="calm-card calm-drw-card" style={{ borderColor: employee.isLocationStale ? 'var(--calm-warning-text)' : undefined }}>
            <div className="calm-drw-card-head">
              <MapPin size={14} aria-hidden="true" style={{ color: employee.isLocationStale ? 'var(--calm-warning-text)' : 'var(--calm-success-text)', flex: 'none' }} />
              <span className="calm-drw-card-title">{employee.isLocationStale ? 'Vị trí Lần cuối' : 'Vị trí Hiện tại'}</span>
              {employee.lastKnownLocation && (
                <span className="calm-small calm-amt">{timeHM(employee.lastKnownLocation.timestamp)}</span>
              )}
            </div>
            {employee.lastKnownLocation ? (
              <>
                <div className="calm-kv"><span>Lat/Lng</span><span className="calm-amt">{employee.lastKnownLocation.latitude.toFixed(6)}, {employee.lastKnownLocation.longitude.toFixed(6)}</span></div>
                {employee.lastKnownLocation.accuracy != null && (
                  <div className="calm-kv"><span>Sai số</span><span>±{Math.round(employee.lastKnownLocation.accuracy)}m</span></div>
                )}
                {employee.lastKnownLocation.speed != null && (
                  <div className="calm-kv"><span>Tốc độ</span><span>{Math.round(employee.lastKnownLocation.speed * 3.6)} km/h</span></div>
                )}
              </>
            ) : (
              <p className="calm-small" style={{ margin: 0 }}>Không có dữ liệu GPS</p>
            )}
          </div>
        </div>

        {/* DB-233/234 · Nhật ký Hoạt động */}
        <div className="emp-detail-section" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 className="calm-sec" style={{ margin: 0 }}>Nhật ký Hoạt động</h3>

          {loading ? (
            <div className="calm-card calm-skeleton-row" aria-busy="true" role="status">
              {[1,2,3].map(i => <span key={i} className="calm-alert-sk" style={{ width: `${80 - i * 10}%` }} />)}
            </div>
          ) : error ? (
            <div className="calm-error-box" role="alert">{error}</div>
          ) : timelineEvents.length === 0 ? (
            <div className="calm-card calm-card--sunk calm-small" style={{ padding: 14, textAlign: 'center' }}>
              Không có hoạt động nào hôm nay
            </div>
          ) : (
            <div className="calm-card" style={{ padding: '0 12px' }}>
              {timelineEvents.map((evt) => (
                <div key={evt.id} className="calm-drw-log-row">
                  <span className="calm-amt calm-small" style={{ color: 'var(--calm-ink-muted)' }}>{evt.time.toLocaleTimeString('vi-VN')}</span>
                  <span style={{ flex: 1, fontWeight: 500, color: evt.type === 'checkin' ? 'var(--calm-navy)' : undefined }}>{evt.label}</span>
                  {evt.type === 'checkin' && evt.data.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedCheckinId(evt.data.id)}
                      className="calm-btn calm-btn--sm"
                      aria-label={`Xem ảnh check-in ${evt.time.toLocaleTimeString('vi-VN')}`}
                    >
                      <Camera size={12} aria-hidden="true" /> Xem ảnh
                    </button>
                  )}
                  {/* Face match stats hidden temporarily */}
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* DB-235 · chân drawer: một nút "Xem lộ trình / Chi tiết" (cùng đích hôm nay) */}
      <div className="calm-drw-foot">
        <Link
          href={`/employees/${employee.id}?date=${todayStr}`}
          className="calm-btn calm-btn--primary"
          style={{ flex: 1, justifyContent: 'center' }}
        >
          <Play size={14} aria-hidden="true" /> Xem lộ trình / Chi tiết
        </Link>
      </div>

      <CheckinPhotoModal
        checkinId={selectedCheckinId}
        open={!!selectedCheckinId}
        onClose={() => setSelectedCheckinId(null)}
      />
    </div>
  );
}
