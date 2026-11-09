import { initializeApp, getApps } from 'firebase/app';
import {
  initializeAuth, inMemoryPersistence, GoogleAuthProvider, signInWithCredential,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendEmailVerification, updateProfile, signOut,
} from 'firebase/auth';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import axios from 'axios';
import { sessionDeviceLabel } from './AccountSessions';

const API_URL = process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL !== 'undefined'
  ? process.env.EXPO_PUBLIC_API_URL : 'https://tracking-ih70.onrender.com';
let auth: ReturnType<typeof initializeAuth> | undefined;
function identityAuth() {
  if (auth) return auth;
  const apiKey = process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.EXPO_PUBLIC_FIREBASE_APP_ID;
  if (!apiKey || !projectId || !appId) throw new Error('Đăng nhập mới chưa được cấu hình trên bản cài này.');
  const app = getApps().find(item => item.name === 'mobile-identity') || initializeApp({
    apiKey, projectId, appId, authDomain: `${projectId}.firebaseapp.com`,
  }, 'mobile-identity');
  // The app session stays in SecureStore; Firebase credentials live only during sign-in.
  auth = initializeAuth(app, { persistence: inMemoryPersistence });
  return auth;
}

export async function registerWithEmail(email: string, password: string, fullName: string) {
  const user = (await createUserWithEmailAndPassword(identityAuth(), email.trim(), password)).user;
  await updateProfile(user, { displayName: fullName.trim() });
  await sendEmailVerification(user);
}
export async function resendVerification() {
  const user = identityAuth().currentUser;
  if (!user) throw new Error('Vui lòng đăng nhập bằng email để gửi lại xác minh.');
  await sendEmailVerification(user);
}
async function exchange() {
  const current = identityAuth().currentUser;
  if (!current) throw new Error('Vui lòng đăng nhập lại.');
  await current.reload();
  if (!current.emailVerified) throw new Error('Vui lòng mở email và xác minh tài khoản trước khi đăng nhập.');
  const idToken = await current.getIdToken(true);
  const { data } = await axios.post(`${API_URL}/api/v1/auth/mobile-identity`, { idToken }, { timeout: 90000, headers: { 'X-Device-Label': sessionDeviceLabel() } });
  await signOut(identityAuth());
  return data;
}
export async function loginWithEmail(email: string, password: string) {
  await signInWithEmailAndPassword(identityAuth(), email.trim(), password);
  return exchange();
}
export async function loginWithGoogle() {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new Error('Đăng nhập Google chưa được cấu hình trên bản cài này.');
  GoogleSignin.configure({ webClientId });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (!isSuccessResponse(result)) return null;
  if (!result.data.idToken) throw new Error('Google chưa trả về thông tin xác thực.');
  try {
    await signInWithCredential(identityAuth(), GoogleAuthProvider.credential(result.data.idToken));
    return await exchange();
  } finally {
    await GoogleSignin.signOut().catch(() => {});
  }
}
export function identityError(error: any) {
  if (error?.response?.data?.error) return error.response.data.error as string;
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'Email đã đăng ký. Hãy đăng nhập bằng email đã đăng ký.',
    'auth/invalid-email': 'Email chưa đúng định dạng.',
    'auth/weak-password': 'Mật khẩu chưa đủ mạnh. Hãy dùng ít nhất 8 ký tự.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không chính xác.',
    'auth/too-many-requests': 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.',
    'auth/network-request-failed': 'Không có kết nối. Vui lòng kiểm tra mạng.',
    'auth/operation-not-allowed': 'Phương thức đăng nhập này chưa được bật. Vui lòng liên hệ IT.',
  };
  return messages[error?.code] || (error?.code ? 'Không thể đăng nhập. Vui lòng thử lại.' : error?.message) || 'Không thể hoàn tất thao tác.';
}
