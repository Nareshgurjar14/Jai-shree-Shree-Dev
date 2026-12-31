import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export function createGoogleProvider(loginHint?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(loginHint ? { login_hint: loginHint } : {}),
  });
  return provider;
}

export const googleProvider = createGoogleProvider();

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    phoneNumber?: string | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      phoneNumber: auth.currentUser?.phoneNumber,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatReadableError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('Quota exceeded')) {
        return `Daily Firestore quota exceeded. Quota resets at midnight Pacific. View project: https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIREBASE_DATABASE_ID}/data?openUpgradeDialog=true`;
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return `Permission denied on ${parsed.path || 'database'}. Please check your account role or sign in again.`;
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing login.';
  }
  if (raw.includes('auth/cancelled-popup-request')) {
    return 'Sign-in was cancelled because another popup was opened. Please try again.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Popup blocked by browser. Please allow popups for this site and try again.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Mobile OTP sign-in is not enabled yet in Firebase Console. Please enable Phone under Authentication → Sign-in method.';
  }
  if (raw.includes('auth/billing-not-enabled')) {
    return 'SMS OTP requires Firebase Phone Auth billing or test phone numbers configured in Firebase Console (Authentication → Sign-in method → Phone).';
  }
  if (raw.includes('auth/invalid-phone-number')) {
    return 'Please enter a valid mobile number (10 digits for India +91, or full number with country code).';
  }
  if (raw.includes('auth/invalid-verification-code')) {
    return 'The 6-digit OTP entered is incorrect. Please check and try again.';
  }
  if (raw.includes('auth/code-expired')) {
    return 'This OTP has expired. Please tap Resend OTP to get a new code.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many OTP attempts. Please wait a few minutes and try again.';
  }
  if (raw.includes('auth/captcha-check-failed') || raw.includes('auth/invalid-app-credential')) {
    return 'Security verification (reCAPTCHA) failed. Please refresh and ensure this domain is authorized in Firebase Authentication.';
  }
  if (raw.includes('auth/quota-exceeded')) {
    return 'Daily SMS OTP quota exceeded. Please try again later.';
  }
  return raw;
}

let connectionTested = false;
export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}
