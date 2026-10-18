import { Platform } from 'react-native';

function getFileSystem(): any | null {
  try {
    const mod = require('expo-file-system');
    return mod && typeof mod.getInfoAsync === 'function' ? mod : null;
  } catch {
    return null;
  }
}

export interface SecurityCheckResult {
  isCompromised: boolean;
  isRootedOrJailbroken: boolean;
  isEmulator: boolean;
  reasons: string[];
}

const ANDROID_ROOT_PATHS = [
  '/system/app/Superuser.apk',
  '/sbin/su',
  '/system/bin/su',
  '/system/xbin/su',
  '/data/local/xbin/su',
  '/data/local/bin/su',
  '/system/sd/xbin/su',
  '/system/bin/failsafe/su',
  '/data/local/su',
  '/su/bin/su',
  '/system/xbin/daemonsu',
  '/system/etc/init.d/99SuperSUDaemon',
];

const IOS_JAILBREAK_PATHS = [
  '/Applications/Cydia.app',
  '/Library/MobileSubstrate/MobileSubstrate.dylib',
  '/bin/bash',
  '/usr/sbin/sshd',
  '/etc/apt',
  '/private/var/lib/apt/',
  '/Applications/blackra1n.app',
  '/Applications/FakeCarrier.app',
  '/Applications/Icy.app',
  '/Applications/IntelliScreen.app',
  '/Applications/MxTube.app',
  '/Applications/RockApp.app',
  '/Applications/SBSettings.app',
  '/Applications/WinterBoard.app',
];

async function checkSuspiciousPaths(paths: string[]): Promise<string[]> {
  try {
    const fs = getFileSystem();
    if (!fs) return [];

    const checks: Promise<string | null>[] = paths.map(async (path) => {
      try {
        const info = await fs.getInfoAsync(path);
        return info && info.exists ? path : null;
      } catch {
        return null;
      }
    });

    // Run concurrently with a fast timeout so app never delays
    const timeoutPromise = new Promise<(string | null)[]>((resolve) => setTimeout(() => resolve([]), 1500));
    const results: (string | null)[] = await Promise.race([Promise.all(checks), timeoutPromise]);
    return results.filter((p): p is string => typeof p === 'string' && p.length > 0);
  } catch {
    return [];
  }
}

async function checkIOSSandboxIntegrity(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  const testPath = '/private/jailbreak_probe.txt';
  try {
    const fs = getFileSystem();
    if (!fs) return false;
    await fs.writeAsStringAsync(testPath, 'probe', {
      encoding: fs.EncodingType?.UTF8 || 'utf8',
    });
    await fs.deleteAsync(testPath, { idempotent: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * Non-blocking advisory security check.
 * Only returns warnings, never blocks user actions, login or attendance.
 */
export async function checkDeviceSecurity(): Promise<SecurityCheckResult> {
  const defaultUnsafeResult: SecurityCheckResult = {
    isCompromised: true,
    isRootedOrJailbroken: true,
    isEmulator: false,
    reasons: ['Không thể xác minh tính toàn vẹn thiết bị (lỗi kiểm tra an ninh)'],
  };

  try {
    const reasons: string[] = [];
    let isRootedOrJailbroken = false;
    let isEmulator = false;

    if (Platform.OS === 'android') {
      const detected = await checkSuspiciousPaths(ANDROID_ROOT_PATHS);
      if (detected.length > 0) {
        isRootedOrJailbroken = true;
        reasons.push(`Phát hiện file hệ thống đã can thiệp: ${detected.join(', ')}`);
      }
    } else if (Platform.OS === 'ios') {
      const detected = await checkSuspiciousPaths(IOS_JAILBREAK_PATHS);
      if (detected.length > 0) {
        isRootedOrJailbroken = true;
        reasons.push(`Phát hiện gói jailbreak: ${detected.join(', ')}`);
      }

      const sandboxBroken = await checkIOSSandboxIntegrity();
      if (sandboxBroken) {
        isRootedOrJailbroken = true;
        reasons.push('Tính toàn vẹn sandbox iOS bị suy giảm');
      }
    }

    return {
      isCompromised: isRootedOrJailbroken || isEmulator,
      isRootedOrJailbroken,
      isEmulator,
      reasons,
    };
  } catch (error) {
    console.error('[SecurityService] Non-blocking check encountered error, defaulting to unverified state:', error);
    return defaultUnsafeResult;
  }
}
