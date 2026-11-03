import { Suspense } from 'react';
import WorkPayWorkspace from '@/components/payroll/WorkPayWorkspace';

export default function Page() {
  return <Suspense fallback={<p className="py-ws py-status">Đang mở Công & Lương…</p>}><WorkPayWorkspace initialTab="payroll" /></Suspense>;
}
