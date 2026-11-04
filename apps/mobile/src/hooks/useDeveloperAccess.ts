import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import axios from 'axios';
import { getAuthToken } from '../services/TokenStorage';
import { applyDeveloperUser, getDeveloperAccess, getDeveloperGeneration, subscribeDeveloperAccess } from '../services/DeveloperAccessState';
const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://tracking-ih70.onrender.com';
export function useDeveloperAccess() {
  const allowed = useSyncExternalStore(subscribeDeveloperAccess, getDeveloperAccess, () => false);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const generation = getDeveloperGeneration();
      try {
        const token = await getAuthToken();
        if (!token) return;
        const response = await axios.get(`${API_URL}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 });
        if (active) applyDeveloperUser(response.data?.user || {}, generation);
      } catch { if (active) applyDeveloperUser({}, generation); }
    };
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; subscription.remove(); };
  }, []);
  return allowed;
}
