import { memo } from 'react';
import { Activity, X, Camera } from 'lucide-react';
import { StatusDot } from './DashboardUI';

export const ActivityFeed = memo(function ActivityFeed({
  isOpen,
  onClose,
  activities,
  onSelectCheckin,
}: {
  isOpen: boolean;
  onClose: () => void;
  activities: any[];
  onSelectCheckin: (id: string) => void;
}) {
  if (!isOpen) return null;

  return (
    <div
      className="w-full h-full flex-col overflow-hidden bg-[var(--fp-bg-panel)]/95 animate-fp-fade-up flex"
      style={{ animationDelay: '0.1s' }}
      aria-label="Hoạt động gần đây"
    >
      {/* Feed header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
        <Activity size={15} className="text-[var(--fp-accent)] ekg-monitor" aria-hidden="true" />
        <span className="text-[13px] font-extrabold text-[#e8eef8] uppercase tracking-wider">
          Hoạt động
        </span>
        {activities.length > 0 && (
          <span className="ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 border border-green-500/25">
            {activities.length}
          </span>
        )}
        <button
          onClick={onClose}
          aria-label="Đóng hoạt động"
          className="ml-2 p-1 rounded-md text-[var(--fp-text-muted)] hover:bg-[var(--fp-bg-hover)] hover:text-[var(--fp-text-primary)] transition-colors"
        >
          <X size={14} />
        </button>
      </div>

      {/* Feed items */}
      <div className="flex-1 overflow-y-auto">
        {activities.length > 0 ? (
          activities.slice(0, 15).map((act) => (
            <div key={act.id} className="activity-item">
              <StatusDot
                status={
                  act.type === 'START_SHIFT' ? 'LIVE'
                  : act.type === 'END_SHIFT' ? 'OFFLINE'
                  : 'RECENT'
                }
              />
              <div className="flex-1 min-w-0">
                {/* Employee name */}
                <p className="text-sm font-bold text-[#e8eef8] truncate leading-snug">
                  {act.userName}
                </p>
                {/* Event */}
                <p className="text-[13px] text-slate-400 leading-snug mt-0.5">
                  {act.type === 'CHECK_IN' && (
                    <>
                      <span className="text-blue-400">Check-in</span>
                      {act.hasPhoto && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCheckin(act.id);
                          }}
                          aria-label="Xem ảnh check-in"
                          className="ml-1.5 inline-flex items-center gap-1 text-blue-400 bg-transparent border-none cursor-pointer text-xs p-0 select-none hover:text-blue-300 transition-colors"
                        >
                          <Camera size={12} aria-hidden="true" />
                          Ảnh
                        </button>
                      )}
                      {act.faceMatchStatus === 'FAILED' && (
                        <span className="ml-1.5 inline-flex items-center gap-1 text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded text-[10px] font-bold border border-red-400/20">
                          FACE MISMATCH ({act.faceMatchScore?.toFixed(0)}%)
                        </span>
                      )}
                      {act.faceMatchStatus === 'MATCHED' && (
                        <span className="ml-1.5 inline-flex items-center gap-1 text-green-400 bg-green-400/10 px-1.5 py-0.5 rounded text-[10px] font-bold border border-green-400/20">
                          VERIFIED
                        </span>
                      )}
                    </>
                  )}
                  {act.type === 'START_SHIFT' && <span className="text-green-500">Bắt đầu ca</span>}
                  {act.type === 'END_SHIFT' && <span className="text-slate-400">Kết thúc ca</span>}
                </p>
              </div>
              {/* Timestamp */}
              <p className="text-xs text-slate-400 shrink-0 tabular-nums leading-snug">
                {new Date(act.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))
        ) : (
          <div className="p-6 text-center text-[13px] text-slate-400">
            Chưa có hoạt động.
          </div>
        )}
      </div>
    </div>
  );
});
