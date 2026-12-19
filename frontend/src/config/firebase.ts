import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCdyEYHG_cbOed_5GSpku9At98-4mSqTG8',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'qrcodeborrowdiwa.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'qrcodeborrowdiwa',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'qrcodeborrowdiwa.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '889751326787',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:889751326787:web:2601cc18b05c9084fe04f6',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-69DZBETXGL',
};

const app = initializeApp(firebaseConfig);

// Optional Firebase App Check — auto-enables when VITE_RECAPTCHA_SITE_KEY is configured.
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY as string | undefined;
if (recaptchaSiteKey && typeof window !== 'undefined') {
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(recaptchaSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Optional local Firebase Emulators for development/testing.
const globalForEmulators = globalThis as typeof globalThis & {
  __QRDIWA_EMULATORS_CONNECTED__?: boolean;
};
if (
  import.meta.env.DEV &&
  import.meta.env.VITE_USE_EMULATORS === 'true' &&
  !globalForEmulators.__QRDIWA_EMULATORS_CONNECTED__
) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  globalForEmulators.__QRDIWA_EMULATORS_CONNECTED__ = true;
}

export { signInWithPopup, signOut };
