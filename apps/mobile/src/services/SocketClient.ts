import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authEvents } from './SyncService';
import { getAuthToken } from './TokenStorage';

let socket: Socket | null = null;
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';

export const connectSocket = async () => {
  initSocketEvents();

  if (!API_URL) return;
  if (socket?.connected) return;

  const token = await getAuthToken();
  if (!token) return;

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
    console.log('[Socket] Connected to backend');
  });

  socket.on('disconnect', () => {
    console.log('[Socket] Disconnected from backend');
  });

  socket.on('connect_error', (err) => {
    console.warn('[Socket] Connection error:', err.message);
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
};

export const disconnectSocket = () => {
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

export const emitLocationUpdate = (latitude: number, longitude: number, accuracy: number, deviceTime: string) => {
  if (socket && socket.connected) {
    socket.emit('client_location_update', { latitude, longitude, accuracy, deviceTime });
  }
};
