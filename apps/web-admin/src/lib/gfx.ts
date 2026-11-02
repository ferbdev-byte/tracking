/**
 * GFX - Graphics & Performance Quality Engine for FieldPulse Web-Admin
 * Đảm bảo hiệu năng đồ họa 3D/WebGL với 3 mức chất lượng (High/Medium/Low/Off)
 * Tự động đo phần cứng, theo dõi FPS, hỗ trợ Fallback và kiểm soát pin/tài nguyên.
 */

export type GfxSetting = 'auto' | 'high' | 'low' | 'off';
export type GfxTier = 'high' | 'medium' | 'low' | 'off';

export interface GfxState {
  setting: GfxSetting; // Thiết lập người dùng chọn
  tier: GfxTier;       // Mức render thực tế
  dpr: number;         // Device Pixel Ratio áp dụng
  isSupported: boolean;
  prefersReducedMotion: boolean;
}

const STORAGE_KEY = 'fieldpulse_gfx_setting';
let cachedSupported: boolean | null = null;
let currentSetting: GfxSetting = 'auto';
let currentTier: GfxTier = 'high';
const listeners = new Set<(state: GfxState) => void>();

/**
 * Kiểm tra trình duyệt và GPU có hỗ trợ WebGL hay không
 */
export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  if (cachedSupported !== null) return cachedSupported;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    cachedSupported = Boolean(gl && gl instanceof WebGLRenderingContext || (window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext));
    return cachedSupported;
  } catch {
    cachedSupported = false;
    return false;
  }
}

/**
 * Kiểm tra người dùng có bật chế độ giảm chuyển động trong OS không
 */
export function checkPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Tự động ước lượng năng lực phần cứng máy khách
 */
export function estimateHardwareTier(): 'high' | 'medium' | 'low' {
  if (typeof window === 'undefined') return 'high';

  const concurrency = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const memory = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory || 4 : 4;

  if (concurrency >= 8 && memory >= 8) {
    return 'high';
  }
  if (concurrency >= 4 && memory >= 4) {
    return 'medium';
  }
  return 'low';
}

/**
 * Đọc cấu hình từ localStorage (bọc an toàn try/catch)
 */
export function getStoredGfxSetting(): GfxSetting {
  if (typeof window === 'undefined') return 'auto';
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'auto' || val === 'high' || val === 'low' || val === 'off') {
      return val;
    }
  } catch {
    // LocalStorage blocked/private mode
  }
  return 'auto';
}

/**
 * Lưu cấu hình người dùng vào localStorage và phát thông báo
 */
export function setGfxSetting(setting: GfxSetting): void {
  currentSetting = setting;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, setting);
    } catch {
      // LocalStorage error fallback
    }
  }
  recomputeState();
}

/**
 * Tính toán mức chất lượng thực tế đang áp dụng
 * ignoreReducedMotion: trang cố ý luôn chạy hiệu ứng (vd. login) dù OS bật giảm chuyển động
 */
function resolveTier(setting: GfxSetting, ignoreReducedMotion = false): GfxTier {
  if (!isWebGLAvailable() || (!ignoreReducedMotion && checkPrefersReducedMotion())) {
    return 'off';
  }
  if (setting === 'off') return 'off';
  if (setting === 'high') return 'high';
  if (setting === 'low') return 'low';
  
  // 'auto'
  return estimateHardwareTier();
}

/**
 * Lấy DPR tương ứng theo tier
 */
export function getDprForTier(tier: GfxTier): number {
  if (typeof window === 'undefined') return 1;
  const nativeDpr = window.devicePixelRatio || 1;
  switch (tier) {
    case 'high':
      return Math.min(nativeDpr, 2);
    case 'medium':
      return Math.min(nativeDpr, 1.5);
    case 'low':
      return 1;
    case 'off':
    default:
      return 1;
  }
}

export function getGfxState(ignoreReducedMotion = false): GfxState {
  if (typeof window === 'undefined') {
    return {
      setting: 'auto',
      tier: 'high',
      dpr: 1,
      isSupported: true,
      prefersReducedMotion: false,
    };
  }

  currentSetting = getStoredGfxSetting();
  currentTier = resolveTier(currentSetting, ignoreReducedMotion);

  return {
    setting: currentSetting,
    tier: currentTier,
    dpr: getDprForTier(currentTier),
    isSupported: isWebGLAvailable(),
    prefersReducedMotion: checkPrefersReducedMotion(),
  };
}

function recomputeState(): void {
  const state = getGfxState();
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch (err) {
      console.error('[GFX] Listener error:', err);
    }
  });
}

/**
 * Đăng ký lắng nghe thay đổi chất lượng GFX
 */
export function subscribeGfx(listener: (state: GfxState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Hệ thống tự động giám sát FPS trong 2 giây đầu
 * Nếu FPS thực tế < 40 trong 2s đầu, tự động hạ bậc chất lượng xuống
 */
export function createFpsWatchdog(onDegrade?: (newTier: GfxTier) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let frames = 0;
  let startTime = performance.now();
  let rafId: number | null = null;
  let active = true;

  const loop = () => {
    if (!active) return;
    frames++;
    const now = performance.now();
    const elapsed = now - startTime;

    if (elapsed >= 2000) {
      const avgFps = (frames * 1000) / elapsed;
      if (avgFps < 40 && currentTier !== 'low' && currentTier !== 'off') {
        const nextTier = currentTier === 'high' ? 'medium' : 'low';
        currentTier = nextTier;
        recomputeState();
        if (onDegrade) onDegrade(nextTier);
      }
      return; // Chỉ đo trong 2 giây đầu
    }

    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return () => {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
  };
}
