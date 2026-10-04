import { Bell, Search, User, Activity, AlertTriangle, CheckCircle2, Clock, X } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';

export default function Header() {
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleActivityFeed = () => {
    window.dispatchEvent(new CustomEvent('toggle-activity-feed'));
  };
  return (
    <header className="sticky top-0 z-[4000] border-b border-[var(--fp-border)] bg-[var(--fp-bg-base)]/80 px-4 backdrop-blur-md sm:px-6 h-16 shrink-0 flex items-center justify-between">
      {/* Left / Breadcrumb area */}
      <div className="flex items-center gap-2">
        <div className="px-2 py-1 rounded-md bg-[var(--fp-border)]/50 text-[var(--fp-text-muted)] text-[13px] font-mono font-medium flex items-center">
          DASHBOARD <span className="mx-2">/</span> LIVE
        </div>
      </div>

      {/* Right / Actions */}
      <div className="flex items-center gap-4">
        {/* Search */}
        <div className="hidden md:flex relative group">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fp-text-muted)] group-focus-within:text-[var(--fp-accent)] transition-colors" />
          <input
            type="text"
            placeholder="Tìm kiếm..."
            className="h-9 w-64 bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] rounded-full pl-9 pr-4 text-sm text-[var(--fp-text-primary)] placeholder-[var(--fp-text-muted)] focus:outline-none focus:border-[var(--fp-accent)] focus:ring-1 focus:ring-[var(--fp-accent)] transition-all"
          />
        </div>

        {/* Activity Feed Toggle */}
        <button 
          onClick={toggleActivityFeed}
          className="relative w-9 h-9 rounded-full flex items-center justify-center hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-secondary)] hover:text-[var(--fp-accent)] transition-colors"
          title="Bật/tắt lịch sử hoạt động"
        >
          <Activity size={18} />
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button 
            onClick={() => setIsNotifOpen(!isNotifOpen)}
            className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              isNotifOpen ? 'bg-[var(--fp-accent)] text-white' : 'hover:bg-[var(--fp-bg-hover)] text-[var(--fp-text-secondary)] hover:text-[var(--fp-text-primary)]'
            }`}
          >
            <Bell size={18} />
            <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[var(--fp-accent)] ring-2 ring-[var(--fp-bg-base)]"></span>
          </button>

          {/* Dropdown Panel */}
          {isNotifOpen && (
            <div className="absolute top-full right-0 mt-3 w-[340px] bg-[var(--fp-bg-panel)]/95 border border-[var(--fp-border)] rounded-2xl shadow-[var(--fp-shadow-lg)] backdrop-blur-md overflow-hidden animate-fp-fade-up z-[5000]">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--fp-border)]">
                <h3 className="font-bold text-[var(--fp-text-primary)] text-[14px]">Thông báo</h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--fp-accent)]/20 text-[var(--fp-accent)]">
                  2 mới
                </span>
              </div>
              <div className="max-h-[300px] overflow-y-auto">
                
                {/* Alert Item 1 */}
                <div className="flex items-start gap-3 p-3 border-b border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer">
                  <div className="mt-0.5 p-1.5 rounded-full bg-[var(--fp-attention)]/10 text-[var(--fp-attention)] shrink-0">
                    <AlertTriangle size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-[var(--fp-text-primary)]">Mất tín hiệu kéo dài</p>
                    <p className="text-[12px] text-[var(--fp-text-secondary)] mt-0.5">Lê Văn B (Kỹ thuật) đã mất tín hiệu GPS quá 15 phút.</p>
                    <p className="text-[11px] text-[var(--fp-text-muted)] mt-1 flex items-center gap-1 font-mono">
                      <Clock size={10} /> 5 phút trước
                    </p>
                  </div>
                </div>

                {/* Alert Item 2 */}
                <div className="flex items-start gap-3 p-3 border-b border-[var(--fp-border)] hover:bg-[var(--fp-bg-hover)] transition-colors cursor-pointer">
                  <div className="mt-0.5 p-1.5 rounded-full bg-[var(--fp-live)]/10 text-[var(--fp-live)] shrink-0">
                    <CheckCircle2 size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-[var(--fp-text-primary)]">Đồng bộ hoàn tất</p>
                    <p className="text-[12px] text-[var(--fp-text-secondary)] mt-0.5">Tất cả dữ liệu ngoại tuyến đã được đồng bộ lên máy chủ.</p>
                    <p className="text-[11px] text-[var(--fp-text-muted)] mt-1 flex items-center gap-1 font-mono">
                      <Clock size={10} /> 12 phút trước
                    </p>
                  </div>
                </div>

              </div>
              <div className="p-2 bg-[var(--fp-bg-base)]/50 border-t border-[var(--fp-border)] text-center">
                <button className="text-[12px] font-semibold text-[var(--fp-accent)] hover:text-[var(--fp-accent-hover)] transition-colors">
                  Đánh dấu đã đọc tất cả
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <button className="flex items-center gap-2 hover:bg-[var(--fp-bg-hover)] p-1 pr-3 rounded-full transition-colors border border-transparent hover:border-[var(--fp-border)]">
          <div className="w-8 h-8 rounded-full bg-[var(--fp-bg-panel)] border border-[var(--fp-border)] flex items-center justify-center text-[var(--fp-accent)] overflow-hidden">
            <User size={16} />
          </div>
          <span className="text-sm font-medium text-[var(--fp-text-secondary)] hidden md:block">Admin</span>
        </button>
      </div>
    </header>
  );
}
