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
}: {
  attentionMarkers: any[];
  normalMarkers: any[];
  filteredMarkers: any[];
  employees: EmployeeDetail[];
  now: number;
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string) => void;
  isInitialLoading: boolean;
}) {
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
          <EmptyState message={isInitialLoading ? 'Đang tải dữ liệu...' : 'Không tìm thấy nhân viên'} />
        )}
      </div>
    </div>
  );
});
