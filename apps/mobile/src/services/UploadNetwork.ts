import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';

/**
 * B250: the network the phone is on while a GPS batch leaves it. Only what netinfo gives with the permissions the app already
 * has: the generation (4g/5g) and the carrier name stay null on Android when READ_PHONE_STATE is not granted, and the app
 * does not ask for it.
 */
export type UploadNetwork = {
  type: string;
  cellularGeneration: string | null;
  carrier: string | null;
  isInternetReachable: boolean | null;
  appState: 'foreground' | 'background';
};

const CACHE_MS = 5000;
const READ_TIMEOUT_MS = 1000;
let cached: { at: number; value: UploadNetwork } | null = null;

/** Never slows an upload: a read that takes longer than 1 s, or fails, gives undefined and the batch goes without it. */
export const readUploadNetwork = async (now = Date.now()): Promise<UploadNetwork | undefined> => {
  const appState = AppState.currentState === 'active' ? 'foreground' : 'background';
  if (cached && now - cached.at < CACHE_MS && cached.value.appState === appState) return cached.value;
  try {
    const state: any = await Promise.race([NetInfo.fetch(), new Promise(resolve => setTimeout(() => resolve(null), READ_TIMEOUT_MS))]);
    if (!state) return undefined;
    const details = state.details || {};
    const value: UploadNetwork = {
      type: typeof state.type === 'string' ? state.type : state.isConnected === false ? 'none' : 'unknown',
      cellularGeneration: typeof details.cellularGeneration === 'string' ? details.cellularGeneration : null,
      carrier: typeof details.carrier === 'string' && details.carrier ? details.carrier : null,
      isInternetReachable: typeof state.isInternetReachable === 'boolean' ? state.isInternetReachable : null,
      appState,
    };
    cached = { at: now, value };
    return value;
  } catch {
    return undefined;
  }
};

export const __resetUploadNetworkForTest = () => { cached = null; };
