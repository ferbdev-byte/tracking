import type { EmployeeDetail, LocationData } from '../hooks/useRealtimeTracking';
import { getUnifiedEmployeeStatus } from './trackingStatusUtils';

// Socket presence describes transport, not whether background HTTP GPS is alive.
export function normalizeTrackingSignals(employees: EmployeeDetail[], markers: Record<string, LocationData>, now: number) {
  const nextEmployees = employees.map(employee => {
    const source = markers[employee.id]?.socketDisconnectedAt != null ? { ...employee, status: 'BACKGROUND' } : employee;
    const signal = getUnifiedEmployeeStatus(source, now);
    return { ...source, trackingStatus: signal.trackingStatus, trackingStatusLabel: signal.statusLabel, isLocationStale: signal.isAttention };
  });
  const byId = new Map(nextEmployees.map(employee => [employee.id, employee]));
  const nextMarkers: Record<string, LocationData> = {};
  for (const [id, marker] of Object.entries(markers)) {
    const employee = byId.get(id);
    const savedTime = employee?.lastKnownLocation?.timestamp || employee?.lastSeen;
    const markerMs = Date.parse(marker.deviceTime);
    const savedMs = savedTime ? Date.parse(savedTime) : NaN;
    const time = Number.isFinite(markerMs) && (!Number.isFinite(savedMs) || markerMs > savedMs) ? marker.deviceTime : savedTime;
    const source = { ...employee, allowTrackingWithoutShift: employee?.allowTrackingWithoutShift ?? marker.allowTrackingWithoutShift,
      status: marker.socketDisconnectedAt != null ? 'BACKGROUND' : employee?.status,
      lastKnownLocation: time ? { timestamp: time } : null };
    const signal = getUnifiedEmployeeStatus(source, now);
    nextMarkers[id] = { ...marker, trackingStatus: signal.trackingStatus, trackingStatusLabel: signal.statusLabel, isLocationStale: signal.isAttention };
  }
  return { employees: nextEmployees, markers: nextMarkers };
}
