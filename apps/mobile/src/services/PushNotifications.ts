import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getAuthToken } from './TokenStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined' ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
const REGISTRATION_KEY = 'fieldpulse_push_registration';
export type PushAccount = { token: string; userId: string };

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

export async function getPushAccount(): Promise<PushAccount | null> {
  const token = await getAuthToken();
  try {
    const user = JSON.parse(await AsyncStorage.getItem('user') || 'null');
    return token && typeof user?.id === 'string' ? { token, userId: user.id } : null;
  } catch { return null; }
}

async function updateToken(account: PushAccount, pushToken: string, method: 'POST' | 'DELETE') {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), method === 'DELETE' ? 2000 : 8000);
  try {
    const response = await fetch(`${API_URL}/api/v1/auth/me/push-token`, { method, headers: { Authorization: `Bearer ${account.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pushToken }), signal: controller.signal });
    return response.ok;
  } finally { clearTimeout(timeout); }
}

export async function registerPushNotifications(requestPermission: boolean, isActive: () => boolean = () => true): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const account = await getPushAccount();
  if (!account || !isActive()) return false;
  const stillCurrent = async () => isActive() && await getAuthToken() === account.token;
  try {
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Thông báo FieldPulse', importance: Notifications.AndroidImportance.HIGH, lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE, lightColor: '#FF986A' });
    let permissions = await Notifications.getPermissionsAsync();
    if (requestPermission && permissions.status === 'undetermined' && permissions.canAskAgain && await stillCurrent()) permissions = await Notifications.requestPermissionsAsync();
    if (permissions.status !== 'granted' || !await stillCurrent()) return false;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return false;
    const { data: pushToken } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!await stillCurrent()) return false;
    if (!await updateToken(account, pushToken, 'POST')) return false;
    if (!await stillCurrent()) { await updateToken(account, pushToken, 'DELETE').catch(() => false); return false; }
    await AsyncStorage.setItem(REGISTRATION_KEY, JSON.stringify({ userId: account.userId, pushToken }));
    return true;
  } catch { return false; }
}

/** MS-091: the device's real notification permission ('unknown' on web or when the OS cannot be read). */
export async function readPushPermission(): Promise<'on' | 'off' | 'unknown'> {
  if (Platform.OS === 'web') return 'unknown';
  try { return (await Notifications.getPermissionsAsync()).status === 'granted' ? 'on' : 'off'; }
  catch { return 'unknown'; }
}

export async function unregisterPushNotifications(previousAccount?: PushAccount) {
  try {
    const account = previousAccount || await getPushAccount();
    const registration = JSON.parse(await AsyncStorage.getItem(REGISTRATION_KEY) || 'null');
    if (account && registration?.userId === account.userId && typeof registration.pushToken === 'string') await updateToken(account, registration.pushToken, 'DELETE').catch(() => false);
  } catch { /* Logout still clears local state when offline. */ }
  await AsyncStorage.removeItem(REGISTRATION_KEY).catch(() => {});
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
  const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  for (const item of scheduled) if (item.content.data?.type === 'PRIVACY_RESUME') await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
  await Notifications.clearLastNotificationResponseAsync().catch(() => {});
}

export function notificationDestination(data: Record<string, unknown>, userId: string): { screen: string; params?: Record<string, any> } | null {
  if (data.userId !== userId) return null;
  if (data.type === 'PRIVACY_RESUME') return { screen: 'MainTabs', params: { screen: 'TrackingTab' } };
  const detail = typeof data.slipId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.slipId);
  if (data.type === 'SALARY_SLIP') return detail ? { screen: 'SalaryDetail', params: { slipId: data.slipId as string } } : { screen: 'SalaryList' };
  if (data.type === 'SALARY_ADVANCE') {
    const id = typeof data.salaryAdvanceId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.salaryAdvanceId) ? data.salaryAdvanceId : null;
    return { screen: 'SalaryList', params: { tab: 'advance', ...(id ? { advanceId: id } : {}) } };
  }
  if (data.type === 'PAYROLL') return detail ? { screen: 'PayrollDetail', params: { slipId: data.slipId as string } } : { screen: 'PayrollList' };
  if (data.type === 'TASK_ASSIGNED') return { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'mine' } } };
  if (data.type === 'TASK_DONE') return { screen: 'MainTabs', params: { screen: 'TasksTab', params: { view: 'assigned' } } };
  if (data.type === 'LEAVE_DECISION') return { screen: 'LeaveScreen', params: { tab: 'mine' } };
  // Kế toán, đợt 5: a reminder opens the missing receipts, or the accountant's Kế toán hub (debts, statement lines)
  // Biến động ACB (07/11/2026): the keeper's reminder of movements waiting for a press opens Biến động ACB itself
  if (data.type === 'ACCOUNTING_REMINDER') return data.kind === 'MISSING_DOCUMENT' ? { screen: 'Documents' } : data.kind === 'BANK_FEED' ? { screen: 'BankFeed' } : { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
  // B116: the owner's accounting notices (a record to review; money moved, with "LỆCH ngân hàng" when the bank disagrees)
  if (data.type === 'ACCOUNTING_REVIEW' || data.type === 'ACCOUNTING_CASH') return { screen: 'MainTabs', params: { screen: 'FinanceTab' } };
  // Chụp hóa đơn (B116 GĐ1): "Vừa chi X đ" opens the camera for that very ACB line
  if (data.type === 'ACCOUNTING_BANK_OUT') {
    const lineId = typeof data.lineId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.lineId) ? data.lineId : null;
    const amount = typeof data.amount === 'string' && /^\d{1,12}$/.test(data.amount) ? data.amount : null;
    return { screen: 'ReceiptCapture', params: { ...(lineId ? { lineId } : {}), ...(lineId && amount ? { amount } : {}) } };
  }
  return null;
}
