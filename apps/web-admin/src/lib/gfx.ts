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
let adaptiveTier: GfxTier | null = null;
const tiers: GfxTier[] = ['high', 'medium', 'low', 'off'];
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
  const memory = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4 : 4;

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
  adaptiveTier = null;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, setting);
    } catch {
      // LocalStorage error fallback
    }
  }
  recomputeState();
  restartWatchdog();
}

/**
 * Tính toán mức chất lượng thực tế đang áp dụng
 */
function resolveTier(setting: GfxSetting): GfxTier {
  if (!isWebGLAvailable() || checkPrefersReducedMotion()) {
    return 'off';
  }
  if (setting === 'off') return 'off';
  if (setting === 'high') return 'high';
  if (setting === 'low') return 'low';
  
  // 'auto'
  const hardwareTier = estimateHardwareTier();
  return adaptiveTier ? tiers[Math.max(tiers.indexOf(hardwareTier), tiers.indexOf(adaptiveTier))] : hardwareTier;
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

export function getGfxState(): GfxState {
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
  const currentTier = resolveTier(currentSetting);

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

// One monitor per page; the adaptive ceiling survives subsequent state reads.
const watchdogConsumers = new Set<{ onDegrade?: (tier: GfxTier) => void }>();
let watchdogRaf: number | null = null;

function stopWatchdog(): void {
  if (watchdogRaf !== null) cancelAnimationFrame(watchdogRaf);
  watchdogRaf = null;
}

function restartWatchdog(): void {
  stopWatchdog();
  if (typeof window === 'undefined' || watchdogConsumers.size === 0 || document.hidden) return;
  const state = getGfxState();
  if (state.setting !== 'auto' || state.tier === 'off') return;
  let frames = 0;
  let startTime = performance.now();
  const loop = () => {
    watchdogRaf = null;
    if (document.hidden || watchdogConsumers.size === 0) return;
    frames++;
    const now = performance.now();
    const elapsed = now - startTime;
    if (elapsed >= 2000) {
      const state = getGfxState();
      if (state.setting !== 'auto' || state.tier === 'off') return;
      if ((frames * 1000) / elapsed < 40) {
        adaptiveTier = tiers[Math.min(tiers.indexOf(state.tier) + 1, tiers.length - 1)];
        recomputeState();
        console.info('[PERF] graphics downgrade', { fps: Math.round((frames * 1000) / elapsed), tier: adaptiveTier });
        for (const consumer of watchdogConsumers) consumer.onDegrade?.(adaptiveTier);
        if (adaptiveTier === 'off') return;
      }
      frames = 0;
      startTime = now;
    }
    watchdogRaf = requestAnimationFrame(loop);
  };
  watchdogRaf = requestAnimationFrame(loop);
}

export function createFpsWatchdog(onDegrade?: (newTier: GfxTier) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const consumer = { onDegrade };
  watchdogConsumers.add(consumer);
  if (watchdogConsumers.size === 1) {
    document.addEventListener('visibilitychange', restartWatchdog);
    restartWatchdog();
  }
  return () => {
    watchdogConsumers.delete(consumer);
    if (watchdogConsumers.size === 0) {
      stopWatchdog();
      document.removeEventListener('visibilitychange', restartWatchdog);
    }
  };
}
