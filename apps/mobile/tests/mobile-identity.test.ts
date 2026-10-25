/// <reference types="jest" />
jest.mock('firebase/app', () => ({ getApps: jest.fn(() => []), initializeApp: jest.fn(() => ({})) }));
jest.mock('firebase/auth', () => ({
  initializeAuth: jest.fn(() => ({ currentUser: null })), inMemoryPersistence: {},
  GoogleAuthProvider: { credential: jest.fn() }, signInWithCredential: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(), signInWithEmailAndPassword: jest.fn(),
  sendEmailVerification: jest.fn(), updateProfile: jest.fn(), signOut: jest.fn(),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn(), signOut: jest.fn() },
  isSuccessResponse: (value: { type: string }) => value.type === 'success',
}));
jest.mock('axios', () => ({ post: jest.fn() }));
jest.mock('../src/services/AccountSessions', () => ({ sessionDeviceLabel: () => 'Test device' }));
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { initializeAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import axios from 'axios';
import { loginWithEmail, loginWithGoogle, identityError } from '../src/services/MobileIdentity';
const post = axios.post as jest.Mock;
beforeAll(() => {
  process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'test-key';
  process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'test-project';
  process.env.EXPO_PUBLIC_FIREBASE_APP_ID = 'test-app';
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'test-client';
});
beforeEach(() => jest.clearAllMocks());
test('cancelling Google does not exchange a token or create an app session', async () => {
  (GoogleSignin.signIn as jest.Mock).mockResolvedValue({ type: 'cancelled' });
  expect(await loginWithGoogle()).toBeNull();
  expect(post).not.toHaveBeenCalled();
});
test('unverified email never reaches the backend exchange', async () => {
  const currentUser = { emailVerified: false, reload: jest.fn(), getIdToken: jest.fn() };
  (initializeAuth as jest.Mock).mockReturnValue({ currentUser });
  await expect(loginWithEmail(' new@example.com ', ' password ')).rejects.toThrow('xác minh');
  expect(signInWithEmailAndPassword).toHaveBeenCalledWith(expect.anything(), 'new@example.com', ' password ');
  expect(post).not.toHaveBeenCalled();
  currentUser.emailVerified = true;
  currentUser.getIdToken.mockResolvedValue('verified-token');
  post.mockResolvedValue({ data: { token: 'app-session', user: { role: 'USER' } } });
  await expect(loginWithEmail('new@example.com', 'password')).resolves.toEqual({ token: 'app-session', user: { role: 'USER' } });
  expect(post).toHaveBeenCalledWith(expect.stringContaining('/auth/mobile-identity'), { idToken: 'verified-token' }, expect.anything());
  expect(signOut).toHaveBeenCalled();
});
test('displays actionable server errors and hides SDK implementation errors', () => {
  expect(identityError({ response: { data: { error: 'Tài khoản đã bị khóa' } } })).toBe('Tài khoản đã bị khóa');
  expect(identityError({ code: 'unknown-sdk-code', message: 'private internal detail' })).not.toContain('private internal detail');
});
