import { prisma } from '../db';
import { DEV_GPS_ACTIONS, DEV_GPS_RESOURCE } from './DeveloperGpsPrivacy';

export async function gpsVisibility(organizationId: string) {
  const rows = await prisma.auditLog.findMany({ where: { organizationId, resourceType: DEV_GPS_RESOURCE, action: { in: DEV_GPS_ACTIONS } },
    distinct: ['actorUserId'], orderBy: [{ actorUserId: 'asc' }, { timestamp: 'desc' }, { id: 'desc' }],
    select: { actorUserId: true, action: true, timestamp: true } });
  return new Map(rows.map(row => [row.actorUserId, row]));
}
type GpsStates = Awaited<ReturnType<typeof gpsVisibility>>;
// `known`: the states the caller already read alongside its own queries (B255: one round trip less); read here otherwise.
export async function privateDeveloperEmployees(data: any[], organizationId: string, known?: GpsStates) {
  const states = known ?? await gpsVisibility(organizationId);
  return data.map(employee => {
    const state = states.get(employee.id);
    if (!state) return employee;
    const latest = employee.lastKnownLocation?.timestamp || employee.lastSeen;
    if (state.action !== 'DEV_GPS_PAUSE' && latest && new Date(latest).getTime() > state.timestamp.getTime()) return { ...employee, checkinLocation: null, checkoutLocation: null };
    return { ...employee, checkinLocation: null, checkoutLocation: null, lastKnownLocation: null, lastLocation: null, lastSeen: null,
      trackingStatus: 'PRIVACY_PAUSED', trackingStatusLabel: 'Tạm dừng để bảo vệ riêng tư', isLocationStale: false };
  });
}
export async function privateDeveloperDashboard(data: any, organizationId: string, known?: GpsStates) {
  const states = known ?? await gpsVisibility(organizationId);
  const hidden = (item: any) => {
    const state = states.get(item.userId || item.user?.id);
    return state && (state.action === 'DEV_GPS_PAUSE' || new Date(item.deviceTime || item.timestamp || 0).getTime() <= state.timestamp.getTime());
  };
  return { ...data, recentCheckins: (data.recentCheckins || []).filter((item: any) => !hidden(item)),
    recentActivities: (data.recentActivities || []).map((item: any) => hidden(item) ? { ...item, latitude: null, longitude: null } : item) };
}
