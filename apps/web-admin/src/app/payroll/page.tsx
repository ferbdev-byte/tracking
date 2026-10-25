import { Suspense } from 'react';
import WorkPayWorkspace from '@/components/payroll/WorkPayWorkspace';

export default function Page() {
  return <Suspense fallback={<p className="p-6">Đang mở Công & Lương…</p>}><WorkPayWorkspace initialTab="payroll" /></Suspense>;
}
