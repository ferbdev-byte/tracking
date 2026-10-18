import React, { memo, useMemo, useState } from 'react';
import { MapPin, Clock, Users, ChevronDown, ChevronRight, CheckCircle2, LogOut, Radio } from 'lucide-react';
import { EmployeeDetail } from '../../hooks/useRealtimeTracking';
import { Geofence, findGeofenceForPoint } from '../../lib/geoUtils';
import { EmployeeAvatar } from './DashboardUI';
import EmptyState3D from '../ui/EmptyState3D';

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

      if (emp.shift?.status === 'WORKING' || emp.status === 'WORKING') {
        statusKey = 'WORKING';
        statusLabel = 'Đang làm';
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
      <div className="flex-1 overflow-y-auto min-h-0 space-y-3 p-2">
        {[1, 2, 3].map(g => (
          <div key={g} className="rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-card)]/50 overflow-hidden shadow-sm animate-pulse">
            <div className="px-3.5 py-2.5 bg-[var(--fp-bg-elevated)]/80 flex items-center justify-between">
              <div className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-700/60" />
              <div className="h-4 w-12 rounded-full bg-slate-200 dark:bg-slate-700/50" />
            </div>
            <div className="p-2 space-y-2">
              <div className="flex items-center gap-2.5 p-2">
                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700/60 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-700/60" />
                  <div className="h-2.5 w-16 rounded bg-slate-200 dark:bg-slate-700/40" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (totalFilteredCount === 0) {
    return (
      <div className="flex-1 h-full min-h-0 overflow-hidden flex flex-col items-center justify-center">
        <EmptyState3D
          icon={<MapPin size={22} />}
          title="Không tìm thấy nhân viên"
          description={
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
    <div className="flex-1 overflow-y-auto min-h-0 space-y-3 p-2">
      {groupedData.map(group => {
        const isCollapsed = !!collapsedGroups[group.pointName];
        const workingCount = group.items.filter(i => i.statusKey === 'WORKING').length;
        const endedCount = group.items.filter(i => i.statusKey === 'ENDED').length;

        return (
          <div
            key={group.pointName}
            className="rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-card)]/50 overflow-hidden shadow-sm"
          >
            {/* Group Header */}
            <button
              type="button"
              onClick={() => toggleGroup(group.pointName)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 bg-[var(--fp-bg-elevated)]/80 hover:bg-[var(--fp-bg-elevated)] transition-colors text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <MapPin size={14} className="text-emerald-400 shrink-0" />
                <span className="text-xs font-bold text-[var(--fp-text-primary)] truncate">
                  {group.pointName}
                </span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                  {group.items.length}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {workingCount > 0 && (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    {workingCount}
                  </span>
                )}
                {isCollapsed ? <ChevronRight size={14} className="text-[var(--fp-text-muted)]" /> : <ChevronDown size={14} className="text-[var(--fp-text-muted)]" />}
              </div>
            </button>

            {/* Employee List inside Group */}
            {!isCollapsed && (
              <div className="divide-y divide-[var(--fp-border)]/40">
                {group.items.length === 0 ? (
                  <div className="py-2.5 px-4 text-[11px] text-[var(--fp-text-muted)] italic">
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
                        onClick={() => setSelectedEmployeeId(item.emp.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-white/[0.04] transition-colors ${
                          isSelected ? 'bg-blue-500/10 border-l-2 border-blue-500' : ''
                        }`}
                      >
                        <EmployeeAvatar
                          name={realName}
                          userId={item.emp.id}
                          status={item.emp.trackingStatus}
                          isSelected={isSelected}
                          avatarUrl={item.emp.avatarUrl}
                        />

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold text-[var(--fp-text-primary)] truncate">
                              {realName}
                            </span>
                            {item.emp.employeeCode && (
                              <span className="text-[10px] text-[var(--fp-text-muted)] font-mono shrink-0">
                                {item.emp.employeeCode.toUpperCase()}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span className="text-[11px] text-[var(--fp-text-muted)] flex items-center gap-1">
                              <Clock size={10} className="shrink-0" />
                              {item.checkinTime
                                ? new Date(item.checkinTime).toLocaleTimeString('vi-VN', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : 'Chưa check-in'}
                            </span>

                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded border leading-none ${
                                item.statusKey === 'WORKING'
                                  ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                                  : item.statusKey === 'ENDED'
                                  ? 'text-sky-400 bg-sky-500/10 border-sky-500/20'
                                  : 'text-slate-400 bg-slate-500/10 border-slate-500/20'
                              }`}
                            >
                              {item.statusLabel}
                            </span>
                          </div>
                        </div>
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
