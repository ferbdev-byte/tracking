/**
 * Trạng thái thu gọn / mở rộng của rail desktop — hợp đồng giữ nguyên như LucianSideRail:
 * localStorage `fp_siderail_expanded` (mặc định mở), đồng bộ tab qua sự kiện `storage` và `fp-siderail-toggle`,
 * sống qua đăng xuất (removeToken không xoá khoá này).
 */
export const SIDERAIL_STORAGE_KEY = 'fp_siderail_expanded';
export const SIDERAIL_TOGGLE_EVENT = 'fp-siderail-toggle';

export function readSideRailExpanded(): boolean {
  try {
    const v = localStorage.getItem(SIDERAIL_STORAGE_KEY);
    return v !== null ? v === 'true' : true;
  } catch {
    return true;
  }
}

export function subscribeSideRail(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(SIDERAIL_TOGGLE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SIDERAIL_TOGGLE_EVENT, callback);
  };
}

export function toggleSideRailExpanded(current: boolean): void {
  try {
    localStorage.setItem(SIDERAIL_STORAGE_KEY, String(!current));
    window.dispatchEvent(new Event(SIDERAIL_TOGGLE_EVENT));
  } catch {
    // Bỏ qua lỗi localStorage (chế độ riêng tư, hạn ngạch…)
  }
}

export const getServerSideRailExpanded = (): boolean => true;
