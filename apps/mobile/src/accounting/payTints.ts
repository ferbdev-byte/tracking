/**
 * The three parts of the employee's Lương screen in the web's Công & Lương colours (owner 07/11/2026 "design lại công và lương"):
 * Phiếu lương green like the web's "Lập & gửi lương", Bảng công blue like "Kiểm tra chấm công", Ứng lương in the hub's
 * "Ứng và công nợ" colour. Pure data: tests/mobile-pay.test.cjs checks every pair still reads 4.5:1.
 */
import { HUB_PARTS, tint, type HubTint } from './hub';
import { tints } from '../theme/designTokens';
import { UI_KIEU } from '../theme/uiKieu';

// Kiểu D (he-thong.md mục 4): the theme's tints by name, which also turn over in the dark: leaf, river blue, and gold ink
// for Ứng lương (the hub's "Ứng và công nợ" is river blue there, which would read as Bảng công).
export const PAY_TINTS: Record<'salary' | 'payroll' | 'advance', HubTint> = UI_KIEU === 'd' ? { salary: tints.green, payroll: tints.blue, advance: tints.amber } : {
  salary: tint('#0F6E56', '#E1F5EE'),
  payroll: tint('#185FA5', '#E6F1FB'),
  advance: HUB_PARTS.advance,
};
