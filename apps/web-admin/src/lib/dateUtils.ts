export function getTodayDateStringGMT7(): string {
  return new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Ho_Chi_Minh', 
    year: 'numeric', 
    month: '2-digit', 
    day: '2-digit' 
  }).format(new Date());
}

export function addDaysToDateString(dateStr: string, daysOffset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Using UTC math so timezone doesn't mess with boundaries
  const dateObj = new Date(Date.UTC(y, m - 1, d + daysOffset));
  return dateObj.toISOString().split('T')[0];
}
