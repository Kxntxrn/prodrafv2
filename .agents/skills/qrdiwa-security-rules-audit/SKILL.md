---
name: qrdiwa-security-rules-audit
description: >-
  Audits changes against QRdiwa's 6-layer security model covering
  firestore.rules, borrower ownership locks, XSS/URL sanitization, CSV formula
  injection, OWASP/CSP headers, and App Check / Cloud Functions. Use when
  editing firestore.rules, frontend/src/lib/db.ts, frontend/src/utils/format.ts,
  firebase.json, QR print views, CSV export, or auth/admin code.
---

# QRdiwa 6-Layer Security Audit

Before approving or deploying changes touching auth, Firestore, QR printing, images, or CSV exports, verify all 6 layers remain intact:

1. **Auth & Admin Custom Claims**
   - Every Firestore request requires `email_verified == true`.
   - Admin access uses Firebase Custom Claims (`admin: true`) only — never trust a client-supplied role field.

2. **Borrower Ownership Lock (`units`)**
   - Borrowing writes `borrowedByUid` onto the unit document.
   - Users must not be able to return or mutate a unit currently borrowed by someone else (`firestore.rules` + `frontend/src/lib/db.ts`).

3. **Anti-Spoofing & Strict Schema (`firestore.rules`)**
   - Item quantities must remain `int` within allowed bounds (`0..1,000,000` and `1..100`).
   - Prevent spoofing `userId.role`, `firebaseUid`, or `approvedBy` on borrow records.
   - Restrict `auditLogs` actions for non-admin users.

4. **XSS, Image URL & CSV Sanitization**
   - Image URLs must only allow `https://` and `data:image/(jpeg|png|webp);base64,...` (block `javascript:`, `http://`, `data:text/html`, `data:image/svg+xml`) in both `frontend/src/utils/format.ts` and `firestore.rules`.
   - Escape dynamic strings with `escapeHtml()` in QR label print templates.
   - Guard CSV exports against formula injection (`=`, `+`, `-`, `@`) and keep UTF-8 BOM for Thai Excel compatibility.

5. **OWASP HTTP Headers & CSP (`firebase.json`)**
   - Preserve `Content-Security-Policy`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.

6. **App Check & Cloud Functions Readiness**
   - Keep optional `ReCaptchaV3Provider` support in `frontend/src/config/firebase.ts` gated by `VITE_RECAPTCHA_SITE_KEY`.
   - Keep `functions/index.js` (`borrowItem`, `returnItem`) aligned with client transaction logic in `frontend/src/lib/db.ts`.

## Validation

- Run `npm test` to confirm utility sanitization and router tests pass.
- Run `npm run lint` and `npm --prefix frontend run build`.
