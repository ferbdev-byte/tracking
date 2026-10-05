import React, { useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Activity } from 'lucide-react';

export function BentoChart({ data }: { data?: any[] }) {
  // Generate some mock chart data if none provided (for demo purposes)
  const chartData = useMemo(() => {
    if (data && data.length > 0) return data;
    const mock = [];
    const now = new Date();
    for (let i = 12; i >= 0; i--) {
      const time = new Date(now.getTime() - i * 3600000);
      mock.push({
        time: `${time.getHours()}:00`,
        checkins: Math.floor(Math.random() * 50) + 10,
        active: Math.floor(Math.random() * 40) + 5,
      });
    }
    return mock;
  }, [data]);

  return (
    <div className="h-full w-full flex flex-col bg-[var(--fp-bg-panel)] rounded-2xl border border-[var(--fp-border)] overflow-hidden shadow-[var(--fp-shadow-md)] animate-fp-fade-up" style={{ animationDelay: '0.2s' }}>
      <div className="p-4 border-b border-[var(--fp-border)] flex items-center gap-2">
        <Activity size={18} className="text-[var(--fp-accent)] ekg-monitor" />
        <h3 className="font-bold text-[var(--fp-text-primary)] text-sm">Lưu lượng Check-in</h3>
      </div>
      <div className="flex-1 p-4 pb-2 -ml-4">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="colorCheckins" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--fp-text-muted)' }} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: 'var(--fp-text-muted)' }} />
            <Tooltip 
              contentStyle={{ backgroundColor: 'var(--fp-bg-elevated)', borderColor: 'var(--fp-border)', borderRadius: '8px' }}
              itemStyle={{ color: 'var(--fp-text-primary)', fontSize: '12px' }}
              labelStyle={{ color: 'var(--fp-text-muted)', fontSize: '12px' }}
            />
            <Area type="monotone" dataKey="checkins" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorCheckins)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
