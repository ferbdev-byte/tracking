/**
 * True when `text` is a number fit for a screen's big figure (ui/HeroFigure): digits, or the dots of a hidden amount, with
 * at most a short unit (₫, h, m, s, km, kg). Words ("Chưa có", "Chưa tải được") are never set that large.
 */
export function isFigureText(text: string) {
  if (!/[\d•]/.test(text)) return false;
  return !/[^\d\s.,:/+\-−•]/.test(text.replace(/(₫|đ|km|kg|h|m|s)(?=[\s\d]|$)/g, ''));
}
