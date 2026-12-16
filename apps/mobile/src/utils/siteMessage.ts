/** B116 GĐ2: what the app says when a shift starts outside the person's work site. The shift still starts. */
export function outsideSiteMessage(site: { name?: string | null; distanceMeters?: number | null }): string {
  const name = site?.name || 'công trình được giao';
  const far = typeof site?.distanceMeters === 'number' && site.distanceMeters > 0
    ? ` Bạn đang cách ${name} khoảng ${site.distanceMeters >= 1000 ? `${String(Math.round(site.distanceMeters / 100) / 10).replace('.', ',')} km` : `${site.distanceMeters} m`}.`
    : ` Bạn đang ở ngoài ${name}.`;
  return `Đã vào ca.${far} Quản lý sẽ xem lại, bạn cứ làm việc bình thường.`;
}
