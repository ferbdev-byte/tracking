export function getDayBoundsGMT7(dateString: string) {
  // dateString format: YYYY-MM-DD
  const start = new Date(`${dateString}T00:00:00.000+07:00`);
  const end = new Date(`${dateString}T23:59:59.999+07:00`);
  return { start, end };
}

export function getTodayDateStringGMT7(): string {
  return new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Ho_Chi_Minh', 
    year: 'numeric', 
    month: '2-digit', 
    day: '2-digit' 
  }).format(new Date());
}
