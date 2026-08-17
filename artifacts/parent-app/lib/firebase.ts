/**
 * Firebase Realtime Database client.
 *
 * Configure by setting these EXPO_PUBLIC_ env vars (no secret exposure —
 * Firebase web-client keys are intentionally public):
 *   EXPO_PUBLIC_FIREBASE_API_KEY
 *   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN
 *   EXPO_PUBLIC_FIREBASE_DATABASE_URL
 *   EXPO_PUBLIC_FIREBASE_PROJECT_ID
 *   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET
 *   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
 *   EXPO_PUBLIC_FIREBASE_APP_ID
 *
 * Without these vars the app runs in demo mode with local mock data.
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  onValue,
  set,
  push,
  update,
  serverTimestamp,
  off,
  type Database,
  type Unsubscribe,
} from 'firebase/database';

const cfg = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured =
  Boolean(cfg.apiKey) && Boolean(cfg.databaseURL);

let _app: FirebaseApp | null = null;
let _db: Database | null = null;

function getApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;
  if (_app) return _app;
  _app = getApps().length === 0 ? initializeApp(cfg as any) : getApps()[0];
  return _app;
}

export function getDB(): Database | null {
  if (!isFirebaseConfigured) return null;
  const app = getApp();
  if (!app) return null;
  if (_db) return _db;
  _db = getDatabase(app);
  return _db;
}

export { ref, onValue, set, push, update, serverTimestamp, off };
export type { Unsubscribe };
