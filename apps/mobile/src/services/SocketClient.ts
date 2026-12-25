import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authEvents } from './SyncService';
import { getAuthToken } from './TokenStorage';
import { canCollectLocation } from './ShiftPrivacy';
import { noteLiveViewer, shouldAnswerViewer, keepLiveFix } from './LiveViewer';

let socket: Socket | null = null;
let connecting: Promise<void> | null = null;
let connectionGeneration = 0;
let lastDisconnectReason: string | null = null;
let lastDisconnectAt: string | null = null;
let lastConnectedAt: string | null = null;
export const getSocketDiagnostic = () => ({ connected: socket?.connected === true,
  reconnecting: socket?.active === true && !socket.connected,
  lastDisconnectReason, lastDisconnectAt, lastConnectedAt });
export const getSocketConnected = () => socket?.connected === true;
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

export const connectSocket = async () => {
  initSocketEvents();

  if (!API_URL) return;
  if (socket) {
    if (!socket.connected && !socket.active) socket.connect();
    return;
  }
  if (connecting) return connecting;
  const generation = connectionGeneration;
  const pending = (async () => {
    const token = await getAuthToken();
    if (!token || generation !== connectionGeneration) return;

    socket = io(API_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      extraHeaders: {
        'ngrok-skip-browser-warning': '69420',
        'Bypass-Tunnel-Reminder': 'true'
      }
    });

    socket.on('connect', () => {
      lastConnectedAt = new Date().toISOString();
      console.log('[Socket] Connected to backend');
    });

    socket.on('disconnect', (reason) => {
      const known = ['io server disconnect', 'io client disconnect', 'ping timeout', 'transport close', 'transport error', 'parse error', 'forced close'];
      lastDisconnectReason = known.includes(reason) ? reason : 'unknown';
      lastDisconnectAt = new Date().toISOString();
      console.log('[Socket] Disconnected from backend:', lastDisconnectReason);
    });

    socket.on('connect_error', (err) => {
      console.warn('[Socket] Connection error:', err.message);
    });

    // B239: an admin opened this employee's page. Only speeds up tracking that is already running; a phone standing still
    // gets no new fix (2 m distance filter), so answer with where it is now and the viewer does not read silence as lost signal.
    socket.on('live_viewer', async (payload: { ttlMs?: number; everyMs?: number }) => {
      if (!noteLiveViewer(payload?.ttlMs, payload?.everyMs)) return; // a rhythm the app does not know: nothing changes
      if (!shouldAnswerViewer()) return; // pages re-send every 20 s: answer at most once per 30 s, so 5 tabs cost no more GPS
      try {
        const { isBackgroundTrackingRunning } = await import('./BackgroundTasks');
        if (!await isBackgroundTrackingRunning()) return;
        const Location = await import('expo-location');
        const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (!keepLiveFix({ latitude: fix.coords.latitude, longitude: fix.coords.longitude, accuracy: fix.coords.accuracy ?? 50, time: fix.timestamp })) return;
        await emitLocationUpdate(fix.coords.latitude, fix.coords.longitude, fix.coords.accuracy ?? 50, new Date(fix.timestamp).toISOString(), fix.coords.speed, fix.coords.heading);
      } catch {}
    });

    socket.on('force_logout', async (payload: { userId: string }) => {
      try {
        const userData = await AsyncStorage.getItem('user');
        if (userData) {
          const user = JSON.parse(userData);
          if (user.id === payload.userId) {
            console.log('[Socket] Received force_logout from server for this user');
            const { logout } = await import('./SyncService');
            await logout();
          }
        }
      } catch (e) {}
    });
  })();
  connecting = pending;
  try { await pending; }
  finally { if (connecting === pending) connecting = null; }

};

export const disconnectSocket = () => {
  connectionGeneration++;
  connecting = null;
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

// Automatically disconnect when unauthorized
let isInitialized = false;

export const initSocketEvents = () => {
  if (isInitialized) return;
  authEvents.on('unauthorized', () => {
    disconnectSocket();
  });
  isInitialized = true;
};

export const emitLocationUpdate = async (latitude: number, longitude: number, accuracy: number, deviceTime: string, speed?: number | null, heading?: number | null) => {
  if (!await canCollectLocation(Date.parse(deviceTime))) return;
  if (socket && socket.connected) {
    socket.emit('client_location_update', { latitude, longitude, accuracy, deviceTime, speed, heading });
  }
};
