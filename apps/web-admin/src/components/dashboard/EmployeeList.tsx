import { memo } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { EmployeeRow, EmptyState } from './DashboardUI';

export const EmployeeList = memo(function EmployeeList({
  attentionMarkers,
  normalMarkers,
  filteredMarkers,
  employees,
  now,
  selectedEmployeeId,
  setSelectedEmployeeId,
  isInitialLoading,
  hasActiveFilters = false,
}: {
  attentionMarkers: any[];
  normalMarkers: any[];
  filteredMarkers: any[];
  employees: EmployeeDetail[];
  now: number;
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string) => void;
  isInitialLoading: boolean;
  hasActiveFilters?: boolean;
}) {
  if (isInitialLoading) {
    return (
      <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-[var(--fp-border)]/40 p-1">
        {[1, 2, 3, 4, 5, 6].map(i => (
          <div key={i} className="flex items-center gap-2.5 px-3 py-2.5 animate-pulse">
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700/60 shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-700/60" />
              <div className="h-2.5 w-20 rounded bg-slate-200 dark:bg-slate-700/40" />
            </div>
            <div className="h-4 w-14 rounded-full bg-slate-200 dark:bg-slate-700/50 shrink-0" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto min-h-0">
      {/* Attention section */}
      {attentionMarkers.length > 0 && (
        <div>
          <div className="section-header attention">
            <span className="flex items-center gap-1.5">
              <AlertTriangle size={11} aria-hidden="true" />
              Cần chú ý
            </span>
            <span className="section-badge bg-orange-500/15 text-orange-500 border-orange-500/25">
              {attentionMarkers.length}
            </span>
          </div>
          {attentionMarkers.map((m, idx) => (
            <EmployeeRow
              key={m.userId}
              m={m}
              emp={employees.find((e) => e.id === m.userId)}
              isAttention={true}
              now={now}
              isSelected={selectedEmployeeId === m.userId}
              onSelectEmployee={(e) => setSelectedEmployeeId(e.id)}
              index={idx}
            />
          ))}
        </div>
      )}

      {/* Active section */}
      <div>
        <div className="section-header">
          <span className="flex items-center gap-1.5">
            <Users size={11} aria-hidden="true" />
            Nhân viên
          </span>
          <span className="section-badge">{normalMarkers.length}</span>
        </div>
        {normalMarkers.map((m, idx) => (
          <EmployeeRow
            key={m.userId}
            m={m}
            emp={employees.find((e) => e.id === m.userId)}
            isAttention={false}
            now={now}
            isSelected={selectedEmployeeId === m.userId}
            onSelectEmployee={(e) => setSelectedEmployeeId(e.id)}
            index={attentionMarkers.length + idx}
          />
        ))}
        {filteredMarkers.length === 0 && (
          <EmptyState
            message={
              hasActiveFilters
                ? 'Không tìm thấy nhân viên phù hợp với bộ lọc'
                : employees.length === 0
                ? 'Chưa có nhân viên nào vào ca hôm nay'
                : 'Không có nhân viên trong danh sách'
            }
          />
        )}
      </div>
    </div>
  );
});
