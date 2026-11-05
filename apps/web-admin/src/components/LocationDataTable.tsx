'use client';

import { useState, useEffect } from 'react';
import { authFetch } from '../lib/auth';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Loader2 } from 'lucide-react';
import { Chip, type ChipTone } from './calm/Chip';
import { StateBlock } from './calm/StateBlock';
import './calm/dashboard/calm-dashboard.css';

interface LocationRecord {
  id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  deviceTime: string;
  serverTime: string;
}

interface LocationDataTableProps {
  employeeId: string;
  dateStr: string; // YYYY-MM-DD
}

/** DB-361 · nhãn độ trễ: ≤60 s xanh "Ns", >60 s hổ phách "Nm Ns", >600 s đỏ "Nm". */
export function formatDelay(delaySeconds: number): { text: string; tone: ChipTone } {
  if (delaySeconds > 600) { // > 10 phút
    return { text: `${Math.floor(delaySeconds / 60)}m`, tone: 'danger' };
  }
  if (delaySeconds > 60) { // > 1 phút
    return { text: `${Math.floor(delaySeconds / 60)}m ${delaySeconds % 60}s`, tone: 'warn' };
  }
  return { text: `${delaySeconds}s`, tone: 'ok' };
}

export function LocationDataTable({ employeeId, dateStr }: LocationDataTableProps) {
  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);

  const fetchLocations = async (cursor?: string) => {
    try {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const url = new URL(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/v1/admin/employees/${employeeId}/locations`);
      if (dateStr) url.searchParams.append('date', dateStr);
      url.searchParams.append('limit', '50');
      if (cursor) url.searchParams.append('cursor', cursor);

      const res = await authFetch(url.toString());
      if (!res.ok) {
        throw new Error('Không thể tải dữ liệu vị trí');
      }

      const data = await res.json();

      if (cursor) {
        setLocations(prev => [...prev, ...data.data]);
      } else {
        setLocations(data.data);
        if (data.total !== undefined) {
          setTotalCount(data.total);
        }
      }
      setNextCursor(data.nextCursor || null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (employeeId) {
      fetchLocations();
    }
  }, [employeeId, dateStr]);

  if (loading && locations.length === 0) {
    return <StateBlock kind="loading" title="Đang tải dữ liệu GPS..." lines={4} />;
  }

  if (error && locations.length === 0) {
    return <StateBlock kind="error" message={error} onAction={() => fetchLocations()} />;
  }

  return (
    <div className="calm-card" style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--calm-line)', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span style={{ fontWeight: 600 }}>Nhật ký Tọa độ</span>
        <span className="calm-small">
          {totalCount !== null ? `Tổng cộng: ${totalCount} bản ghi` : 'Đang đồng bộ...'}
        </span>
      </div>

      <div className="calm-table-wrap">
        <Table style={{ minWidth: 420 }}>
          <TableHeader style={{ position: 'sticky', top: 0, zIndex: 1, background: 'var(--calm-surface-sunken)' }}>
            <TableRow>
              <TableHead className="w-[180px]" style={{ color: 'var(--calm-ink-muted)', fontWeight: 500 }}>Thời gian (Thiết bị)</TableHead>
              <TableHead style={{ color: 'var(--calm-ink-muted)', fontWeight: 500 }}>Tọa độ (Lat, Lng)</TableHead>
              <TableHead className="text-right" style={{ color: 'var(--calm-ink-muted)', fontWeight: 500 }}>Độ chính xác</TableHead>
              <TableHead className="text-right" style={{ color: 'var(--calm-ink-muted)', fontWeight: 500 }}>Độ trễ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {locations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center" style={{ color: 'var(--calm-ink-muted)' }}>
                  Không có dữ liệu tọa độ nào trong ngày này.
                </TableCell>
              </TableRow>
            ) : (
              locations.map((loc) => {
                const deviceTime = new Date(loc.deviceTime);
                const serverTime = new Date(loc.serverTime);
                const delaySeconds = Math.max(0, Math.floor((serverTime.getTime() - deviceTime.getTime()) / 1000));
                const delay = formatDelay(delaySeconds);

                return (
                  <TableRow key={loc.id} style={{ borderTop: '1px solid var(--calm-line)' }}>
                    <TableCell className="whitespace-nowrap">
                      <span className="calm-amt">{deviceTime.toLocaleTimeString('vi-VN')}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="calm-amt" style={{ fontSize: 13, color: 'var(--calm-ink-muted)' }}>{loc.latitude.toFixed(6)}, {loc.longitude.toFixed(6)}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {loc.accuracy ? (
                        <span className="calm-amt" style={{ fontSize: 13 }}>±{Math.round(loc.accuracy)}m</span>
                      ) : (
                        <span className="calm-small" aria-label="Không có">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Chip tone={delay.tone} className="calm-amt">{delay.text}</Chip>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {nextCursor && (
          <div className="calm-table-more">
            <button
              type="button"
              className="calm-btn calm-btn--sm"
              onClick={() => fetchLocations(nextCursor)}
              disabled={loadingMore}
              style={{ width: '100%', maxWidth: 200, justifyContent: 'center' }}
            >
              {loadingMore && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              Tải thêm dữ liệu
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
