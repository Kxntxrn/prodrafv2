import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCdyEYHG_cbOed_5GSpku9At98-4mSqTG8',
  authDomain: 'qrcodeborrowdiwa.firebaseapp.com',
  projectId: 'qrcodeborrowdiwa',
  storageBucket: 'qrcodeborrowdiwa.firebasestorage.app',
  messagingSenderId: '889751326787',
  appId: '1:889751326787:web:2601cc18b05c9084fe04f6',
  measurementId: 'G-69DZBETXGL',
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

export { signInWithPopup, signOut };
