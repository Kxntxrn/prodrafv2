---
name: qrdiwa-firebase-deploy
description: >-
  Safely deploys QRdiwa Firebase Hosting, Cloud Firestore rules/indexes, and
  manages admin Custom Claims via backend/make-admin.js. Use when asked to
  deploy to qrcodeborrowdiwa, update firestore.rules, update firebase.json
  headers, or grant/revoke admin privileges.
---

# QRdiwa Firebase Operations & Deploy

Production Firebase project: `qrcodeborrowdiwa` (`https://qrcodeborrowdiwa.web.app`).

## Important Safety Rules

- **Never** commit or expose `serviceAccountKey.json` or secrets.
- **Stop and ask the user for explicit confirmation** before deploying to production Hosting, overwriting `firestore.rules`, or revoking/granting admin claims.
- Do not remove security headers in `firebase.json` (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`). Keep `camera=(self)` so the in-app QR scanner works.

## Workflows

### 1. Deploy Frontend Hosting

1. Run the `qrdiwa-verify-and-ci` checks (must pass lint, format, test, and `npm --prefix frontend run build`).
2. Deploy only hosting (CI also does this automatically on push to `main` when `FIREBASE_SERVICE_ACCOUNT_QRCODEBORROWDIWA` is set):
   ```powershell
   npx firebase-tools deploy --only hosting --project qrcodeborrowdiwa
   ```

### 2. Deploy Firestore Rules & Indexes

1. Audit rule changes using the `qrdiwa-security-rules-audit` skill.
2. Deploy rules/indexes:
   ```powershell
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project qrcodeborrowdiwa
   ```

### 3. Manage Admin Custom Claims

Uses `backend/make-admin.js` (requires `serviceAccountKey.json` locally):

```powershell
npm --prefix backend run make-admin -- <args>
```

Check `backend/make-admin.js` before running to confirm exact CLI flags.
