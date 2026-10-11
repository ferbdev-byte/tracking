'use client';

import { useState, useEffect } from 'react';
import { authFetch, getUserInfo } from '../../lib/auth';
import { BarChart2, Search, Filter, Calendar } from 'lucide-react';
import { useToast } from '../../components/providers/ToastProvider';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

interface DailyReport {
  id: string;
  userId: string;
  organizationId: string;
  date: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    fullName: string;
    employeeCode: string;
  };
}

export default function ReportsPage() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDate, setFilterDate] = useState(''); // YYYY-MM-DD
  const [userInfo, setUserInfo] = useState<{username: string, role: string} | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    const info = getUserInfo();
    setUserInfo(info);
    if (!info) {
      window.location.href = '/login';
    } else {
      // Set default filter to today
      const today = new Date().toISOString().split('T')[0];
      setFilterDate(today);
      fetchReports();
    }
  }, []);

  useEffect(() => {
    if (!userInfo) return;
    
    const handleFocus = () => fetchReports(true);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') fetchReports(true);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') fetchReports(true);
    }, 20000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(interval);
    };
  }, [userInfo]);

  const fetchReports = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await authFetch(`${API_URL}/api/v1/reports`);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`[${res.status}] ${text || res.statusText}`);
      }
      const json = await res.json();
      setReports(json.data || []);
      setError('');
    } catch (err: any) {
      setError(err.message || 'Lỗi kết nối API');
    } finally {
      setLoading(false);
    }
  };

  // Filter
  const filteredReports = reports.filter(r => {
    if (filterDate && !r.date.startsWith(filterDate)) return false;
    
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = r.user?.fullName?.toLowerCase().includes(q);
      const matchCode = r.user?.employeeCode?.toLowerCase().includes(q);
      if (!matchName && !matchCode) return false;
    }
    
    return true;
  });

  return (
    <main className="flex-1 p-6 overflow-y-auto" style={{ background: 'var(--fp-bg)' }}>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-3">
              <BarChart2 className="text-[var(--fp-accent)]" size={28} />
              Báo cáo ngày
            </h1>
            <p className="text-[var(--fp-text-secondary)] mt-1">
              Theo dõi báo cáo công việc hàng ngày của nhân sự
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500">
            {error}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4 p-4 rounded-xl" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)' }}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
            <input
              type="text"
              placeholder="Tìm tên, mã nhân viên..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] transition-colors"
            />
          </div>
          
          <div className="flex gap-4">
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)]" size={18} />
              <input
                type="date"
                value={filterDate}
                onChange={e => setFilterDate(e.target.value)}
                className="pl-10 pr-4 py-2 bg-[var(--fp-bg)] border border-[var(--fp-border)] rounded-lg text-white focus:outline-none focus:border-[var(--fp-accent)] cursor-pointer"
                style={{ colorScheme: 'dark' }}
              />
            </div>
            <button
                onClick={() => setFilterDate('')}
                className="px-4 py-2 bg-[var(--fp-bg)] text-[var(--fp-text-secondary)] rounded-lg border border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors"
            >
              Xóa ngày
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] animate-pulse flex flex-col h-48 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700/60 shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-4 w-28 bg-slate-200 dark:bg-slate-700/60 rounded" />
                    <div className="h-3 w-16 bg-slate-200 dark:bg-slate-700/40 rounded" />
                  </div>
                  <div className="h-5 w-20 bg-slate-200 dark:bg-slate-700/40 rounded" />
                </div>
                <div className="flex-1 bg-[var(--fp-bg)] rounded-lg p-3 border border-[var(--fp-border)]/50 space-y-2">
                  <div className="h-3.5 w-full bg-slate-200 dark:bg-slate-700/50 rounded" />
                  <div className="h-3.5 w-4/5 bg-slate-200 dark:bg-slate-700/40 rounded" />
                </div>
                <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700/30 rounded ml-auto" />
              </div>
            ))}
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center" style={{ background: 'var(--fp-surface)', border: '1px solid var(--fp-border)', borderRadius: '12px' }}>
            <BarChart2 size={48} className="text-[var(--fp-text-muted)] mb-4 opacity-50" />
            {searchQuery || filterDate ? (
              <>
                <h3 className="text-lg font-medium text-white mb-2">Không tìm thấy báo cáo phù hợp</h3>
                <p className="text-[var(--fp-text-secondary)] mb-4 max-w-md">
                  Không có báo cáo nào khớp với ngày {filterDate ? `"${filterDate}"` : ''} hoặc từ khóa tìm kiếm đã chọn.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFilterDate('');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[var(--fp-bg)] text-[var(--fp-accent)] border border-[var(--fp-border)] rounded-lg hover:border-[var(--fp-accent)] transition-colors"
                >
                  Xem tất cả báo cáo
                </button>
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium text-white mb-2">Chưa có báo cáo nào</h3>
                <p className="text-[var(--fp-text-secondary)] max-w-md">
                  Hiện chưa có nhân sự nào gửi báo cáo công việc trên hệ thống.
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredReports.map((report) => (
              <div key={report.id} className="p-5 rounded-xl bg-[var(--fp-surface)] border border-[var(--fp-border)] hover:border-[var(--fp-accent)] transition-colors flex flex-col h-full">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-[var(--fp-bg)] border border-[var(--fp-border)] flex items-center justify-center shrink-0">
                    <span className="text-[var(--fp-accent)] font-bold text-sm">
                      {report.user?.fullName?.charAt(0) || '?'}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-white font-medium">{report.user?.fullName || 'Không xác định'}</h3>
                    <p className="text-[var(--fp-text-muted)] text-xs">{report.user?.employeeCode || 'Không có mã NV'}</p>
                  </div>
                  <div className="ml-auto text-xs text-[var(--fp-text-secondary)] bg-[var(--fp-bg)] px-2 py-1 rounded border border-[var(--fp-border)]">
                    {report.date.split('T')[0]}
                  </div>
                </div>
                
                <div className="flex-1 bg-[var(--fp-bg)] rounded-lg p-3 border border-[var(--fp-border)]">
                  <p className="text-sm text-white whitespace-pre-wrap">{report.content}</p>
                </div>
                
                <div className="mt-3 text-[11px] text-[var(--fp-text-muted)] text-right">
                  Cập nhật: {new Date(report.updatedAt).toLocaleString('vi-VN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
