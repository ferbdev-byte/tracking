type Site = { name?: string | null; distanceMeters?: number | null };
const km = (m: number) => m >= 1000 ? `${String(Math.round(m / 100) / 10).replace('.', ',')} km` : `${m} m`;
const hasDistance = (site: Site) => typeof site?.distanceMeters === 'number' && site.distanceMeters > 0;

/** B116 GĐ2: what the app says when a shift starts outside the person's work site. The shift still starts. */
export function outsideSiteMessage(site: Site): string {
  const name = site?.name || 'công trình được giao';
  const far = hasDistance(site) ? ` Bạn đang cách ${name} khoảng ${km(site.distanceMeters!)}.` : ` Bạn đang ở ngoài ${name}.`;
  return `Đã vào ca.${far} Quản lý sẽ xem lại, bạn cứ làm việc bình thường.`;
}

/** Shift started without network: the server's answer comes when the start is sent, maybe much later. */
export function offlineOutsideSiteMessage(site: Site): string {
  const name = site?.name || 'công trình được giao';
  const where = hasDistance(site) ? `Lúc vào ca, bạn cách ${name} khoảng ${km(site.distanceMeters!)}.` : `Lúc vào ca, bạn ở ngoài ${name}.`;
  return `Ca vào lúc mất mạng đã gửi lên máy chủ. ${where} Quản lý sẽ xem lại, bạn cứ làm việc bình thường.`;
}
