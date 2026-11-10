import { memo, useMemo, useState } from 'react';
import { MapPin, Clock, ChevronDown, ChevronRight } from '@/icons';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, findGeofenceForPoint } from '../../lib/geoUtils';
import { EmployeeAvatar } from './DashboardUI';
import { Chip } from '../calm/Chip';
import { StateBlock } from '../calm/StateBlock';
import { isOpenShift } from '../calm/dashboard/dashboardLogic';
import '../calm/dashboard/calm-dashboard.css';

export interface LocationGroupItem {
  emp: EmployeeDetail;
  pointName: string;
  pointId: string;
  checkinTime: string | null;
  statusKey: 'WORKING' | 'ENDED' | 'OFFLINE';
  statusLabel: string;
}

export const LocationGroupList = memo(function LocationGroupList({
  employees,
  checkins,
  geofences,
  selectedEmployeeId,
  setSelectedEmployeeId,
  searchQuery,
  selectedPointFilter,
  selectedStatusFilter,
  isInitialLoading = false,
}: {
  employees: EmployeeDetail[];
  checkins: any[];
  geofences: Geofence[];
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string) => void;
  searchQuery: string;
  selectedPointFilter: string;
  selectedStatusFilter: string;
  isInitialLoading?: boolean;
}) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (groupKey: string) => {
    setCollapsedGroups(prev => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  // Map each employee to their latest checkin and matching geofence
  const groupedData = useMemo(() => {
    // Index latest checkin by userId
    const latestCheckinMap = new Map<string, any>();
    for (const chk of checkins) {
      const existing = latestCheckinMap.get(chk.userId);
      if (!existing || new Date(chk.deviceTime).getTime() > new Date(existing.deviceTime).getTime()) {
        latestCheckinMap.set(chk.userId, chk);
      }
    }

    const items: LocationGroupItem[] = employees.map(emp => {
      const chk = latestCheckinMap.get(emp.id);
      const lat = chk?.latitude ?? emp.checkinLocation?.latitude ?? emp.lastKnownLocation?.latitude;
      const lng = chk?.longitude ?? emp.checkinLocation?.longitude ?? emp.lastKnownLocation?.longitude;
      const checkinTime = chk?.deviceTime || emp.lastCheckinTime || emp.checkinLocation?.timestamp || null;

      let pointName = 'Khác';
      let pointId = 'OTHER';

      if (lat != null && lng != null && !(lat === 0 && lng === 0)) {
        const fence = findGeofenceForPoint(lat, lng, geofences);
        if (fence) {
          pointName = fence.name;
          pointId = fence.id;
        }
      }

      let statusKey: 'WORKING' | 'ENDED' | 'OFFLINE' = 'OFFLINE';
      let statusLabel = 'Offline';

      // REST gửi trạng thái ca là ACTIVE / ON_BREAK / OVERTIME: ca đang mở thì vẫn là "trong ca" dù điểm GPS đã cũ (DB-132)
      const shiftStatus = emp.shift?.status || '';
      if (isOpenShift(shiftStatus) || emp.status === 'WORKING') {
        statusKey = 'WORKING';
        statusLabel = shiftStatus === 'ON_BREAK' ? 'Tạm rời ca' : shiftStatus === 'OVERTIME' ? 'Tăng ca' : 'Đang làm';
      } else if (emp.shift?.status === 'ENDED') {
        statusKey = 'ENDED';
        statusLabel = 'Đã check-out';
      }

      return {
        emp,
        pointName,
        pointId,
        checkinTime,
        statusKey,
        statusLabel,
      };
    });

    // Filter items
    const q = searchQuery.toLowerCase().trim();
    const filtered = items.filter(item => {
      // Search
      if (q) {
        const name = (item.emp.fullName || item.emp.name || '').toLowerCase();
        const code = (item.emp.employeeCode || '').toLowerCase();
        const username = (item.emp.username || '').toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !username.includes(q)) {
          return false;
        }
      }

      // Point filter
      if (selectedPointFilter !== 'ALL') {
        if (selectedPointFilter === 'OTHER' && item.pointId !== 'OTHER') return false;
        if (selectedPointFilter !== 'OTHER' && item.pointId !== selectedPointFilter && item.pointName !== selectedPointFilter) {
          return false;
        }
      }

      // Status filter
      if (selectedStatusFilter !== 'ALL') {
        if (item.statusKey !== selectedStatusFilter) return false;
      }

      return true;
    });

    // Group by pointName
    const groupsMap = new Map<string, LocationGroupItem[]>();

    // Seed known active geofences first to keep order
    geofences.forEach(fence => {
      if (fence.isActive !== false) {
        groupsMap.set(fence.name, []);
      }
    });
    // Ensure 'Khác' exists
    groupsMap.set('Khác', []);

    filtered.forEach(item => {
      const list = groupsMap.get(item.pointName) || [];
      list.push(item);
      groupsMap.set(item.pointName, list);
    });

    // Convert map to sorted array (exclude empty groups if filtered)
    const result: { pointName: string; items: LocationGroupItem[] }[] = [];
    groupsMap.forEach((list, name) => {
      if (list.length > 0 || (selectedPointFilter === 'ALL' && !q && selectedStatusFilter === 'ALL')) {
        result.push({ pointName: name, items: list });
      }
    });

    return result;
  }, [employees, checkins, geofences, searchQuery, selectedPointFilter, selectedStatusFilter]);

  const totalFilteredCount = useMemo(() => {
    return groupedData.reduce((acc, g) => acc + g.items.length, 0);
  }, [groupedData]);

  if (isInitialLoading) {
    return (
      <div className="calm-db-groups" aria-busy="true">
        {[1, 2, 3].map(g => (
          <div key={g} className="calm-card calm-group">
            <div className="calm-skeleton-row">
              <span className="calm-alert-sk" style={{ width: '60%', height: 16 }} />
              <span className="calm-alert-sk" style={{ width: '40%' }} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (totalFilteredCount === 0) {
    return (
      <div className="calm-db-center">
        <StateBlock
          kind="empty"
          title="Không tìm thấy nhân viên"
          message={
            searchQuery || selectedPointFilter !== 'ALL' || selectedStatusFilter !== 'ALL'
              ? 'Không có nhân viên nào phù hợp bộ lọc đang chọn.'
              : employees.length === 0
              ? 'Chưa có nhân viên nào tại các điểm hôm nay.'
              : 'Chưa có dữ liệu vị trí.'
          }
        />
      </div>
    );
  }

  return (
    <div className="calm-db-groups">
      {groupedData.map(group => {
        const isCollapsed = !!collapsedGroups[group.pointName];
        const workingCount = group.items.filter(i => i.statusKey === 'WORKING').length;

        return (
          <div key={group.pointName} className="calm-card calm-group">
            {/* Group Header */}
            <button
              type="button"
              onClick={() => toggleGroup(group.pointName)}
              aria-expanded={!isCollapsed}
              className="calm-group-head"
            >
              <MapPin size={14} aria-hidden="true" style={{ color: 'var(--calm-navy)', flex: 'none' }} />
              <span className="calm-group-name">{group.pointName}</span>
              <span className="calm-small">{group.items.length} thành viên</span>
              {workingCount > 0 && (
                <Chip tone="ok" title="Đang làm">
                  <span className="calm-tile-dot" style={{ background: 'var(--calm-success-text)', display: 'inline-block', marginRight: 4, verticalAlign: '0px' }} aria-hidden="true" />
                  {workingCount}
                </Chip>
              )}
              {isCollapsed
                ? <ChevronRight size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />
                : <ChevronDown size={14} aria-hidden="true" style={{ color: 'var(--calm-ink-subtle)' }} />}
            </button>

            {/* Employee List inside Group */}
            {!isCollapsed && (
              <div className="calm-group-body">
                {group.items.length === 0 ? (
                  <div className="calm-small" style={{ padding: '8px 10px' }}>
                    Chưa có nhân viên tại điểm này
                  </div>
                ) : (
                  group.items.map(item => {
                    const isSelected = selectedEmployeeId === item.emp.id;
                    const realName = item.emp.fullName || item.emp.name || item.emp.username;

                    return (
                      <button
                        key={item.emp.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedEmployeeId(item.emp.id)}
                        className="calm-row"
                      >
                        <EmployeeAvatar
                          name={realName}
                          userId={item.emp.id}
                          status={item.emp.trackingStatus}
                          isSelected={isSelected}
                          avatarUrl={item.emp.avatarUrl}
                        />

                        <span className="calm-row-main">
                          <span className="calm-row-name">{realName}</span>
                          <span className="calm-row-sub calm-small">
                            {item.emp.employeeCode && (
                              <span className="calm-amt">{item.emp.employeeCode.toUpperCase()} · </span>
                            )}
                            <Clock size={10} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                            {item.checkinTime
                              ? new Date(item.checkinTime).toLocaleTimeString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : 'Chưa check-in'}
                          </span>
                        </span>

                        <Chip tone={item.emp.shift?.status === 'ON_BREAK' ? 'warn' : item.statusKey === 'WORKING' ? 'ok' : item.statusKey === 'ENDED' ? 'info' : 'mute'}>
                          {item.statusLabel}
                        </Chip>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
});
