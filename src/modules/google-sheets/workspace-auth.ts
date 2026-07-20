'use client';

import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import { GOOGLE_SHEETS_SCOPES } from '@/constants/google-sheets';
import firebaseAppletConfig from '../../../firebase-applet-config.json';

interface WorkspaceAuthState {
  accessToken: string | null;
  email: string | null;
  isSigningIn: boolean;
}

const memoryState: WorkspaceAuthState = {
  accessToken: null,
  email: null,
  isSigningIn: false,
};

let authInstance: Auth | null = null;
let authListenerBound = false;

function hasValidFirebaseConfig(): boolean {
  const cfg = firebaseAppletConfig as { apiKey?: string; authDomain?: string } | undefined;
  return Boolean(cfg?.apiKey && cfg?.authDomain);
}

function getWorkspaceAuth(): Auth {
  if (authInstance) return authInstance;
  if (!hasValidFirebaseConfig()) {
    throw new Error('Google Workspace client configuration is unavailable.');
  }

  const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseAppletConfig);
  authInstance = getAuth(app);

  if (!authListenerBound) {
    authListenerBound = true;
    onAuthStateChanged(authInstance, (user) => {
      if (!user && !memoryState.isSigningIn) {
        memoryState.accessToken = null;
        memoryState.email = null;
      }
    });
  }

  return authInstance;
}

/**
 * Initiates client-side Google Sign-In requesting ONLY the two least-privilege
 * Google Sheets and Drive file scopes. Caches the OAuth access token strictly in JS memory.
 */
export async function signInWorkspaceGoogle(): Promise<{
  email: string;
  accessToken: string;
}> {
  const auth = getWorkspaceAuth();
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_SHEETS_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent' });

  memoryState.isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const accessToken = credential?.accessToken;
    const email = result.user.email;

    if (!accessToken || !email) {
      throw new Error('Google did not return a valid access token or account email.');
    }

    memoryState.accessToken = accessToken;
    memoryState.email = email.toLowerCase();
    return { email: memoryState.email, accessToken };
  } finally {
    memoryState.isSigningIn = false;
  }
}

/**
 * Reads the short-lived Google Workspace access token cached exclusively in memory.
 */
export function getCachedWorkspaceAccessToken(): string | null {
  return memoryState.accessToken;
}

/**
 * Clears the in-memory Google access token (e.g. when a 401/expired token is detected).
 */
export function clearCachedWorkspaceAccessToken(): void {
  memoryState.accessToken = null;
}

/**
 * Signs out of the Google Workspace client session and clears all in-memory token state.
 */
export async function signOutWorkspaceGoogle(): Promise<void> {
  memoryState.accessToken = null;
  memoryState.email = null;
  if (!hasValidFirebaseConfig()) return;
  try {
    const auth = getWorkspaceAuth();
    await signOut(auth);
  } catch {
    // Best-effort client sign-out; server disconnect still proceeds
  }
}
