/**
 * System-wide branding and support configuration
 * Bảo Long Scrap Hub: one system for the company's field work, accounting, payroll and website (it used to be a single app, "FieldPulse")
 */

// Email hỗ trợ kỹ thuật: mặc định rỗng. Chỉ hiển thị khi được cấu hình.
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '';

export const BRANDING = {
  name: 'Bảo Long Scrap Hub',
  shortName: 'BLS HUB',
  tagline: 'Chấm công, kế toán, lương và website trong một hệ thống',
  version: '2.4.0',
  supportEmail: SUPPORT_EMAIL,
  docsUrl: '/help',
  companyName: 'Bảo Long Scrap',
  defaultTimezone: 'Asia/Ho_Chi_Minh',
  timezoneLabel: 'Việt Nam (GMT+7 - Asia/Ho_Chi_Minh)',
};
