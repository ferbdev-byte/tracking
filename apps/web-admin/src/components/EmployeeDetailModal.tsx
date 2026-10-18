'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { X, MapPin, Clock, Briefcase, Users, CheckCircle2, AlertTriangle, ExternalLink, Camera, Play, Calendar, Plus, Trash2, ShieldCheck, Info } from 'lucide-react';
import Link from 'next/link';
import { EmployeeDetail } from '../hooks/useRealtimeTracking';
import { getTodayDateStringGMT7 } from '../lib/dateUtils';
import { authFetch } from '../lib/auth';
import CheckinPhotoModal from './CheckinPhotoModal';
import { useGSAP, animateFadeUp, animateStagger, gsap, isReducedMotion } from '../lib/motion';

interface EmployeeDetailModalProps {
  employee: EmployeeDetail | null;
  open: boolean;
  onClose: () => void;
}

function getTrackingBadge(status: string, isStale: boolean) {
  switch (status) {
    case 'LIVE':
      return { label: 'TRỰC TUYẾN', bg: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500 animate-pulse' };
    case 'RECENT':
      return { label: 'GẦN ĐÂY', bg: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-500' };
    case 'STALE':
      return { label: 'TRỄ TÍN HIỆU', bg: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' };
    case 'GPS_STALE_HEARTBEAT_RECENT':
      return { label: 'ĐỢI GPS', bg: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: 'bg-indigo-500' };
    case 'OFFLINE':
      return { label: 'NGOẠI TUYẾN', bg: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
    case 'NOT_TRACKING':
      return { label: 'MẤT GPS', bg: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' };
    default:
      return { label: 'CHƯA VÀO CA', bg: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' };
  }
}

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

  return (
    <div 
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết nhân viên ${employee.fullName || employee.name || employee.username}`}
      className="bg-white w-full h-full flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="emp-detail-section px-5 py-4 border-b border-slate-200 flex items-start justify-between bg-slate-50 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded bg-slate-800 text-white font-bold text-sm flex items-center justify-center shadow-sm shrink-0 overflow-hidden">
            {employee.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={employee.avatarUrl}
                alt={employee.fullName || employee.username}
                className="w-full h-full object-cover"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
            ) : (
              employee.fullName ? employee.fullName.substring(0, 2).toUpperCase() : employee.username.substring(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-2">
              {employee.fullName || employee.name || employee.username}
            </h2>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">
              {(employee.employeeCode || 'No ID').toUpperCase()} • {employee.roleName || employee.role}
            </p>
          </div>
        </div>
        <button 
          onClick={onClose}
          aria-label="Đóng"
          className="p-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-600 transition-colors"
        >
          <X size={16} strokeWidth={2.5} />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto bg-white p-4 space-y-4">
        
        {/* Tracking Status Banner */}
        <div className={`emp-detail-section p-3 rounded border flex items-center justify-between ${badge.bg}`}>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${badge.dot}`}></span>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider block">{badge.label}</span>
              <span className="text-[10px] font-medium opacity-80">
                {employee.secondsSinceLastGps != null 
                  ? `Cập nhật: ${employee.secondsSinceLastGps}s trước`
                  : employee.trackingStatusLabel}
              </span>
            </div>
          </div>
          {employee.isLocationStale && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 flex items-center gap-1 uppercase tracking-wider">
              <AlertTriangle size={10} /> STALE
            </span>
          )}
        </div>

        {/* Attendance Mode Banner for EXEMPT */}
        {employee.attendanceMode === 'EXEMPT' && !employee.hideJobInfo && (
          <div className="space-y-3">
            <div className="p-3 rounded border border-purple-200 bg-purple-50 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-600"></span>
                <div>
                  <span className="font-bold text-purple-900 block">Chế độ: Miễn chấm công</span>
                  <span className="text-[11px] text-purple-700">{employee.attendanceExemptNote || 'Founder duyệt - Làm việc linh hoạt'}</span>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800 uppercase tracking-wider">
                EXEMPT
              </span>
            </div>

            {/* Exempt Days Off Management Card */}
            <div className="rounded border border-purple-200 bg-white overflow-hidden shadow-sm">
              <div className="bg-purple-50/70 px-3 py-2.5 border-b border-purple-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Calendar size={13} className="text-purple-700" />
                  <span className="text-[11px] font-black text-purple-950 uppercase tracking-wider">
                    Ngày nghỉ linh hoạt
                  </span>
                </div>
                {exemptData && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    exemptData.usedCount === 2 
                      ? 'bg-purple-600 text-white border-purple-700' 
                      : 'bg-purple-100 text-purple-800 border-purple-300'
                  }`}>
                    {exemptData.usedCount} / 2 ngày
                  </span>
                )}
              </div>

              <div className="p-3 space-y-3">
                {/* Month Picker & Stats */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500">Tháng:</span>
                    <input 
                      type="month"
                      value={exemptMonth}
                      onChange={(e) => setExemptMonth(e.target.value)}
                      className="px-2 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  </div>
                  {exemptData && (
                    <span className="text-[10px] font-medium text-slate-500">
                      Chuẩn: <strong className="text-slate-800 font-bold">{exemptData.standardWorkDays}</strong> công
                    </span>
                  )}
                </div>

                {exemptLoading ? (
                  <div className="py-4 text-center text-xs text-slate-400 font-medium">
                    Đang tải dữ liệu ngày nghỉ...
                  </div>
                ) : exemptError ? (
                  <div className="p-2 rounded bg-rose-50 text-rose-700 text-xs font-medium border border-rose-100">
                    {exemptError}
                  </div>
                ) : (
                  <>
                    {/* Declared Days */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Ngày nghỉ đã chọn ({exemptData?.declaredDays?.length || 0})
                      </span>
                      {exemptData?.declaredDays?.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Chưa chọn ngày nghỉ nào trong tháng này</p>
                      ) : (
                        exemptData?.declaredDays?.map((d: any) => (
                          <div 
                            key={d.id} 
                            className="p-2 rounded bg-purple-50/50 border border-purple-100 flex items-center justify-between text-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-purple-900 font-mono">
                                  {d.date.split('-').reverse().join('/')}
                                </span>
                                {d.note && (
                                  <span className="text-[11px] text-slate-600 bg-white px-1.5 py-0.2 rounded border border-purple-100">
                                    {d.note}
                                  </span>
                                )}
                              </div>
                              <span className="text-[9px] text-slate-400 mt-0.5 block">
                                Đặt bởi: {d.createdBy?.fullName || 'Hệ thống'} lúc {new Date(d.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} {new Date(d.createdAt).toLocaleDateString('vi-VN')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteExemptDay(d.date)}
                              disabled={exemptActionLoading}
                              title="Xóa ngày nghỉ"
                              className="p-1 rounded text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors disabled:opacity-50"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Fallback Days */}
                    {exemptData?.fallbackDays && exemptData.fallbackDays.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                          <Info size={11} /> Ngày nghỉ bù tự động ({exemptData.fallbackDays.length})
                        </span>
                        {exemptData.fallbackDays.map((fDate: string) => (
                          <div 
                            key={fDate} 
                            className="p-1.5 px-2 rounded bg-amber-50/70 border border-amber-200/70 flex items-center justify-between text-xs text-amber-900"
                          >
                            <span className="font-bold font-mono text-amber-950">
                              {fDate.split('-').reverse().join('/')}
                            </span>
                            <span className="text-[10px] font-medium text-amber-800 italic">
                              Chủ nhật mặc định
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add Day Form (if count < 2) */}
                    {exemptData && exemptData.usedCount < 2 && (
                      <form onSubmit={handleAddExemptDay} className="pt-2 border-t border-purple-100 space-y-2">
                        <span className="text-[10px] font-bold text-purple-900 uppercase tracking-wider block">
                          + Thêm ngày nghỉ (còn {exemptData.remainingCount} ngày)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input 
                            type="date"
                            value={newExemptDate}
                            onChange={(e) => setNewExemptDate(e.target.value)}
                            min={`${exemptMonth}-01`}
                            max={`${exemptMonth}-31`}
                            required
                            className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 flex-1 focus:outline-none focus:ring-1 focus:ring-purple-500"
                          />
                          <input 
                            type="text"
                            value={newExemptNote}
                            onChange={(e) => setNewExemptNote(e.target.value)}
                            placeholder="Ghi chú (tùy chọn)"
                            className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 flex-1 focus:outline-none focus:ring-1 focus:ring-purple-500"
                          />
                          <button
                            type="submit"
                            disabled={exemptActionLoading || !newExemptDate}
                            className="px-2.5 py-1 text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white rounded transition-colors disabled:opacity-50 shrink-0"
                          >
                            Thêm
                          </button>
                        </div>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Department Info */}
        {!employee.hideJobInfo && (employee.department || employee.team) && (
          <div className="emp-detail-section grid grid-cols-2 gap-2">
            {employee.department && (
              <div className="p-2 rounded bg-slate-50 border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mb-1">
                  <Briefcase size={10} /> Phòng ban
                </span>
                <p className="text-xs font-bold text-slate-800">{employee.department}</p>
              </div>
            )}
            {employee.team && (
              <div className="p-2 rounded bg-slate-50 border border-slate-100">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mb-1">
                  <Users size={10} /> Nhóm
                </span>
                <p className="text-xs font-bold text-slate-800">{employee.team}</p>
              </div>
            )}
          </div>
        )}

        {/* Shift Details */}
        <div className="emp-detail-section rounded border border-slate-200 bg-white overflow-hidden">
          <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
              <Clock size={12} /> Ca làm việc hôm nay
            </span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
              employee.shift.status === 'WORKING' 
                ? 'bg-emerald-100 text-emerald-800' 
                : employee.shift.status === 'ENDED' 
                  ? 'bg-slate-200 text-slate-700' 
                  : 'bg-amber-100 text-amber-800'
            }`}>
              {employee.shift.status === 'WORKING' ? 'ĐANG LÀM' : employee.shift.status === 'ENDED' ? 'KẾT THÚC' : 'CHƯA VÀO CA'}
            </span>
          </div>
          <div className="p-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-widest font-bold block mb-0.5">Check-in</span>
              <span className="font-bold text-slate-700">
                {employee.shift.startTime 
                  ? new Date(employee.shift.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : '—'}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-widest font-bold block mb-0.5">Check-out</span>
              <span className="font-bold text-slate-700">
                {employee.shift.endTime 
                  ? new Date(employee.shift.endTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : '—'}
              </span>
            </div>
            <div className="col-span-2 pt-2 border-t border-slate-100">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest font-bold inline-block mr-2">Heartbeat:</span>
              <span className="font-bold text-slate-700">
                {employee.shift.lastHeartbeatAt 
                  ? new Date(employee.shift.lastHeartbeatAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Location Data */}
        <div className="space-y-2">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            Dữ liệu Vị trí
          </h3>

          <div className="p-3 rounded border border-blue-100 bg-blue-50/50">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-blue-600" /> Vị trí Check-in
              </span>
              {employee.checkinLocation && (
                <span className="text-[10px] font-bold text-blue-700 font-mono">
                  {new Date(employee.checkinLocation.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
            {employee.checkinLocation ? (
              <div className="text-[11px] text-slate-600 space-y-0.5 font-mono">
                <p>Lat/Lng: {employee.checkinLocation.latitude.toFixed(6)}, {employee.checkinLocation.longitude.toFixed(6)}</p>
                {employee.checkinLocation.accuracy && (
                  <p className="text-[10px] text-slate-500">Sai số: ±{Math.round(employee.checkinLocation.accuracy)}m</p>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Chưa có vị trí check-in</p>
            )}
          </div>

          <div className={`p-3 rounded border ${employee.isLocationStale ? 'border-amber-200 bg-amber-50/50' : 'border-emerald-100 bg-emerald-50/50'}`}>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin size={12} className={employee.isLocationStale ? 'text-amber-600' : 'text-emerald-600'} />
                {employee.isLocationStale ? 'Vị trí Lần cuối' : 'Vị trí Hiện tại'}
              </span>
              {employee.lastKnownLocation && (
                <span className="text-[10px] font-bold text-slate-600 font-mono">
                  {new Date(employee.lastKnownLocation.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>
            {employee.lastKnownLocation ? (
              <div className="text-[11px] text-slate-600 space-y-0.5 font-mono">
                <p>Lat/Lng: {employee.lastKnownLocation.latitude.toFixed(6)}, {employee.lastKnownLocation.longitude.toFixed(6)}</p>
                <div className="flex items-center gap-3 text-[10px] text-slate-500 font-sans">
                  {employee.lastKnownLocation.accuracy != null && (
                    <span>Sai số: ±{Math.round(employee.lastKnownLocation.accuracy)}m</span>
                  )}
                  {employee.lastKnownLocation.speed != null && (
                    <span>Tốc độ: {Math.round(employee.lastKnownLocation.speed * 3.6)} km/h</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Không có dữ liệu GPS</p>
            )}
          </div>
        </div>

        {/* Timeline */}
        <div className="pt-2">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">
            Nhật ký Hoạt động
          </h3>
          
          {loading ? (
            <div className="animate-pulse space-y-2">
              {[1,2,3].map(i => <div key={i} className="h-10 bg-slate-100 rounded"></div>)}
            </div>
          ) : error ? (
            <div className="p-2 bg-red-50 text-red-600 rounded text-[11px] font-bold text-center">
              {error}
            </div>
          ) : timelineEvents.length === 0 ? (
            <div className="text-center py-4 bg-slate-50 rounded border border-dashed border-slate-200">
              <p className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Không có hoạt động nào hôm nay</p>
            </div>
          ) : (
            <div className="bg-white rounded border border-slate-200 p-3">
              <div className="relative pl-4 border-l border-slate-200 space-y-5">
                {timelineEvents.map((evt) => (
                  <div key={evt.id} className="relative">
                    {/* Node */}
                    <div className={`absolute -left-[21px] w-2.5 h-2.5 rounded-full ring-[2px] ring-white
                      ${evt.type === 'start' ? 'bg-emerald-500' : 
                        evt.type === 'end' ? 'bg-slate-400' : 
                        'bg-blue-500'}`}
                    ></div>
                    
                    <div className="-mt-1">
                      <p className={`text-[11px] font-bold font-mono ${evt.type === 'checkin' ? 'text-blue-600' : 'text-slate-800'}`}>
                        {evt.time.toLocaleTimeString('vi-VN')}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600">{evt.label}</p>
                      
                      {evt.type === 'checkin' && evt.data.imageUrl && (
                        <button
                          onClick={() => setSelectedCheckinId(evt.data.id)}
                          className="mt-1.5 inline-flex items-center gap-1 bg-slate-100 text-blue-700 hover:bg-slate-200 px-2 py-0.5 rounded text-[10px] font-bold transition-colors uppercase tracking-wider"
                        >
                          <Camera size={10} strokeWidth={2.5} /> Xem ảnh
                        </button>
                      )}
                      
                      {/* Face match stats hidden temporarily */}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between shrink-0">
        <Link
          href={`/employees/${employee.id}?date=${todayStr}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all uppercase tracking-wider"
        >
          <Play size={13} fill="currentColor" /> Xem lộ trình
        </Link>
        <Link
          href={`/employees/${employee.id}?date=${todayStr}`}
          className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 transition-colors uppercase tracking-wider"
        >
          <ExternalLink size={12} /> Chi tiết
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
