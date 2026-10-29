'use client';
import { GuideViewer } from '../payroll/PayrollGuide';
import guides from './organizationGuideContent.json';

export default function OrganizationGuide({ section }: { section: 'structure' | 'managers' }) {
  const initialGuide = guides.find(guide => guide.id === section) || guides[0];
  return <GuideViewer key={section} initialGuide={initialGuide} guides={guides} catalogLabel="Các phần Tổ chức" closeLabel="Đóng hướng dẫn tổ chức" downloadHref="/organization-guide/huong-dan-to-chuc.html" imageCaption="Ảnh giao diện với tên và dữ liệu minh họa; không phải dữ liệu nhân viên thật." />;
}
