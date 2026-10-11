/**
 * System-wide branding and support configuration
 * FieldPulse - Enterprise Geolocation & Field Attendance
 */

// Email hỗ trợ kỹ thuật: mặc định rỗng. Chỉ hiển thị khi được cấu hình.
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '';

export const BRANDING = {
  name: 'FieldPulse',
  shortName: 'FieldPulse',
  tagline: 'Quản trị Chấm công & Định vị Hiện trường',
  version: '2.4.0',
  supportEmail: SUPPORT_EMAIL,
  docsUrl: '/help',
  companyName: 'FieldPulse Inc.',
  defaultTimezone: 'Asia/Ho_Chi_Minh',
  timezoneLabel: 'Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)',
};
