import { memo } from 'react';
import { AlertTriangle, Users } from '@/icons';
import { EmployeeDetail, LocationData } from '../../hooks/useRealtimeTracking';
import { EmployeeRow, EmptyState } from './DashboardUI';
import { LucianEmployeeListSkeleton } from '../ui/LucianBloomSkeleton';
import { LucianPullToRefresh } from '../ui/LucianPullToRefresh';
import { Chip } from '../calm/Chip';
import { StateBlock } from '../calm/StateBlock';
import { gpsBoundaryText, isGpsDisplayWindow } from '../../lib/shiftPrivacy';
import '../calm/dashboard/calm-dashboard.css';

export interface FilterSuggestion {
  filterKey: string;
  label: string;
  gainCount?: number;
  onRemove: () => void;
}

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

/** DB-098/099/100 · trạng thái rỗng có lọc: chip gợi ý bỏ từng bộ lọc + "Xóa toàn bộ bộ lọc" khi ≥ 2 gợi ý. */
export function FilteredEmptyState({
  suggestions,
  onResetAll,
}: {
  suggestions: FilterSuggestion[];
  onResetAll?: () => void;
}) {
  const active = suggestions.filter((s) => Boolean(s.label));
  return (
    <div role="status" aria-live="polite">
      <StateBlock
        kind="empty"
        title="Không tìm thấy nhân viên"
        message={
          <>
            <div>Không có nhân viên nào thỏa mãn tất cả tiêu chí bộ lọc đang chọn.</div>
            {active.length > 0 && (
              <div className="calm-db-suggests" role="group" aria-label="Gợi ý nới lỏng bộ lọc" style={{ marginTop: 8 }}>
                {active.map((sug) => (
                  <button
                    key={sug.filterKey}
                    type="button"
                    className="calm-btn calm-btn--sm"
                    onClick={sug.onRemove}
                    title="Bỏ bộ lọc này"
                    aria-label={`Bỏ lọc ${sug.label}${sug.gainCount !== undefined ? `, hiển thị thêm ${sug.gainCount} kết quả` : ''}`}
                  >
                    {sug.label}
                    {sug.gainCount !== undefined && sug.gainCount > 0 ? ` (+${sug.gainCount} kết quả)` : ''}
                  </button>
                ))}
              </div>
            )}
            {onResetAll && active.length > 1 && (
              <div style={{ marginTop: 8 }}>
                <button type="button" className="calm-btn calm-btn--sm calm-btn--primary" onClick={onResetAll}>
                  Xóa toàn bộ bộ lọc
                </button>
              </div>
            )}
          </>
        }
      />
    </div>
  );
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

  // Empty state handling
  if (filteredMarkers.length === 0) {
    // Outside GPS hours the page hides the whole list (page.tsx filteredMarkers), whatever the filters, while the
    // count boxes still count everyone: say the list is paused instead of "no one" or "no match (+N kết quả)".
    const paused = !isGpsDisplayWindow(now);
    const emptyNode = (
      <div className="calm-db-center">
        {!paused && hasActiveFilters && filterSuggestions.length > 0 ? (
          <FilteredEmptyState suggestions={filterSuggestions} onResetAll={onResetFilters} />
        ) : (
          <EmptyState
            message={
              paused
                ? `Ngoài khung giờ GPS, danh sách tạm ẩn để bảo vệ quyền riêng tư. Mở lại lúc ${gpsBoundaryText(now)}.`
                : hasActiveFilters
                ? 'Không tìm thấy nhân viên phù hợp với bộ lọc'
                : employees.length === 0
                ? 'Chưa có nhân viên nào vào ca hôm nay'
                : 'Chưa ai trong ca có vị trí trên bản đồ. Bấm các ô số để xem từng người.'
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
    <div className="calm-db-list">
      {/* Attention section */}
      {attentionMarkers.length > 0 && (
        <div>
          <div className="calm-db-sechead calm-sec is-attention">
            <AlertTriangle size={12} aria-hidden="true" />
            Cần chú ý
            <Chip tone="warn">{attentionMarkers.length}</Chip>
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
        <div className="calm-db-sechead calm-sec">
          <Users size={12} aria-hidden="true" />
          Nhân viên
          <Chip tone="mute">{normalMarkers.length}</Chip>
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
