'use client';
import { useDeveloperAccess, devFetch } from './providers/DeveloperAccessProvider';

import { X, Globe, Map, Shield, Server, Bell, Activity, Database, CheckCircle, RefreshCw } from '@/icons';
import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { authFetch } from '@/lib/auth';
import { useSocket } from '@/components/providers/SocketProvider';
import { useVisibilityInterval } from '@/hooks/useVisibilityInterval';
import { BRANDING } from '@/config/branding';
import GfxQualitySwitch from '@/components/three/GfxQualitySwitch';
import '@/components/calm/dialogs/calm-dialogs.css';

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

export const SETTINGS_TABS = [
  { id: 'general', label: 'Cơ bản', icon: Globe },
  { id: 'maps', label: 'Bản đồ & Geofence', icon: Map },
  { id: 'notifications', label: 'Thông báo', icon: Bell },
  { id: 'security', label: 'Bảo mật & Phiên', icon: Shield },
  { id: 'system', label: 'Máy chủ', icon: Server },
] as const;

export type SettingsTabId = (typeof SETTINGS_TABS)[number]['id'];

export function formatUptime(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

/**
 * Modal Cài đặt hệ thống (SH-170…183) — Calm Enterprise theo ShellDialogs › Modal Cài đặt.
 * Giữ nguyên: GET/PUT /admin/settings, tab "Máy chủ" chỉ developer (devFetch /admin/system/health, poll 10 s),
 * socket `settings:updated` khi mở, lưu rồi đóng (alert chỉ khi throw — SH-171 giữ nguyên), X / nền / Đóng; không Esc.
 * Mọi hook khai báo trước `return null` (SH-183).
 */
export default function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const isDeveloper = useDeveloperAccess();
  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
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

  return createPortal(
    <div className="fp-calm calm-dlg-root">
      {/* Backdrop click interceptor (SH-172: nền đóng, không Esc, không hỏi thay đổi chưa lưu) */}
      <div className="calm-dlg-backdrop" onClick={onClose} aria-hidden="true" />
      <SettingsModalView
        isDeveloper={isDeveloper}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={settings}
        onChange={handleChange}
        isSaving={isSaving}
        onSave={handleSave}
        onClose={onClose}
        healthData={healthData}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={fetchHealthMetrics}
      />
    </div>,
    document.body
  );
}

export interface SettingsModalViewProps {
  isDeveloper: boolean;
  activeTab: SettingsTabId;
  onTabChange: (tab: SettingsTabId) => void;
  settings: Record<string, any>;
  onChange: (key: string, value: any) => void;
  isSaving: boolean;
  onSave: () => void;
  onClose: () => void;
  healthData: SystemHealthData | null;
  healthLoading: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
}

/** Phần hiển thị thuần của modal Cài đặt (thẻ hộp thoại, dải tab, 5 tab, footer) — test được bằng react-dom/server. */
export function SettingsModalView({
  isDeveloper,
  activeTab,
  onTabChange,
  settings,
  onChange: handleChange,
  isSaving,
  onSave: handleSave,
  onClose,
  healthData,
  healthLoading,
  healthError,
  onRefreshHealth: fetchHealthMetrics,
}: SettingsModalViewProps) {
  const tabs = SETTINGS_TABS.filter((tab) => tab.id !== 'system' || isDeveloper);

  return (
      <div className="calm-dlg calm-dlg--xl" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
        {/* Header */}
        <div className="calm-dlg-h">
          <h2 id="settings-modal-title" className="calm-dlg-title">Cài đặt hệ thống</h2>
          <span className="calm-dlg-chip calm-dlg-chip--mute" title="Khi đang mở, thay đổi từ máy chủ (settings:updated) được gộp vào form">Đồng bộ trực tiếp khi mở</span>
          <button type="button" onClick={onClose} className="calm-dlg-x" aria-label="Đóng cài đặt">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="calm-set-body">
          {/* Dải tab (SH-182: cuộn ngang trên mobile, dọc từ sm) */}
          <div className="calm-set-tabs" role="tablist" aria-label="Nhóm cài đặt">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className="calm-set-tab"
                >
                  <Icon size={16} aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Main Content Area */}
          <div className="calm-set-panel" role="tabpanel">
            {/* TAB: GENERAL */}
            {activeTab === 'general' && (
              <>
                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <label className="calm-dlg-label" htmlFor="settings-company-name">Tên Công Ty / Tổ Chức</label>
                    <input
                      id="settings-company-name"
                      type="text"
                      value={settings['company.name'] || BRANDING.name}
                      onChange={(e) => handleChange('company.name', e.target.value)}
                      className="calm-dlg-input"
                      style={{ maxWidth: 360 }}
                    />
                  </div>
                </div>

                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title">Múi giờ hệ thống</div>
                    <div className="calm-dlg-row-desc">{BRANDING.timezoneLabel}</div>
                    <div className="calm-dlg-caption" style={{ marginTop: 2 }}>
                      Toàn bộ quy tắc ca làm việc (08:00 - 11:30, 13:00 - 17:30, ngưỡng trễ 08:15) được tính cố định theo giờ Việt Nam.
                    </div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--info">Cố định nghiệp vụ</span>
                </div>

                <div className="calm-dlg-row calm-dlg-row--col">
                  {/* SH-176 / SH-300: cùng store localStorage fieldpulse_gfx_setting với popover chân rail */}
                  <GfxQualitySwitch />
                </div>
              </>
            )}

            {/* TAB: MAPS */}
            {activeTab === 'maps' && (
              <>
                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title" id="settings-geofence-alerts-label">Bật cảnh báo Geofence Real-time</div>
                    <div className="calm-dlg-row-desc">Hệ thống sẽ gửi push notification khi nhân viên ra khỏi vùng vẽ.</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!!settings['maps.geofenceAlerts']}
                    aria-labelledby="settings-geofence-alerts-label"
                    onClick={() => handleChange('maps.geofenceAlerts', !settings['maps.geofenceAlerts'])}
                    className="calm-dlg-switch"
                  />
                </div>

                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title">Provider Bản đồ tích hợp</div>
                    <div className="calm-dlg-row-desc">Bản đồ đang sử dụng lớp ArcGIS World Imagery kết hợp OpenStreetMap.</div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">ArcGIS / OSM (Mặc định)</span>
                </div>
              </>
            )}

            {/* TAB: NOTIFICATIONS */}
            {activeTab === 'notifications' && (
              <>
                {/* Push notification */}
                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title">Push Notifications (Expo Mobile)</div>
                    <div className="calm-dlg-row-desc">Gửi thông báo tới thiết bị đã cài đặt ứng dụng di động Bảo Long Scrap Hub.</div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--ok">Tự động</span>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">Theo quyền thiết bị</span>
                </div>

                {/* Email report: Disabled with Coming Soon */}
                <div className="calm-dlg-row calm-dlg-row--disabled">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title" id="settings-email-report-label">Email Báo Cáo Tuần</div>
                    <div className="calm-dlg-row-desc">Tự động tổng hợp và gửi báo cáo chấm công tuần qua SMTP/SendGrid.</div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">Sắp ra mắt</span>
                  <button type="button" role="switch" aria-checked={false} disabled aria-labelledby="settings-email-report-label" className="calm-dlg-switch" />
                </div>
              </>
            )}

            {/* TAB: SECURITY */}
            {activeTab === 'security' && (
              <>
                {/* 2FA: Disabled with Coming Soon */}
                <div className="calm-dlg-row calm-dlg-row--disabled">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title" id="settings-2fa-label">Bắt buộc Xác thực 2 Lớp (2FA)</div>
                    <div className="calm-dlg-row-desc">
                      Xác thực qua ứng dụng Authenticator (TOTP). Tính năng đang phát triển và chưa kích hoạt để tránh khóa nhầm tài khoản.
                    </div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">Sắp ra mắt</span>
                  <button type="button" role="switch" aria-checked={false} disabled aria-labelledby="settings-2fa-label" className="calm-dlg-switch" />
                </div>

                {/* Force Logout: Disabled with explanation (SH-180: copy giữ nguyên) */}
                <div className="calm-dlg-row">
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title">Đăng xuất hàng loạt (Force Logout All)</div>
                    <div className="calm-dlg-row-desc">
                      Hệ thống hiện dùng JWT không trạng thái (stateless). Tính năng thu hồi phiên tức thời sẽ khả dụng khi bổ sung bảng Session / Token Blacklist.
                    </div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">Sắp ra mắt</span>
                  <button type="button" disabled className="calm-dlg-btn calm-dlg-btn--sm">Vô hiệu hóa</button>
                </div>
                <div className="calm-dlg-caption">Thu hồi từng phiên: menu tài khoản › Thiết bị & phiên đăng nhập.</div>
              </>
            )}

            {/* TAB: SYSTEM / SERVER (SH-181: chỉ developer) */}
            {isDeveloper && activeTab === 'system' && (
              <>
                <div className="calm-dlg-row" style={{ paddingTop: 0 }}>
                  <div className="calm-dlg-row-main">
                    <div className="calm-dlg-row-title">Giám sát Máy chủ (Đo thật từ API)</div>
                    <div className="calm-dlg-row-desc">Thông số thực tế từ Node.js process và cơ sở dữ liệu.</div>
                  </div>
                  <span className="calm-dlg-chip calm-dlg-chip--mute">Tự làm mới 10 s</span>
                  <button
                    type="button"
                    onClick={fetchHealthMetrics}
                    disabled={healthLoading}
                    className="calm-dlg-btn calm-dlg-btn--sm"
                  >
                    <RefreshCw size={13} className={healthLoading ? 'animate-spin' : ''} aria-hidden="true" />
                    Làm mới
                  </button>
                </div>

                {healthError ? (
                  <div role="alert" className="calm-dlg-alert">{healthError}</div>
                ) : !healthData ? (
                  <div role="status" className="calm-dlg-status">Đang tải thông số máy chủ...</div>
                ) : (
                  <>
                    {/* Primary Grid Metrics */}
                    <div className="calm-set-metrics">
                      {/* CPU Usage */}
                      <div className="calm-dlg-card">
                        <div className="calm-set-metric-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>CPU Load ({healthData?.cpu?.cores ?? 0} Cores)</span>
                          <Activity size={14} aria-hidden="true" />
                        </div>
                        <div className="calm-dlg-mono calm-set-metric-value">{healthData?.cpu?.usagePercent ?? 0} %</div>
                        <div className="calm-set-metric-sub">Load 1m: {healthData?.cpu?.loadAvg?.[0] ?? 0}</div>
                        <div className="calm-set-bar" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, Math.max(3, healthData?.cpu?.usagePercent ?? 0))}%` }} />
                        </div>
                      </div>

                      {/* RAM Usage */}
                      <div className="calm-dlg-card">
                        <div className="calm-set-metric-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>RAM Heap / System</span>
                          <Server size={14} aria-hidden="true" />
                        </div>
                        <div className="calm-dlg-mono calm-set-metric-value">{healthData?.memory?.heapUsedMB ?? 0} MB</div>
                        <div className="calm-set-metric-sub">
                          / {healthData?.memory?.heapTotalMB ?? 0} MB (Hệ thống {healthData?.memory?.systemUsagePercent ?? 0}%)
                        </div>
                        <div className="calm-set-bar" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, Math.max(5, healthData?.memory?.systemUsagePercent ?? 0))}%` }} />
                        </div>
                      </div>

                      {/* Database Latency */}
                      <div className="calm-dlg-card">
                        <div className="calm-set-metric-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>Độ trễ Database</span>
                          <Database size={14} aria-hidden="true" />
                        </div>
                        <div className="calm-dlg-mono calm-set-metric-value">
                          {healthData?.database?.latencyMs != null && healthData.database.latencyMs >= 0 ? healthData.database.latencyMs : '--'} ms
                        </div>
                        <div className="calm-set-metric-sub">SELECT 1 query</div>
                        <div className="calm-set-metric-ok">
                          <CheckCircle size={12} aria-hidden="true" />
                          <span>PostgreSQL Kết nối tốt</span>
                        </div>
                      </div>
                    </div>

                    {/* Operational Details Card */}
                    <div className="calm-dlg-card">
                      <div className="calm-dlg-row-title" style={{ marginBottom: 6 }}>Thông tin Tiến trình & Lịch trình</div>
                      <dl className="calm-set-details">
                        <dt>Thời gian hoạt động (Uptime)</dt>
                        <dd className="calm-dlg-mono">{formatUptime(healthData?.uptimeSeconds ?? 0)}</dd>
                        <dt>Node.js Runtime</dt>
                        <dd className="calm-dlg-mono">{healthData?.nodeVersion ?? 'N/A'} ({healthData?.platform ?? 'N/A'})</dd>
                        <dt>Cron Tự động Checkout (17:30)</dt>
                        <dd>
                          {healthData?.cron?.lastAutoCheckout
                            ? `${new Date(healthData.cron.lastAutoCheckout.timestamp).toLocaleTimeString('vi-VN')} (${healthData.cron.lastAutoCheckout.updatedCount} ca)`
                            : 'Chưa kích hoạt trong phiên này'}
                        </dd>
                        <dt>Bộ nhớ đệm (Cache)</dt>
                        <dd>{healthData?.cache?.provider ?? 'In-Memory (LRU)'}</dd>
                        <dt>Phiên bản / Commit Git</dt>
                        <dd className="calm-dlg-mono">{healthData?.version?.commit ? healthData.version.commit.slice(0, 10) : 'dev'}</dd>
                        <dt>Giới hạn Rate Limit</dt>
                        <dd className="calm-dlg-mono">{healthData?.rateLimit?.maxRequests ?? 100} req / {healthData?.rateLimit?.windowMinutes ?? 1}m</dd>
                      </dl>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer (SH-171 giữ nguyên: PUT toàn bộ object rồi đóng; alert chỉ khi throw) */}
        <div className="calm-dlg-f calm-dlg-f--end">
          <button type="button" onClick={onClose} className="calm-dlg-btn">
            Đóng
          </button>
          <button type="button" onClick={handleSave} disabled={isSaving} className="calm-dlg-btn calm-dlg-btn--primary">
            {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>
      </div>
  );
}
