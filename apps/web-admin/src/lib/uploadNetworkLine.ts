// B250: the one line on the employee page about the last GPS upload, e.g. "Mạng: 4G Viettel · trễ 6 giây".
export type UploadNetworkInfo = {
  type: string | null;
  cellularGeneration: string | null;
  carrier: string | null;
  lagMs: number | null;
} | null | undefined;

const lagText = (lagMs: number): string => {
  const seconds = Math.max(0, Math.round(lagMs / 1000));
  if (seconds < 60) return `${seconds} giây`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} phút` : `${minutes} phút ${rest} giây`;
};

const typeText = (info: NonNullable<UploadNetworkInfo>): string => {
  if (info.type === 'wifi') return 'Wi-Fi';
  if (info.type === 'none') return 'Không có mạng';
  if (info.type === 'cellular') return info.cellularGeneration ? info.cellularGeneration.toUpperCase() : 'Mạng di động';
  return info.type ? info.type : 'Chưa rõ';
};

/** Null when the phone has sent no network info yet; the page then shows nothing. */
export function uploadNetworkLine(info: UploadNetworkInfo): string | null {
  if (!info || !info.type) return null;
  const name = [typeText(info), info.type === 'none' ? '' : info.carrier ?? ''].filter(Boolean).join(' ');
  const lag = typeof info.lagMs === 'number' ? ` · trễ ${lagText(info.lagMs)}` : '';
  return `Mạng: ${name}${lag}`;
}
