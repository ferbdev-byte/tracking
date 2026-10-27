import type { EmployeeDetail, LocationData } from '../hooks/useRealtimeTracking';
import { getUnifiedEmployeeStatus } from './trackingStatusUtils';
import { gpsDisplayStart, isGpsDisplayWindow, isPrivateSignal } from './shiftPrivacy';

// Socket presence describes transport, not whether background HTTP GPS is alive.
export function normalizeTrackingSignals(employees: EmployeeDetail[], markers: Record<string, LocationData>, now: number) {
  const nextEmployees = employees.map(employee => {
    const periodStart = gpsDisplayStart(now);
    const latest = Math.max(Date.parse(employee.lastKnownLocation?.timestamp || '') || 0, Date.parse(markers[employee.id]?.deviceTime || '') || 0);
    const waitingForPoint = latest < periodStart || latest > now;
    const shiftStart = Date.parse(employee.shift?.startTime || '');
    const currentDay = Math.floor((now + 25200000) / 86400000);
    const activeShift = ['WORKING', 'ACTIVE', 'OVERTIME'].includes(employee.shift?.status || '') && !employee.shift?.endTime && Math.floor((shiftStart + 25200000) / 86400000) === currentDay;
    if (!isGpsDisplayWindow(now) || isPrivateSignal(employee.trackingStatus) || !activeShift || waitingForPoint) {
      return { ...employee, checkinLocation: null, checkoutLocation: null, lastKnownLocation: null, lastLocation: null, lastSeen: null,
        trackingStatus: employee.shift?.status === 'ON_BREAK' ? 'ON_BREAK' : !isGpsDisplayWindow(now) || !activeShift ? 'PRIVACY_PAUSED' : isPrivateSignal(employee.trackingStatus) ? employee.trackingStatus : 'GPS_PENDING',
        trackingStatusLabel: !isGpsDisplayWindow(now) || !activeShift ? 'Tạm dừng để bảo vệ riêng tư' : employee.trackingStatus === 'AFTERNOON_PENDING' ? 'Chưa xác nhận làm việc' : 'Chờ điểm GPS mới', isLocationStale: false };
    }
    const source = markers[employee.id]?.socketDisconnectedAt != null ? { ...employee, status: 'BACKGROUND' } : employee;
    const signal = getUnifiedEmployeeStatus(source, now);
    return { ...source, trackingStatus: signal.trackingStatus, trackingStatusLabel: signal.statusLabel, isLocationStale: signal.isAttention };
  });
  const byId = new Map(nextEmployees.map(employee => [employee.id, employee]));
  const nextMarkers: Record<string, LocationData> = {};
  for (const [id, marker] of Object.entries(markers)) {
    const employee = byId.get(id);
    if (!employee || !isGpsDisplayWindow(now) || isPrivateSignal(employee.trackingStatus) || employee.shift?.status === 'ON_BREAK' || Date.parse(marker.deviceTime) < Math.max(gpsDisplayStart(now), Date.parse(employee.shift?.startTime || '')) || !Number.isFinite(Date.parse(marker.deviceTime)) || Date.parse(marker.deviceTime) > now) continue;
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
