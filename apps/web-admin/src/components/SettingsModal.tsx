'use client';
import { useDeveloperAccess, devFetch } from './providers/DeveloperAccessProvider';

import { X, Globe, Map, Shield, Server, Bell, Save, Trash2, LogOut, Activity, Database, CheckCircle, AlertCircle, Clock, RefreshCw } from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { authFetch } from '@/lib/auth';
import { useSocket } from '@/components/providers/SocketProvider';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { BRANDING } from '@/config/branding';
import { useGSAP, animateModalEnter, gsap, isReducedMotion } from '@/lib/motion';
import GfxQualitySwitch from '@/components/three/GfxQualitySwitch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface SystemHealthData {
  status: 'healthy' | 'degraded' | string;
  serverTime: string;
  uptimeSeconds: number;
  nodeVersion: string;
  platform: string;
  cpu: {
    cores: number;
    model: string;
    loadAvg: number[];
    usagePercent: number;
  };
  memory: {
    heapUsedMB: number;
    heapTotalMB: number;
    rssMB: number;
    systemTotalMB: number;
    systemFreeMB: number;
    systemUsagePercent: number;
  };
  database: {
    status: string;
    latencyMs: number;
  };
  version: {
    commit: string;
    serviceId: string | null;
    instanceId: string | null;
  };
  cron: {
    lastAutoCheckout: {
      timestamp: string;
      updatedCount: number;
      status: string;
      error?: string;
    } | null;
    scheduledTime: string;
  };
  rateLimit: {
    windowMinutes: number;
    maxRequests: number;
  };
  cache: {
    provider: string;
    redisConnected: boolean;
  };
}

export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const isDeveloper = useDeveloperAccess();
  const [activeTab, setActiveTab] = useState('general');
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<Record<string, any>>({
    'company.name': BRANDING.name,
    'system.timezone': BRANDING.defaultTimezone,
    'maps.geofenceAlerts': true,
    'maps.provider': 'ArcGIS Hybrid & OSM',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [healthData, setHealthData] = useState<SystemHealthData | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);

  const { socket } = useSocket();

  // Load real server health
  const fetchHealthMetrics = useCallback(async () => {
    try {
      setHealthLoading(true);
      setHealthError(null);
      const res = await devFetch(`${API_URL}/api/v1/admin/system/health`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setHealthData(data);
    } catch (err: any) {
      console.error('Failed to load system health:', err);
      setHealthError('Không thể lấy chỉ số máy chủ (yêu cầu quyền quản trị).');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    if (open) {
      // Fetch persisted settings from server
      authFetch(`${API_URL}/api/v1/admin/settings`)
        .then(async (res) => {
          if (!res.ok) {
            const text = await res.text();
            throw new Error(`API error ${res.status}: ${text.slice(0, 100)}`);
          }
          return res.json();
        })
        .then((data) => {
          if (data && Object.keys(data).length > 0) {
            setSettings((prev) => ({ ...prev, ...data }));
          }
        })
        .catch((err) => console.error('Failed to load settings', err));

      fetchHealthMetrics();
    }
  }, [open, fetchHealthMetrics]);

  useEffect(() => {
    if (!socket || !open) return;

    const handleSettingsUpdated = (updates: any) => {
      setSettings((prev) => ({ ...prev, ...updates }));
    };

    socket.on('settings:updated', handleSettingsUpdated);
    return () => {
      socket.off('settings:updated', handleSettingsUpdated);
    };
  }, [socket, open]);

  // Initial fetch when opening system tab
  useEffect(() => {
    if (activeTab === 'system' && open && isDeveloper) {
      fetchHealthMetrics();
    }
  }, [activeTab, open, isDeveloper, fetchHealthMetrics]);

  // Periodic poll with Page Visibility (chỉ poll khi modal mở và đang xem tab system)
  useVisibilityInterval(fetchHealthMetrics, 10000, {
    enabled: open && activeTab === 'system' && isDeveloper,
  });

  if (!open || !mounted) return null;

  const handleChange = (key: string, value: any) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await authFetch(`${API_URL}/api/v1/admin/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      onClose();
    } catch (err) {
      console.error('Failed to save settings', err);
      alert('Lưu cài đặt thất bại');
    } finally {
      setIsSaving(false);
    }
  };

  const formatUptime = (seconds: number) => {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (days > 0) return `${days}d ${hours}h ${mins}m`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m ${seconds % 60}s`;
  };

  const modalContainerRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    if (open && modalContainerRef.current) {
      const card = modalContainerRef.current.querySelector('.modal-card');
      if (card) animateModalEnter(card);
      if (isReducedMotion()) {
        gsap.set(modalContainerRef.current, { autoAlpha: 1, clearProps: 'opacity,visibility' });
      } else {
        gsap.fromTo(
          modalContainerRef.current,
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.2, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity,visibility' }
        );
      }
    }
  }, { scope: modalContainerRef, dependencies: [open] });

  return createPortal(
    <div 
      ref={modalContainerRef}
      className="fixed inset-0 z-[9999] flex justify-center items-center p-4 sm:p-6 overflow-hidden bg-black/60 backdrop-blur-sm"
    >
      {/* Backdrop click interceptor */}
      <div
        className="fixed inset-0"
        onClick={onClose}
      />

      {/* Modal Content */}
      <div className="modal-card relative w-full max-w-4xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-xl)] flex flex-col max-h-[90vh] overflow-hidden shrink-0">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--fp-accent)]/10 border border-[var(--fp-accent)]/30 flex items-center justify-center text-[var(--fp-accent)]">
              <Globe size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--fp-text-primary)] leading-tight">Cài đặt hệ thống</h2>
              <p className="text-sm text-[var(--fp-text-muted)] mt-0.5">Cấu hình toàn cục & thông số máy chủ thật</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-muted)] hover:text-[var(--fp-text-primary)] transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-col sm:flex-row flex-1 overflow-hidden">
          {/* Sidebar Tabs */}
          <div className="w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex sm:flex-col overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="flex sm:flex-col gap-2 p-4 w-max sm:w-auto">
              {[
                { id: 'general', label: 'Cơ bản', icon: <Globe size={16} /> },
                { id: 'maps', label: 'Bản đồ & Geofence', icon: <Map size={16} /> },
                { id: 'notifications', label: 'Thông báo', icon: <Bell size={16} /> },
                { id: 'security', label: 'Bảo mật & Phiên', icon: <Shield size={16} /> },
                { id: 'system', label: 'Máy chủ', icon: <Server size={16} /> },
              ].filter(tab => tab.id !== 'system' || isDeveloper).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                    activeTab === tab.id
                      ? 'bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] border border-[var(--fp-accent)]/20 shadow-sm'
                      : 'text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] hover:text-[var(--fp-text-primary)] border border-transparent'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 p-6 overflow-y-auto bg-[var(--fp-bg-base)]">
            {/* TAB: GENERAL */}
            {activeTab === 'general' && (
              <div className="space-y-6 animate-fp-fade-up">
                <div>
                  <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Cấu hình Cơ bản</h3>
                  <p className="text-xs text-[var(--fp-text-muted)] mt-1">Thông tin nhận diện và múi giờ nghiệp vụ.</p>
                </div>
                <div className="space-y-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-[var(--fp-text-secondary)]">Tên Công Ty / Tổ Chức</label>
                    <input
                      type="text"
                      value={settings['company.name'] || BRANDING.name}
                      onChange={(e) => handleChange('company.name', e.target.value)}
                      className="bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-xl px-4 py-2.5 text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-[var(--fp-text-secondary)]">Múi giờ hệ thống</label>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[var(--fp-accent)]/10 text-[var(--fp-accent)] font-semibold">Cố định nghiệp vụ</span>
                    </div>
                    <input
                      type="text"
                      readOnly
                      value={BRANDING.timezoneLabel}
                      className="bg-[var(--fp-bg-panel)]/50 border border-[var(--fp-border)] rounded-xl px-4 py-2.5 text-[var(--fp-text-muted)] cursor-not-allowed text-sm"
                    />
                    <p className="text-xs text-[var(--fp-text-muted)] mt-0.5">
                      Toàn bộ quy tắc ca làm việc (08:00 - 11:30, 13:00 - 17:30, ngưỡng trễ 08:15) được tính cố định theo giờ Việt Nam.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--fp-border)]">
                    <GfxQualitySwitch />
                  </div>
                </div>
              </div>
            )}

            {/* TAB: MAPS */}
            {activeTab === 'maps' && (
              <div className="space-y-6 animate-fp-fade-up">
                <div>
                  <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Bản đồ & Geofence</h3>
                  <p className="text-xs text-[var(--fp-text-muted)] mt-1">Cấu hình định vị và lớp phủ bản đồ hiện trường.</p>
                </div>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div>
                      <h4 className="font-medium text-[var(--fp-text-primary)]">Bật cảnh báo Geofence Real-time</h4>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">Hệ thống sẽ gửi push notification khi nhân viên ra khỏi vùng vẽ.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings['maps.geofenceAlerts']}
                        onChange={(e) => handleChange('maps.geofenceAlerts', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div>
                      <h4 className="font-medium text-[var(--fp-text-primary)]">Provider Bản đồ tích hợp</h4>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">Bản đồ đang sử dụng lớp ArcGIS World Imagery kết hợp OpenStreetMap.</p>
                    </div>
                    <span className="text-xs px-3 py-1.5 rounded-lg bg-[var(--fp-bg-elevated)] border border-[var(--fp-border)] text-[var(--fp-text-secondary)] font-medium">
                      ArcGIS / OSM (Mặc định)
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <div className="space-y-6 animate-fp-fade-up">
                <div>
                  <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Quản lý Thông báo</h3>
                  <p className="text-xs text-[var(--fp-text-muted)] mt-1">Các kênh truyền thông báo tới quản trị và nhân viên.</p>
                </div>
                <div className="space-y-4">
                  {/* Push notification */}
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center">
                        <Bell size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-[var(--fp-text-primary)]">Push Notifications (Expo Mobile)</h4>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-semibold">
                            Tự động
                          </span>
                        </div>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Gửi thông báo tới thiết bị đã cài đặt ứng dụng di động FieldPulse.</p>
                      </div>
                    </div>
                    <span className="text-xs text-[var(--fp-text-muted)] font-medium">Theo quyền thiết bị</span>
                  </div>

                  {/* Email report: Disabled with Coming Soon */}
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]/60 opacity-80">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-orange-500/10 text-orange-500 flex items-center justify-center">
                        <Globe size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-[var(--fp-text-secondary)]">Email Báo Cáo Tuần</h4>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 font-semibold">
                            Sắp ra mắt
                          </span>
                        </div>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Tự động tổng hợp và gửi báo cáo chấm công tuần qua SMTP/SendGrid.</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-not-allowed">
                      <input type="checkbox" checked={false} disabled className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] opacity-40 rounded-full"></div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SECURITY */}
            {activeTab === 'security' && (
              <div className="space-y-6 animate-fp-fade-up">
                <div>
                  <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Bảo mật & Phiên làm việc</h3>
                  <p className="text-xs text-[var(--fp-text-muted)] mt-1">Cơ chế xác thực tài khoản và quản lý phiên đăng nhập.</p>
                </div>
                <div className="space-y-4">
                  {/* 2FA: Disabled with Coming Soon */}
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]/60 opacity-85">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-slate-500/10 text-slate-400 flex items-center justify-center">
                        <Shield size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-[var(--fp-text-secondary)]">Bắt buộc Xác thực 2 Lớp (2FA)</h4>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 font-semibold">
                            Sắp ra mắt
                          </span>
                        </div>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                          Xác thực qua ứng dụng Authenticator (TOTP). Tính năng đang phát triển và chưa kích hoạt để tránh khóa nhầm tài khoản.
                        </p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-not-allowed">
                      <input type="checkbox" checked={false} disabled className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] opacity-40 rounded-full"></div>
                    </label>
                  </div>

                  {/* Force Logout: Disabled with explanation */}
                  <div className="flex items-center justify-between p-4 rounded-xl border border-amber-500/20 bg-amber-500/5">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-amber-400">Đăng xuất hàng loạt (Force Logout All)</h4>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 font-semibold">
                          Sắp ra mắt
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">
                        Hệ thống hiện dùng JWT không trạng thái (stateless). Tính năng thu hồi phiên tức thời sẽ khả dụng khi bổ sung bảng Session / Token Blacklist.
                      </p>
                    </div>
                    <button
                      disabled
                      className="flex items-center gap-2 px-3 py-1.5 bg-gray-500/10 text-[var(--fp-text-muted)] border border-[var(--fp-border)] rounded-lg text-xs font-semibold cursor-not-allowed"
                    >
                      <LogOut size={14} />
                      Vô hiệu hóa
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: SYSTEM / SERVER */}
            {isDeveloper && activeTab === 'system' && (
              <div className="space-y-6 animate-fp-fade-up">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Giám sát Máy chủ (Đo thật từ API)</h3>
                    <p className="text-xs text-[var(--fp-text-muted)] mt-1">Thông số thực tế từ Node.js process và cơ sở dữ liệu.</p>
                  </div>
                  <button
                    onClick={fetchHealthMetrics}
                    disabled={healthLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--fp-border)] text-xs text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] transition-colors disabled:opacity-50"
                  >
                    <RefreshCw size={13} className={healthLoading ? 'animate-spin' : ''} />
                    Làm mới
                  </button>
                </div>

                {healthError ? (
                  <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-sm flex items-center gap-3">
                    <AlertCircle size={18} />
                    <span>{healthError}</span>
                  </div>
                ) : !healthData ? (
                  <div className="p-8 text-center text-[var(--fp-text-muted)] text-sm">Đang tải thông số máy chủ...</div>
                ) : (
                  <>
                    {/* Primary Grid Metrics */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* CPU Usage */}
                      <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[var(--fp-text-secondary)]">CPU Load ({healthData?.cpu?.cores ?? 0} Cores)</span>
                          <Activity size={16} className="text-[var(--fp-accent)]" />
                        </div>
                        <div className="flex items-end gap-1.5">
                          <span className="text-2xl font-extrabold text-[var(--fp-text-primary)]">
                            {healthData?.cpu?.usagePercent ?? 0}
                          </span>
                          <span className="text-xs text-[var(--fp-text-muted)] mb-1">% (Load 1m: {healthData?.cpu?.loadAvg?.[0] ?? 0})</span>
                        </div>
                        <div className="w-full bg-[var(--fp-border)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[var(--fp-accent)] h-full transition-all duration-700"
                            style={{ width: `${Math.min(100, Math.max(3, healthData?.cpu?.usagePercent ?? 0))}%` }}
                          />
                        </div>
                      </div>

                      {/* RAM Usage */}
                      <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[var(--fp-text-secondary)]">RAM Heap / System</span>
                          <Server size={16} className="text-emerald-500" />
                        </div>
                        <div className="flex items-end gap-1.5">
                          <span className="text-2xl font-extrabold text-[var(--fp-text-primary)]">
                            {healthData?.memory?.heapUsedMB ?? 0}
                          </span>
                          <span className="text-xs text-[var(--fp-text-muted)] mb-1">
                            MB / {healthData?.memory?.heapTotalMB ?? 0} MB (Hệ thống {healthData?.memory?.systemUsagePercent ?? 0}%)
                          </span>
                        </div>
                        <div className="w-full bg-[var(--fp-border)] h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-emerald-500 h-full transition-all duration-700"
                            style={{ width: `${Math.min(100, Math.max(5, healthData?.memory?.systemUsagePercent ?? 0))}%` }}
                          />
                        </div>
                      </div>

                      {/* Database Latency */}
                      <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[var(--fp-text-secondary)]">Độ trễ Database</span>
                          <Database size={16} className={healthData?.database?.status === 'healthy' ? 'text-blue-500' : 'text-red-500'} />
                        </div>
                        <div className="flex items-end gap-1.5">
                          <span className="text-2xl font-extrabold text-[var(--fp-text-primary)]">
                            {healthData?.database?.latencyMs != null && healthData.database.latencyMs >= 0 ? healthData.database.latencyMs : '--'}
                          </span>
                          <span className="text-xs text-[var(--fp-text-muted)] mb-1">ms (SELECT 1 query)</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                          <CheckCircle size={12} />
                          <span>PostgreSQL Kết nối tốt</span>
                        </div>
                      </div>
                    </div>

                    {/* Operational Details Card */}
                    <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] space-y-3">
                      <h4 className="text-xs font-semibold text-[var(--fp-text-secondary)] uppercase tracking-wider">Thông tin Tiến trình & Lịch trình</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Thời gian hoạt động (Uptime)</span>
                          <span className="font-medium text-[var(--fp-text-primary)]">{formatUptime(healthData?.uptimeSeconds ?? 0)}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Node.js Runtime</span>
                          <span className="font-medium text-[var(--fp-text-primary)]">{healthData?.nodeVersion ?? 'N/A'} ({healthData?.platform ?? 'N/A'})</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Cron Tự động Checkout (17:30)</span>
                          <span className="font-medium text-[var(--fp-text-primary)]">
                            {healthData?.cron?.lastAutoCheckout
                              ? `${new Date(healthData.cron.lastAutoCheckout.timestamp).toLocaleTimeString('vi-VN')} (${healthData.cron.lastAutoCheckout.updatedCount} ca)`
                              : 'Chưa kích hoạt trong phiên này'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Bộ nhớ đệm (Cache)</span>
                          <span className="font-medium text-[var(--fp-text-primary)]">{healthData?.cache?.provider ?? 'In-Memory (LRU)'}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Phiên bản / Commit Git</span>
                          <span className="font-mono text-[var(--fp-text-primary)]">{healthData?.version?.commit ? healthData.version.commit.slice(0, 10) : 'dev'}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-[var(--fp-border)]/50">
                          <span className="text-[var(--fp-text-muted)]">Giới hạn Rate Limit</span>
                          <span className="font-medium text-emerald-400">
                            {healthData?.rateLimit?.maxRequests ?? 100} req / {healthData?.rateLimit?.windowMinutes ?? 1}m
                          </span>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl font-medium text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] transition-colors text-sm"
          >
            Đóng
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium text-white bg-[var(--fp-accent)] hover:opacity-90 transition-opacity shadow-[0_0_15px_var(--fp-accent-glow)] disabled:opacity-50 text-sm"
          >
            <Save size={16} />
            {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

