export function isGpsDisplayWindow(now: number) {
  const seconds = ((now + 25200000) % 86400000) / 1000;
  return seconds >= 27000 && seconds < 63000 && !(seconds >= 41400 && seconds < 46800);
}
export function gpsDisplayStart(now: number) {
  const day = Math.floor((now + 25200000) / 86400000) * 86400000 - 25200000;
  return day + (now >= day + 46800000 ? 46800000 : 27000000);
}
export function nextGpsBoundary(now: number) {
  const day = Math.floor((now + 25200000) / 86400000) * 86400000 - 25200000;
  return [27000000, 41400000, 46800000, 63000000, 113400000].map(offset => day + offset).find(time => time > now)!;
}
/** The next GPS boundary as the dashboard says it, VN clock: "13:00", "07:30" or "07:30 sáng mai". */
export function gpsBoundaryText(now: number, next = nextGpsBoundary(now)) {
  const day = (t: number) => Math.floor((t + 25200000) / 86400000);
  return `${new Date(next).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })}${day(next) !== day(now) ? ' sáng mai' : ''}`;
}
export function isPrivateSignal(status?: string) {
  return ['ON_BREAK', 'PRIVACY_PAUSED', 'AFTERNOON_PENDING', 'GPS_PENDING'].includes(status || '');
}
