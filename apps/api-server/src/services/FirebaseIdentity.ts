import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export async function verifyFirebaseIdentity(idToken: string) {
  const projectId = process.env.FIREBASE_AUTH_PROJECT_ID;
  if (!projectId) throw new Error('IDENTITY_NOT_CONFIGURED');
  const app = getApps().find(item => item.name === 'mobile-identity')
    || initializeApp({ projectId }, 'mobile-identity');
  const identity = await getAuth(app).verifyIdToken(idToken);
  if (!identity.email_verified || !identity.email
    || !['password', 'google.com'].includes(identity.firebase.sign_in_provider)) {
    throw new Error('VERIFIED_EMAIL_REQUIRED');
  }
  return { uid: identity.uid, email: identity.email.toLowerCase(),
    fullName: typeof identity.name === 'string' ? identity.name.slice(0, 100) : null };
}
