/**
 * The four parts of the accountant's Kế toán hub (owner 07/11/2026: "kế toán không hiểu giao diện" → colourful, every part
 * named, one line saying what it is for). Each part has the web's colour pair: text/icon `fg` on the icon square `bg`; the
 * card ground and border follow the web's tile recipe (bg 40 % into white, fg 22 % into the line), like theme `tints`.
 * Pure data: tests/bank-feed-mobile.test.cjs checks every pair still reads 4.5:1.
 * Kiểu D · Vòng Ngọc (B270, he-thong.md mục 4): the parts take the theme's tints by name (leaf, gold ink, river blue, plum),
 * which also turn over in the dark. No orange or peach there, so "Ứng và công nợ" is river blue. The other looks keep the web's pairs.
 */
import { calm, mixHex, tints } from '../theme/designTokens';
import { UI_KIEU } from '../theme/uiKieu';

export interface HubTint { fg: string; bg: string; tile: string; border: string }
export const tint = (fg: string, bg: string): HubTint => ({ fg, bg, tile: mixHex(bg, calm.surface, 0.4), border: mixHex(fg, calm.line, 0.22) });
const KIEU_D = UI_KIEU === 'd';

export type HubPart = 'bank' | 'cash' | 'advance' | 'papers';
export const HUB_PARTS: Record<HubPart, HubTint & { title: string; purpose: string }> = {
  bank: { title: 'Biến động ACB', purpose: 'Tiền ra vào tài khoản, tự về', ...(KIEU_D ? tints.green : tint('#0F6E56', '#E1F5EE')) },
  cash: { title: 'Thu chi', purpose: 'Ghi nhanh một dòng, hoặc ghi tay khoản tiền mặt', ...(KIEU_D ? tints.amber : tint('#854F0B', '#FAEEDA')) },
  advance: { title: 'Ứng và công nợ', purpose: 'Ứng lương, ứng tiền công việc, tiền còn nợ', ...(KIEU_D ? tints.blue : tint('#993C1D', '#FAECE7')) },
  papers: { title: 'Giấy tờ', purpose: 'Chụp hóa đơn, gắn vào khoản đã ghi', ...(KIEU_D ? tints.violet : tint('#534AB7', '#EEEDFE')) },
};

/** The colour of each purpose button on Biến động ACB: the part it belongs to; money in is green, a transfer is neutral. */
export const PURPOSE_TINT: Record<string, HubTint> = {
  PURCHASE: HUB_PARTS.cash, EXPENSE: HUB_PARTS.cash, ADVANCE: HUB_PARTS.advance, ADVANCE_RETURN: HUB_PARTS.advance,
  REVENUE: tints.green, FUNDING: HUB_PARTS.bank, INTERNAL_TRANSFER: tints.slate,
};
