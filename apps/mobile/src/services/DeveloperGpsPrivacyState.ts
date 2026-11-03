import AsyncStorage from '@react-native-async-storage/async-storage';

type Window = { start: number; end?: number };
type State = { paused: boolean; pending: boolean; windows: Window[] };
const key = (id: string) => `dev_gps_privacy_${id}`;
export async function readGpsPause(id: string): Promise<State> {
  const saved = await AsyncStorage.getItem(key(id));
  if (saved) return JSON.parse(saved);
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  return { paused: user?.id === id && user.gpsCollectionPaused === true, pending: false, windows: [] };
}
export async function gpsLocallyPaused(id: string, at = Date.now()) {
  const state = await readGpsPause(id);
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  return (user?.id === id && user.gpsCollectionPaused === true) || state.paused || state.windows.some(window => at >= window.start && (window.end === undefined || at < window.end));
}
export async function saveGpsPause(id: string, paused: boolean, pending: boolean, at = Date.now()) {
  const state = await readGpsPause(id);
  if (paused && !state.paused) state.windows.push({ start: at });
  if (!paused && state.paused) {
    const open = [...state.windows].reverse().find(window => window.end === undefined);
    if (open) open.end = at;
  }
  state.paused = paused; state.pending = pending;
  state.windows = state.windows.filter(window => window.end === undefined || window.end >= Date.now() - 37 * 3600000);
  await AsyncStorage.setItem(key(id), JSON.stringify(state));
  const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
  if (user?.id === id) await AsyncStorage.setItem('user', JSON.stringify({ ...user, gpsCollectionPaused: paused }));
}
