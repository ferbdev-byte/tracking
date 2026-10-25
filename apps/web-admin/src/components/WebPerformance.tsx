'use client';

import { useReportWebVitals } from 'next/web-vitals';

const report: Parameters<typeof useReportWebVitals>[0] = ({ name, value, rating }) => {
  // Aggregate timings only: no URLs, DOM targets, account data or network telemetry.
  console.info('[PERF] web-vital', { name, value, rating });
};

export default function WebPerformance() {
  useReportWebVitals(report);
  return null;
}
