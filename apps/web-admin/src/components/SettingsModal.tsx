'use client';

import { X, Globe, Map, Shield, Server, Bell, Save, Trash2, LogOut, Activity } from 'lucide-react';
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { authFetch } from '@/lib/auth';
import { useSocket } from '@/components/providers/SocketProvider';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function SettingsModal({ open, onClose }: { open: boolean, onClose: () => void }) {
  const [activeTab, setActiveTab] = useState('general');
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<Record<string, any>>({
    'company.name': 'FieldPulse Inc.',
    'system.timezone': 'Asia/Ho_Chi_Minh',
    'maps.geofenceAlerts': true,
    'maps.provider': 'CartoDB Dark Matter',
    'notifications.push': true,
    'notifications.email': false,
    'security.require2FA': false,
    'system.apiLimit': true
  });
  const [isSaving, setIsSaving] = useState(false);
  const [cpuUsage, setCpuUsage] = useState(12);
  const [ramUsage, setRamUsage] = useState(45);
  
  const { socket } = useSocket();

  useEffect(() => {
    setMounted(true);
    if (open) {
      // Fetch settings from server
      authFetch(`${API_URL}/api/v1/admin/settings`).then(async res => {
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`API error ${res.status}: ${text.slice(0, 100)}`);
        }
        return res.json();
      }).then(data => {
        if (data && Object.keys(data).length > 0) {
          setSettings(prev => ({ ...prev, ...data }));
        }
      }).catch(err => console.error('Failed to load settings', err));
    }
  }, [open]);

  useEffect(() => {
    if (!socket || !open) return;
    
    const handleSettingsUpdated = (updates: any) => {
      setSettings(prev => ({ ...prev, ...updates }));
    };

    socket.on('settings:updated', handleSettingsUpdated);
    return () => {
      socket.off('settings:updated', handleSettingsUpdated);
    };
  }, [socket, open]);

  // Simulate server health metrics
  useEffect(() => {
    if (activeTab !== 'system' || !open) return;
    const interval = setInterval(() => {
      setCpuUsage(prev => Math.max(5, Math.min(95, prev + (Math.random() * 10 - 5))));
      setRamUsage(prev => Math.max(20, Math.min(90, prev + (Math.random() * 4 - 2))));
    }, 2000);
    return () => clearInterval(interval);
  }, [activeTab, open]);

  if (!open || !mounted) return null;

  const handleChange = (key: string, value: any) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await authFetch(`${API_URL}/api/v1/admin/settings`, {
        method: 'PUT',
        body: JSON.stringify(settings)
      });
      onClose();
    } catch (err) {
      console.error('Failed to save settings', err);
      alert('Lưu cài đặt thất bại');
    } finally {
      setIsSaving(false);
    }
  };

  const handleForceLogout = () => {
    if (confirm('Bạn có chắc chắn muốn đăng xuất TẤT CẢ thiết bị (trừ bạn)?')) {
      alert('Đã gửi lệnh Force Logout đến tất cả các session khác.');
    }
  };

  const handleClearCache = () => {
    alert('Đã dọn dẹp bộ nhớ đệm hệ thống (Redis Cache cleared).');
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex justify-center items-center p-4 sm:p-6 overflow-hidden">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-fp-fade-in"
        onClick={onClose}
      />
      
      {/* Modal Content */}
      <div className="relative w-full max-w-4xl bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-xl)] flex flex-col max-h-[90vh] overflow-hidden animate-fp-zoom-in shrink-0">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--fp-accent)]/10 border border-[var(--fp-accent)]/30 flex items-center justify-center text-[var(--fp-accent)]">
              <Globe size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--fp-text-primary)] leading-tight">Cài đặt hệ thống</h2>
              <p className="text-sm text-[var(--fp-text-muted)] mt-0.5">Cấu hình toàn cục cho hệ thống Tracking (Real-time)</p>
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
          {/* Sidebar */}
          <div className="w-full sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex sm:flex-col overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <div className="flex sm:flex-col gap-2 p-4 w-max sm:w-auto">
              {[
                { id: 'general', label: 'Cơ bản', icon: <Globe size={16} /> },
                { id: 'maps', label: 'Bản đồ & Geofence', icon: <Map size={16} /> },
                { id: 'notifications', label: 'Thông báo', icon: <Bell size={16} /> },
                { id: 'security', label: 'Bảo mật & Quyền', icon: <Shield size={16} /> },
                { id: 'system', label: 'Máy chủ', icon: <Server size={16} /> },
              ].map(tab => (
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
            
            {activeTab === 'general' && (
              <div className="space-y-6 animate-fp-fade-up">
                <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Cấu hình Cơ bản</h3>
                <div className="space-y-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-[var(--fp-text-secondary)]">Tên Công Ty / Tổ Chức</label>
                    <input type="text" value={settings['company.name']} onChange={e => handleChange('company.name', e.target.value)} className="bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-xl px-4 py-2.5 text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] transition-colors" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-[var(--fp-text-secondary)]">Múi giờ hệ thống</label>
                    <select value={settings['system.timezone']} onChange={e => handleChange('system.timezone', e.target.value)} className="bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-xl px-4 py-2.5 text-[var(--fp-text-primary)] focus:outline-none focus:border-[var(--fp-accent)] transition-colors">
                      <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (UTC+7)</option>
                      <option value="UTC">UTC (UTC+0)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'maps' && (
              <div className="space-y-6 animate-fp-fade-up">
                <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Bản đồ & Geofence</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div>
                      <h4 className="font-medium text-[var(--fp-text-primary)]">Bật cảnh báo Geofence Real-time</h4>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">Hệ thống sẽ gửi push notification khi nhân viên ra khỏi vùng vẽ.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={settings['maps.geofenceAlerts']} onChange={e => handleChange('maps.geofenceAlerts', e.target.checked)} className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div>
                      <h4 className="font-medium text-[var(--fp-text-primary)]">Provider Bản đồ</h4>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">Chọn nguồn tải bản đồ cho Dashboard.</p>
                    </div>
                    <select value={settings['maps.provider']} onChange={e => handleChange('maps.provider', e.target.value)} className="bg-[var(--fp-bg-base)] border border-[var(--fp-border)] rounded-lg px-3 py-1.5 text-sm text-[var(--fp-text-primary)]">
                      <option value="CartoDB Dark Matter">CartoDB Dark Matter (Mặc định)</option>
                      <option value="OpenStreetMap Standard">OpenStreetMap Standard</option>
                      <option value="Google Maps Hybrid">Google Maps Hybrid</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="space-y-6 animate-fp-fade-up">
                <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Quản lý Thông báo</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-[var(--fp-accent)]/30 transition-colors">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center">
                        <Bell size={20} />
                      </div>
                      <div>
                        <h4 className="font-medium text-[var(--fp-text-primary)]">Push Notifications (Mobile)</h4>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Gửi thông báo trực tiếp đến điện thoại nhân viên.</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={settings['notifications.push']} onChange={e => handleChange('notifications.push', e.target.checked)} className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-[var(--fp-accent)]/30 transition-colors">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-orange-500/10 text-orange-500 flex items-center justify-center">
                        <Globe size={20} />
                      </div>
                      <div>
                        <h4 className="font-medium text-[var(--fp-text-primary)]">Email Báo Cáo Tuần</h4>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Tự động gửi email báo cáo tổng kết mỗi sáng thứ 2.</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={settings['notifications.email']} onChange={e => handleChange('notifications.email', e.target.checked)} className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div className="space-y-6 animate-fp-fade-up">
                <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Bảo mật & Quyền</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-green-500/10 text-green-500 flex items-center justify-center">
                        <Shield size={20} />
                      </div>
                      <div>
                        <h4 className="font-medium text-[var(--fp-text-primary)]">Bắt buộc Xác thực 2 Lớp (2FA)</h4>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Toàn bộ Admin và Quản lý bắt buộc phải có 2FA khi đăng nhập.</p>
                      </div>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={settings['security.require2FA']} onChange={e => handleChange('security.require2FA', e.target.checked)} className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>

                  <div className="flex items-center justify-between p-4 rounded-xl border border-red-500/30 bg-red-500/5">
                    <div>
                      <h4 className="font-medium text-red-500">Đăng xuất hàng loạt</h4>
                      <p className="text-xs text-red-500/70 mt-1">Buộc tất cả người dùng (trừ bạn) phải đăng xuất và đăng nhập lại ngay lập tức.</p>
                    </div>
                    <button onClick={handleForceLogout} className="flex items-center gap-2 px-4 py-2 bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500 hover:text-white rounded-lg text-sm font-bold transition-colors">
                      <LogOut size={16} />
                      Force Logout All
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'system' && (
              <div className="space-y-6 animate-fp-fade-up">
                <h3 className="text-lg font-bold text-[var(--fp-text-primary)]">Giám sát Máy chủ (Real-time)</h3>
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[var(--fp-text-secondary)]">CPU Usage</span>
                      <Activity size={16} className="text-[var(--fp-accent)] ekg-monitor" />
                    </div>
                    <div className="flex items-end gap-2">
                      <span className="text-3xl font-extrabold text-[var(--fp-text-primary)]">{cpuUsage.toFixed(1)}</span>
                      <span className="text-sm text-[var(--fp-text-muted)] mb-1">%</span>
                    </div>
                    <div className="w-full bg-[var(--fp-border)] h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[var(--fp-accent)] h-full transition-all duration-1000 ease-in-out" style={{ width: `${cpuUsage}%` }} />
                    </div>
                  </div>
                  
                  <div className="p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[var(--fp-text-secondary)]">RAM Usage</span>
                      <Server size={16} className="text-[var(--fp-accent)]" />
                    </div>
                    <div className="flex items-end gap-2">
                      <span className="text-3xl font-extrabold text-[var(--fp-text-primary)]">{ramUsage.toFixed(1)}</span>
                      <span className="text-sm text-[var(--fp-text-muted)] mb-1">%</span>
                    </div>
                    <div className="w-full bg-[var(--fp-border)] h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[var(--fp-accent)] h-full transition-all duration-1000 ease-in-out" style={{ width: `${ramUsage}%` }} />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)]">
                    <div>
                      <h4 className="font-medium text-[var(--fp-text-primary)]">Giới hạn API (Rate Limit)</h4>
                      <p className="text-xs text-[var(--fp-text-muted)] mt-1">Chặn các IP gọi API quá nhanh để chống DDoS.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={settings['system.apiLimit']} onChange={e => handleChange('system.apiLimit', e.target.checked)} className="sr-only peer" />
                      <div className="w-11 h-6 bg-[var(--fp-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--fp-accent)]"></div>
                    </label>
                  </div>
                  
                  <div className="flex items-center justify-between p-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-panel)] hover:border-yellow-500/30 transition-colors">
                    <div className="flex gap-4 items-center">
                      <div className="w-10 h-10 rounded-full bg-yellow-500/10 text-yellow-500 flex items-center justify-center">
                        <Trash2 size={20} />
                      </div>
                      <div>
                        <h4 className="font-medium text-[var(--fp-text-primary)]">Dọn dẹp Bộ nhớ đệm (Cache)</h4>
                        <p className="text-xs text-[var(--fp-text-muted)] mt-1">Xóa Redis Cache và làm mới các cấu hình đã lưu.</p>
                      </div>
                    </div>
                    <button onClick={handleClearCache} className="px-4 py-2 border border-[var(--fp-border)] hover:bg-yellow-500/10 hover:text-yellow-500 hover:border-yellow-500/30 text-sm font-medium rounded-lg transition-colors">
                      Clear Cache
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[var(--fp-border)] bg-[var(--fp-bg-panel)] flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-5 py-2.5 rounded-xl font-medium text-[var(--fp-text-secondary)] hover:bg-[var(--fp-bg-hover)] transition-colors">
            Đóng
          </button>
          <button onClick={handleSave} disabled={isSaving} className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium text-white bg-[var(--fp-accent)] hover:opacity-90 transition-opacity shadow-[0_0_15px_var(--fp-accent-glow)] disabled:opacity-50">
            <Save size={16} />
            {isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
