import { prisma } from '../db';

/**
 * Cài đặt hệ thống (GET/PUT /admin/settings, B116 GĐ3): the keys the form may save, each one read by the server.
 * company.name is the organization's own name (Organization.name, shown in the app and reports), not a SystemSetting row.
 * maps.geofenceAlerts turns the "ra khỏi vùng" notice (socket geofence_violation) on or off for the organization.
 */
export const SETTING_KEYS = ['company.name', 'maps.geofenceAlerts'] as const;

/** Geofence notices stay on unless an admin switched them off, and stay on if the setting cannot be read. */
export function geofenceAlertsOn(organizationId: string): Promise<boolean> {
  return prisma.systemSetting
    .findUnique({ where: { organizationId_key: { organizationId, key: 'maps.geofenceAlerts' } }, select: { value: true } })
    .then((row) => row?.value !== false, () => true);
}
