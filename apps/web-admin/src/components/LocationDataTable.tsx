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
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, AlertCircle } from 'lucide-react';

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
    return (
      <div className="flex items-center justify-center p-8 text-slate-400">
        <Loader2 className="animate-spin w-6 h-6 mr-2" />
        <span className="text-sm">Đang tải dữ liệu GPS...</span>
      </div>
    );
  }

  if (error && locations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-red-500 bg-red-50 rounded-lg border border-red-100">
        <AlertCircle className="w-6 h-6 mb-2" />
        <span className="text-sm font-medium">{error}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <div>
          <h3 className="font-semibold text-slate-800 text-sm">Nhật ký Tọa độ</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {totalCount !== null ? `Tổng cộng: ${totalCount} bản ghi` : 'Đang đồng bộ...'}
          </p>
        </div>
      </div>
      
      <div className="flex-1 overflow-auto relative">
        <Table>
          <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
            <TableRow>
              <TableHead className="w-[180px] font-semibold text-xs uppercase tracking-wider">Thời gian (Thiết bị)</TableHead>
              <TableHead className="font-semibold text-xs uppercase tracking-wider">Tọa độ (Lat, Lng)</TableHead>
              <TableHead className="text-right font-semibold text-xs uppercase tracking-wider">Độ chính xác</TableHead>
              <TableHead className="text-right font-semibold text-xs uppercase tracking-wider">Độ trễ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {locations.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-32 text-center text-slate-500">
                  Không có dữ liệu tọa độ nào trong ngày này.
                </TableCell>
              </TableRow>
            ) : (
              locations.map((loc) => {
                const deviceTime = new Date(loc.deviceTime);
                const serverTime = new Date(loc.serverTime);
                const delaySeconds = Math.max(0, Math.floor((serverTime.getTime() - deviceTime.getTime()) / 1000));
                
                let delayColor = "bg-emerald-100 text-emerald-700";
                let delayText = `${delaySeconds}s`;
                
                if (delaySeconds > 600) { // > 10 phút
                  delayColor = "bg-rose-100 text-rose-700";
                  delayText = `${Math.floor(delaySeconds / 60)}m`;
                } else if (delaySeconds > 60) { // > 1 phút
                  delayColor = "bg-amber-100 text-amber-700";
                  delayText = `${Math.floor(delaySeconds / 60)}m ${delaySeconds % 60}s`;
                }

                return (
                  <TableRow key={loc.id} className="hover:bg-slate-50/50">
                    <TableCell className="font-medium text-slate-700 whitespace-nowrap text-sm">
                      {deviceTime.toLocaleTimeString('vi-VN')}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-slate-600">
                      {loc.latitude.toFixed(6)}, {loc.longitude.toFixed(6)}
                    </TableCell>
                    <TableCell className="text-right">
                      {loc.accuracy ? (
                        <span className="text-xs text-slate-600">±{Math.round(loc.accuracy)}m</span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant="outline" className={`font-mono text-[10px] border-none ${delayColor}`}>
                        {delayText}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        
        {nextCursor && (
          <div className="p-4 flex justify-center border-t border-slate-100 bg-white sticky bottom-0">
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => fetchLocations(nextCursor)}
              disabled={loadingMore}
              className="text-slate-600 border-slate-200 hover:bg-slate-50 w-full max-w-[200px]"
            >
              {loadingMore && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Tải thêm dữ liệu
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
