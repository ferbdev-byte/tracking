'use client';
import { GuideViewer } from '../payroll/PayrollGuide';
import guides from './reportGuideContent.json';

export default function ReportGuide({ section }: { section: 'summary' | 'daily' }) {
  const initialGuide = guides.find(guide => guide.id === section) || guides[0];
  return <GuideViewer key={section} initialGuide={initialGuide} guides={guides} catalogLabel="Các phần Báo cáo" closeLabel="Đóng hướng dẫn báo cáo" downloadHref="/reports-guide/huong-dan-bao-cao.html" imageCaption="Ảnh giao diện với tên và số liệu minh họa; không phải dữ liệu nhân viên thật." />;
}
