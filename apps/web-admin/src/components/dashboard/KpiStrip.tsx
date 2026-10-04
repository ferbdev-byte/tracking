export function KpiStrip({
  countCheckedIn,
  countLive,
  countStale,
  countOffline,
  currentFilter,
  onFilterChange,
}: {
  countCheckedIn: number;
  countLive: number;
  countStale: number;
  countOffline: number;
  currentFilter: string;
  onFilterChange: (filter: string) => void;
}) {
  return (
    <div className="grid grid-cols-4 border-b border-[var(--fp-border)] shrink-0">
      {/* Ca */}
      <button 
        className={`kpi-card text-left animate-fp-fade-up ${currentFilter === 'CHECKED_IN' ? 'bg-[var(--fp-bg-hover)]' : ''}`} 
        style={{ animationDelay: '0.1s' }}
        onClick={() => onFilterChange(currentFilter === 'CHECKED_IN' ? 'ALL' : 'CHECKED_IN')}
      >
        <span className="kpi-label">Vào ca</span>
        <span className="kpi-number text-[var(--fp-text-primary)]">{countCheckedIn}</span>
      </button>
      {/* Live */}
      <button 
        className={`kpi-card text-left animate-fp-fade-up ${currentFilter === 'LIVE' ? 'bg-[var(--fp-live)]/10' : ''}`} 
        style={{ animationDelay: '0.15s' }}
        onClick={() => onFilterChange(currentFilter === 'LIVE' ? 'ALL' : 'LIVE')}
      >
        <span className="kpi-label text-[var(--fp-live)]">Trực tuyến</span>
        <span className="kpi-number text-[var(--fp-live)]">{countLive}</span>
      </button>
      {/* Stale */}
      <button 
        className={`kpi-card text-left animate-fp-fade-up ${currentFilter === 'STALE' ? 'bg-[var(--fp-stale)]/10' : ''}`} 
        style={{ animationDelay: '0.2s' }}
        onClick={() => onFilterChange(currentFilter === 'STALE' ? 'ALL' : 'STALE')}
      >
        <span className="kpi-label text-[var(--fp-stale)]">Trễ tín hiệu</span>
        <span className="kpi-number text-[var(--fp-stale)]">{countStale}</span>
      </button>
      {/* Offline */}
      <button 
        className={`kpi-card text-left animate-fp-fade-up ${currentFilter === 'OFFLINE' ? 'bg-[var(--fp-offline)]/10' : ''}`} 
        style={{ animationDelay: '0.25s' }}
        onClick={() => onFilterChange(currentFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
      >
        <span className="kpi-label">Ngoại tuyến</span>
        <span className="kpi-number text-[var(--fp-offline)]">{countOffline}</span>
      </button>
    </div>
  );
}
