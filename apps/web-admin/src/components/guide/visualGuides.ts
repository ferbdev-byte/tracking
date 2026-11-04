/**
 * Sổ đăng ký hướng dẫn bằng hình ảnh của từng phần web quản trị. Mỗi phần = một file JSON các "guide"
 * (một guide cho mỗi tab/màn), mỗi bước = ảnh chụp thật có đánh dấu + thao tác + kết quả cần kiểm tra.
 * Ảnh được chụp bằng scripts/visual-guides/capture.cjs từ môi trường thử nghiệm cục bộ;
 * bản tải về (.html, chứa sẵn ảnh) do scripts/visual-guides/generate-offline.cjs tạo từ cùng nội dung.
 */
import areas from './visualGuideAreas.json';
import dashboard from './visual/dashboard.json';
import gallery from './visual/gallery.json';
import accounting from './visual/accounting.json';
import leaves from './visual/leaves.json';
import accounts from './visual/accounts.json';
import audit from './visual/audit.json';
import payroll from '../payroll/payrollGuideContent.json';
import reports from '../reports/reportGuideContent.json';
import organization from '../organization/organizationGuideContent.json';

export type GuideStep = { title: string; image: string; alt: string; width: number; height: number; actions: string[]; check: string; roles?: string[] };
export type FeatureGuide = { id: string; title: string; steps: GuideStep[]; roles?: string[] };
export type VisualGuideArea = 'dashboard' | 'gallery' | 'accounting' | 'payroll' | 'leaves' | 'reports' | 'organization' | 'accounts' | 'audit';

export interface VisualGuideSet {
  area: VisualGuideArea;
  guides: FeatureGuide[];
  catalogLabel: string;
  closeLabel: string;
  downloadHref: string;
  imageCaption: string;
}

const CONTENT: Record<VisualGuideArea, FeatureGuide[]> = {
  dashboard, gallery, accounting, leaves, accounts, audit,
  payroll: payroll as FeatureGuide[],
  reports: reports as FeatureGuide[],
  organization: organization as FeatureGuide[],
};

export const VISUAL_GUIDES = Object.fromEntries(
  areas.map((a) => [a.area, { area: a.area, guides: CONTENT[a.area as VisualGuideArea], catalogLabel: a.catalogLabel, closeLabel: a.closeLabel, downloadHref: a.downloadHref, imageCaption: a.imageCaption }]),
) as Record<VisualGuideArea, VisualGuideSet>;

/** Ẩn guide/bước dành cho vai trò khác (ví dụ bước chỉ SUPER_ADMIN làm được). */
export function guidesForRole(guides: FeatureGuide[], role?: string | null): FeatureGuide[] {
  const allowed = (roles?: string[]) => !roles || (!!role && roles.includes(role));
  return guides.filter((g) => allowed(g.roles)).map((g) => ({ ...g, steps: g.steps.filter((s) => allowed(s.roles)) })).filter((g) => g.steps.length > 0);
}
