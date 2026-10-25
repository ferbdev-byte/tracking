import { getTrackingPolicy } from './trackingPolicy';

export function privateLiveEvent(event: string, data: any, now = Date.now()) {
  if (getTrackingPolicy(now) === 'ALLOWED') return data;
  if (event === 'user_location_update') return null;
  if (!['new_checkin', 'new_activity', 'geofence_violation'].includes(event)) return data;
  return { ...data, latitude: null, longitude: null };
}

export function privateLiveDashboard(data: any, now = Date.now()) {
  if (getTrackingPolicy(now) === 'ALLOWED') return data;
  return { ...data, liveCount: 0, recentCount: 0, staleCount: 0, recentCheckins: [],
    recentActivities: (data.recentActivities || []).map((item: any) => privateLiveEvent('new_activity', item, now)) };
}

export function privateLiveEmployees(employees: any[], now = Date.now()) {
  if (getTrackingPolicy(now) === 'ALLOWED') return employees;
  return employees.map(employee => ({ ...employee, checkinLocation: null, checkoutLocation: null,
    lastKnownLocation: null, lastLocation: null, lastSeen: null, trackingStatus: 'PRIVACY_PAUSED',
    trackingStatusLabel: 'Tạm dừng để bảo vệ riêng tư', isLocationStale: false }));
}
