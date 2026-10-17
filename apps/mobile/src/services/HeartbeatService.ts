import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';
import { getAuthToken } from './TokenStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
const HEARTBEAT_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

let heartbeatTimer: NodeJS.Timeout | null = null;
let isHeartbeatRunning = false;

const getAuthHeaders = async (): Promise<{ headers: Record<string, string> } | null> => {
  const token = await getAuthToken();
  if (!token) return null;
  return { headers: { Authorization: `Bearer ${token}`, 'ngrok-skip-browser-warning': 'true' } };
};

const sendHeartbeat = async () => {
  try {
    const authConfig = await getAuthHeaders();
    if (!authConfig) return;

    // Fire and forget, no queuing
    await axios.post(`${API_URL}/api/v1/tracking/heartbeat`, {}, authConfig);
    console.log('[HeartbeatService] Heartbeat sent successfully');
  } catch (error: any) {
    // If request fails (offline, 500, etc.), drop it. 
    // Heartbeat is ephemeral, we don't replay old heartbeats.
    console.log('[HeartbeatService] Heartbeat failed to send:', error?.message);
  }
};

export const startHeartbeatService = () => {
  if (isHeartbeatRunning) return;
  isHeartbeatRunning = true;
  
  console.log('[HeartbeatService] Starting heartbeat timer (Best Effort)');
  // Send one immediately
  sendHeartbeat();
  
  // Set interval
  heartbeatTimer = setInterval(() => {
    sendHeartbeat();
  }, HEARTBEAT_INTERVAL_MS);
};

export const stopHeartbeatService = () => {
  if (!isHeartbeatRunning) return;
  
  console.log('[HeartbeatService] Stopping heartbeat timer');
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  isHeartbeatRunning = false;
};

// Listen to app state changes. Even though setInterval might freeze in background on iOS,
// we can at least try to send a heartbeat when it transitions.
AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
  if (isHeartbeatRunning && nextAppState === 'active') {
    // We came back to foreground, trigger an immediate heartbeat to refresh status
    sendHeartbeat();
  }
});
