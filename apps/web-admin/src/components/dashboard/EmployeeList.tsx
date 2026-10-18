import { memo } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { EmployeeDetail, LocationData } from '../../hooks/useRealtimeTracking';
import { EmployeeRow, EmptyState } from './DashboardUI';
import { LucianEmployeeListSkeleton } from '../ui/LucianBloomSkeleton';
import { LucianPullToRefresh } from '../ui/LucianPullToRefresh';
import LucianEmptySearchState, { FilterSuggestion } from '../ui/LucianEmptySearchState';

export interface EmployeeListProps {
  attentionMarkers: LocationData[];
  normalMarkers: LocationData[];
  filteredMarkers: LocationData[];
  employees: EmployeeDetail[];
  now: number;
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string) => void;
  isInitialLoading: boolean;
  hasActiveFilters?: boolean;
  filterSuggestions?: FilterSuggestion[];
  onResetFilters?: () => void;
  onRefresh?: () => Promise<void> | void;
}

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
  filterSuggestions = [],
  onResetFilters,
  onRefresh,
}: EmployeeListProps) {
  // 079 Bloom Skeleton with exact matching layout (CLS = 0)
  if (isInitialLoading) {
    return <LucianEmployeeListSkeleton count={6} />;
  }

  // Empty state handling: Centered, overflow hidden, no redundant headers or scrollbars
  if (filteredMarkers.length === 0) {
    const emptyNode = (
      <div className="flex-1 h-full min-h-0 overflow-hidden flex flex-col items-center justify-center">
        {hasActiveFilters && filterSuggestions.length > 0 ? (
          <LucianEmptySearchState
            title="Không tìm thấy nhân viên"
            description="Không có nhân viên nào thỏa mãn tất cả tiêu chí bộ lọc đang chọn."
            suggestions={filterSuggestions}
            onResetAll={onResetFilters}
          />
        ) : (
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
    );

    if (onRefresh) {
      return (
        <LucianPullToRefresh onRefresh={onRefresh} className="h-full flex flex-col">
          {emptyNode}
        </LucianPullToRefresh>
      );
    }
    return emptyNode;
  }

  const listContent = (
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
      </div>
    </div>
  );

  // 085 Pull To Refresh for touch lists
  if (onRefresh) {
    return (
      <LucianPullToRefresh onRefresh={onRefresh} className="h-full">
        {listContent}
      </LucianPullToRefresh>
    );
  }

  return listContent;
});
