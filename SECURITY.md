# Security Policy

## มาตรฐานความปลอดภัยของ QRdiwa (6 ชั้น)

1. **Authentication & Admin Claims** — บังคับ `email_verified == true` และควบคุมสิทธิ์ผู้ดูแลระบบผ่าน Firebase Custom Claims (`admin: true`) เท่านั้น (เมื่อถอนสิทธิ์ผ่าน `backend/make-admin.js --revoke` จะเพิกถอน refresh tokens ทันที)
2. **Borrower Ownership Lock** — ล็อก `borrowedByUid` บน `items/{itemId}/units/{unitId}` ป้องกันผู้ใช้คนอื่นกดคืนหรือแจ้งชำรุดแทนเจ้าของ
3. **Anti-Spoofing & Strict Schema** — บังคับชนิด/ขอบเขตข้อมูล, `items.size() == 1` ตอนสร้างใบยืม, รูปแบบวันที่ ISO-8601 และ delta สต็อกไม่เกิน ±100 ใน `firestore.rules`
4. **XSS, Image URL & CSV Sanitization** — อนุญาตเฉพาะ `https://` และ `data:image/(jpeg|png|webp);base64,...`, ใช้ `escapeHtml()` ในหน้าพิมพ์ป้าย QR และป้องกัน CSV formula injection
5. **OWASP HTTP Headers & CSP** — เปิดใช้งาน `Content-Security-Policy`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy` และ `Permissions-Policy` ใน `firebase.json`
6. **App Check & Cloud Functions** — รองรับ Firebase App Check (`VITE_RECAPTCHA_SITE_KEY`, `ENFORCE_APP_CHECK=true`) และมี Cloud Functions (`functions/index.js`) พร้อมย้าย transaction ขึ้นฝั่งเซิร์ฟเวอร์เมื่อเปิดแผน Blaze

## การรายงานช่องโหว่ (Reporting a Vulnerability)

หากพบช่องโหว่ด้านความปลอดภัย กรุณา **ไม่เปิด Public Issue** สำหรับรายละเอียดช่องโหว่ที่ยังไม่ได้รับการแก้ไข ให้ติดต่อผู้ดูแลโปรเจกต์โดยตรงผ่าน GitHub Private Vulnerability Reporting หรือช่องทางส่วนตัวของเจ้าของ repository

## แนวปฏิบัติสำหรับผู้พัฒนา

- ห้าม commit `serviceAccountKey.json`, `.env`, `.env.local` หรือ private keys ใดๆ
- หากแก้ไข `firestore.rules` ให้ทดสอบกับ Firebase Emulator และรัน `npm run test:node` ก่อน Deploy ขึ้น `qrcodeborrowdiwa`
