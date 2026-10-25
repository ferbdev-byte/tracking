import { useEffect } from 'react';
import { AppState, DeviceEventEmitter, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getAuthToken } from '../services/TokenStorage';
import { getPushAccount, notificationDestination, registerPushNotifications } from '../services/PushNotifications';

type Navigation = { navigate: (screen: string, params?: { slipId?: string; screen?: string }) => void };
export default function PushNotificationsBridge({ navigation }: { navigation: Navigation }) {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    let registering = false;
    const register = async (requestPermission: boolean) => {
      if (registering || !active) return;
      registering = true;
      try { await registerPushNotifications(requestPermission, () => active); }
      finally { registering = false; }
    };
    const open = async (response: Notifications.NotificationResponse | null) => {
      if (!response || !active) return;
      const account = await getPushAccount();
      if (!account || !active) return;
      const destination = notificationDestination(response.notification.request.content.data ?? {}, account.userId);
      if (destination && active && await getAuthToken() === account.token) navigation.navigate(destination.screen, destination.params);
      await Notifications.clearLastNotificationResponseAsync().catch(() => {});
    };
    void register(true);
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const received = Notifications.addNotificationReceivedListener(() => DeviceEventEmitter.emit('payroll-data-changed'));
    const tapped = Notifications.addNotificationResponseReceivedListener(response => { void open(response).catch(() => {}); });
    const tokenChanged = Notifications.addPushTokenListener(() => { void register(false); });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') { void register(false); DeviceEventEmitter.emit('payroll-data-changed'); }
    });
    return () => { active = false; received.remove(); tapped.remove(); tokenChanged.remove(); appState.remove(); };
  }, [navigation]);
  return null;
}
