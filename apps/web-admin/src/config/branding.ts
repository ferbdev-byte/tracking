/**
 * System-wide branding and support configuration
 * FieldPulse - Enterprise Geolocation & Field Attendance
 */

export const BRANDING = {
  name: 'FieldPulse',
  shortName: 'FieldPulse',
  tagline: 'Quản trị Chấm công & Định vị Hiện trường',
  version: '2.4.0',
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@tracking.vn',
  docsUrl: process.env.NEXT_PUBLIC_DOCS_URL || 'https://github.com/ferbdev-byte/tracking#readme',
  companyName: 'FieldPulse Inc.',
  defaultTimezone: 'Asia/Ho_Chi_Minh',
  timezoneLabel: 'Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)',
};
