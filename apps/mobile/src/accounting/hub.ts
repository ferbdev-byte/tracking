/**
 * The four parts of the accountant's Kế toán hub (owner 07/11/2026: "kế toán không hiểu giao diện" → colourful, every part
 * named, one line saying what it is for). Each part has the web's colour pair: text/icon `fg` on the icon square `bg`; the
 * card ground and border follow the web's tile recipe (bg 40 % into white, fg 22 % into the line), like theme `tints`.
 * Pure data: tests/bank-feed-mobile.test.cjs checks every pair still reads 4.5:1.
 */
import { calm, mixHex, tintPairs } from '../theme/designTokens';

export interface HubTint { fg: string; bg: string; tile: string; border: string }
export const tint = (fg: string, bg: string): HubTint => ({ fg, bg, tile: mixHex(bg, calm.surface, 0.4), border: mixHex(fg, calm.line, 0.22) });

export type HubPart = 'bank' | 'cash' | 'advance' | 'papers';
export const HUB_PARTS: Record<HubPart, HubTint & { title: string; purpose: string }> = {
  bank: { title: 'Biến động ACB', purpose: 'Tiền ra vào tài khoản, tự về', ...tint('#0F6E56', '#E1F5EE') },
  cash: { title: 'Thu chi', purpose: 'Ghi nhanh một dòng, hoặc ghi tay khoản tiền mặt', ...tint('#854F0B', '#FAEEDA') },
  advance: { title: 'Ứng và công nợ', purpose: 'Ứng lương, ứng tiền công việc, tiền còn nợ', ...tint('#993C1D', '#FAECE7') },
  papers: { title: 'Giấy tờ', purpose: 'Chụp hóa đơn, gắn vào khoản đã ghi', ...tint('#534AB7', '#EEEDFE') },
};

/** The colour of each purpose button on Biến động ACB: the part it belongs to; money in is green, a transfer is neutral. */
export const PURPOSE_TINT: Record<string, HubTint> = {
  PURCHASE: HUB_PARTS.cash, EXPENSE: HUB_PARTS.cash, ADVANCE: HUB_PARTS.advance, ADVANCE_RETURN: HUB_PARTS.advance,
  REVENUE: tint(tintPairs.green.fg, tintPairs.green.bg), FUNDING: HUB_PARTS.bank, INTERNAL_TRANSFER: tint(tintPairs.slate.fg, tintPairs.slate.bg),
};
