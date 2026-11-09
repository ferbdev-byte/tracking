'use client';
import { useSyncExternalStore } from 'react';
import { getUserInfo } from '@/lib/auth';
import { GuideViewer } from '../payroll/PayrollGuide';
import { VISUAL_GUIDES, guidesForRole, type VisualGuideArea } from './visualGuides';

const emptySubscribe = () => () => {};

/**
 * Nút "Xem hướng dẫn bằng hình ảnh" của một trang: mở đúng guide của trang/tab đang xem (`section`),
 * vẫn chọn được các phần khác của cùng khu vực trong hộp hướng dẫn. Chỉ mở khi người dùng bấm.
 */
export default function VisualGuide({ area, section }: { area: VisualGuideArea; section?: string }) {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  if (!hydrated) return null;
  const set = VISUAL_GUIDES[area];
  const guides = guidesForRole(set.guides, getUserInfo()?.role);
  const initialGuide = guides.find((g) => g.id === section) || guides[0];
  if (!initialGuide) return null;
  return (
    <GuideViewer
      key={`${area}:${initialGuide.id}`}
      initialGuide={initialGuide}
      guides={guides}
      catalogLabel={set.catalogLabel}
      closeLabel={set.closeLabel}
      downloadHref={set.downloadHref}
      imageCaption={set.imageCaption}
    />
  );
}
