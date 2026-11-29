# QRdiwa — ระบบยืม-คืนพัสดุอุปกรณ์รายชิ้นด้วย QR Code

[![CI](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml/badge.svg)](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml)
[![Firebase Hosting](https://img.shields.io/badge/Live-qrcodeborrowdiwa.web.app-2d7a56?logo=firebase&logoColor=white)](https://qrcodeborrowdiwa.web.app)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Tests-Vitest-6e9f18?logo=vitest&logoColor=white)

เว็บแอปพลิเคชัน (รองรับ **PWA**) สำหรับบริหารจัดการคลังพัสดุและยืม-คืนอุปกรณ์รายชิ้นด้วย **QR Code** พัฒนาด้วย React 19 + TypeScript + Vite เชื่อมต่อโดยตรงกับ **Firebase Authentication**, **Cloud Firestore** และโฮสต์บน **Firebase Hosting** พร้อมระบบรักษาความปลอดภัยเต็มรูปแบบและ CI/CD อัตโนมัติ

> **ใช้งานจริง (Production):** https://qrcodeborrowdiwa.web.app

---

## ฟีเจอร์หลักทั้งหมด

### 1. ระบบ QR Code รายชิ้น & ยืม-คืนอัตโนมัติ

- **สร้าง QR Code รายชิ้นอัตโนมัติ** — เมื่อแอดมินเพิ่มอุปกรณ์ใหม่ (เช่น จำนวน 5 ชิ้น) ระบบสร้างเอกสาร `units` พร้อม QR Code ประจำแต่ละชิ้นด้วย `writeBatch` ทันที (สูงสุด 100 ชิ้นต่อครั้ง) และมีปุ่มสร้างอัตโนมัติย้อนหลังสำหรับสินค้าเดิม
- **พิมพ์ป้าย QR ทั้งเดี่ยวและรวมหน้าเดียว (Batch Print A4)** — สั่งพิมพ์ป้าย QR ทุกชิ้นของสินค้านั้นเรียงเป็นตาราง 3 คอลัมน์บนกระดาษ A4 ในคลิกเดียว
- **QR แบบ Deep-Link เข้าหน้ายืมตรงๆ** — รหัส QR เก็บ URL `https://qrcodeborrowdiwa.web.app/#/items/<itemId>?unit=<unitId>` สแกนได้ทั้งจากกล้องมือถือปกติและ **ปุ่มสแกน QR ในแอป** (ใช้งานได้ทุกคนทั้งบน Sidebar และกลาง Bottom Bar มือถือ) หากยังไม่ล็อกอินระบบจะจำลิงก์ปลายทางและพากลับมาหน้าอุปกรณ์ชิ้นนั้นทันทีหลังเข้าสู่ระบบ
- **ยืม-คืนอัตโนมัติ (Self-Service)** — ยืมและคืนอุปกรณ์ได้ทันทีผ่าน Firestore Transaction (หัก/คืนสต็อก, ล็อกเจ้าของ `borrowedByUid`, เปลี่ยนสถานะ unit, สร้างใบยืม และบันทึก Audit Log แบบ non-blocking)
- **ตรวจสภาพก่อนคืน (Return Condition Check)** — ตอนกดคืนสามารถเลือก **สภาพปกติ** หรือ **ชำรุด / ต้องซ่อม** พร้อมระบุอาการ หากแจ้งชำรุดระบบจะเปลี่ยนสถานะชิ้นนั้นเป็น `maintenance` อัตโนมัติและไม่คืนยอดกลับเข้าสต็อกพร้อมยืม

### 2. ประสบการณ์ผู้ใช้ (UX & PWA)

- **ดีไซน์โทนขาว-เขียวพาสเทล (Doct.-inspired)** — รองรับทั้งหน้าจอคอม (Sidebar ด้านซ้าย) และมือถือ (แถบด้านบนแสดงโลโก้ + กระดิ่งแจ้งเตือน + รูปโปรไฟล์ Google + ปุ่มออก, เมนูด้านล่างแบบ Bottom Tab Bar)
- **รองรับคลังสินค้าขนาดใหญ่ (200–300+ รายการ)** — แถบสรุป 3 ช่องแนวนอนประหยัดพื้นที่, ค้นหาได้ทั้งชื่อ/รายละเอียด/สถานที่, ปุ่มกรอง **พร้อมยืมเท่านั้น** + กรองตามหมวดหมู่ภาษาไทย และแบ่งโหลดทีละ 24 รายการ
- **รูปภาพอุปกรณ์ (Item Photo)** — อัปโหลดรูปจากมือถือ/คอม (ย่อขนาดอัตโนมัติไม่เกิน 480px JPEG ≤ 145KB ไม่ต้องเสียค่า Storage) หรือวางลิงก์ `https://`
- **โปรไฟล์ผู้ใช้** — คลิกที่รูปโปรไฟล์มุมขวาบนเพื่อกรอกชื่อที่แสดง เบอร์โทรศัพท์ และแผนก/สาขา เพื่อให้แอดมินติดต่อติดตามของได้ทันที
- **กระดิ่งแจ้งเตือน (Notification Bell)** — แจ้งเตือนรายการที่ใกล้ครบกำหนดคืนภายใน 24 ชม. หรือเกินกำหนดคืนของตัวเอง
- **Action Status Popup** — Popup วงกลมหมุนระหว่างบันทึกข้อมูล และเปลี่ยนเป็นวงกลมติ๊กถูก ✓ อัตโนมัติเมื่อทำรายการสำเร็จ
- **PWA + โลโก้ QRdiwa** — มี `manifest.json`, ไอคอน SVG ของ QRdiwa และ Open Graph meta tags กด "เพิ่มลงหน้าจอโฮม" บน iOS/Android เปิดใช้งานเต็มจอได้

### 3. แดชบอร์ดผู้ดูแลระบบ (Admin Console)

- **แท็บภาพรวม (Overview Dashboard)** — การ์ดสรุป 4 สีพาสเทล (อุปกรณ์ทั้งหมด / กำลังยืม / เกินกำหนดคืน / คืนแล้ว), รายการเกินกำหนดที่ต้องติดตามพร้อมเบอร์โทร/แผนกและปุ่มรับคืน, Top 5 อุปกรณ์ที่ถูกยืมบ่อยสุด และกิจกรรมล่าสุด 5 รายการ
- **แท็บรายการยืม-คืน** — คำนวณและแสดงป้ายแดง **`เกินกำหนด X วัน`** อัตโนมัติ, กรองสถานะ (`ทั้งหมด / กำลังยืม / เกินกำหนด / คืนแล้ว`) และปุ่ม **Export CSV** (รองรับภาษาไทยใน Excel ด้วย UTF-8 BOM และป้องกัน CSV formula injection)
- **แท็บจัดการคลังอุปกรณ์** — เพิ่ม/แก้ไข/ลบอุปกรณ์ (ลบ `units` ย่อยทั้งหมดพร้อมกันด้วย `writeBatch`), จัดการ Units & พิมพ์ QR และสแกน QR ผูกใบยืม
- **แท็บบันทึกประวัติ (Audit Logs)** — แสดงประวัติกิจกรรมล่าสุด 100 รายการเรียงตามเวลา

---

## โฟลว์การทำงาน (QR & Auto Borrow/Return)

```mermaid
flowchart LR
  A["แอดมินเพิ่มอุปกรณ์ (จำนวน N ชิ้น)"] --> B["Batch สร้าง N Units + QR URL อัตโนมัติ"]
  B --> C["พิมพ์ป้าย QR รวมแผ่น A4 ติดแต่ละชิ้น"]
  C --> D["ผู้ใช้สแกน QR (กล้องมือถือ หรือปุ่มสแกนในเว็บ)"]
  D --> E{"ล็อกอิน Google แล้ว?"}
  E -- ยัง --> F["ล็อกอิน Google แล้วเด้งกลับหน้าชิ้นเดิม"]
  E -- แล้ว --> G["หน้าอุปกรณ์ชิ้นนั้น (#/items/:id?unit=:unitId)"]
  F --> G
  G -- ว่าง --> H["กดยืมทันที (Transaction: หักสต็อก + ล็อก borrowedByUid)"]
  G -- ยืมโดยตัวเอง --> I["ตรวจสภาพก่อนคืน (ปกติ / ชำรุด)"]
  I -- ปกติ --> J["คืนสต็อก + unit=available"]
  I -- ชำรุด --> K["unit=maintenance (งดให้ยืมต่ออัตโนมัติ)"]
```

---

## ระบบความปลอดภัย (6 ชั้น)

| ชั้นป้องกัน                                   | รายละเอียดที่บังคับใช้จริง                                                                                                                                                                                                                                                             | ไฟล์ที่เกี่ยวข้อง                                                                                            |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| **1. Authentication & Admin Claims**          | บังคับ `email_verified == true` สำหรับทุก request และคุมสิทธิ์แอดมินผ่าน Firebase Custom Claims (`admin: true`) เท่านั้น                                                                                                                                                               | [firestore.rules](firestore.rules), [backend/make-admin.js](backend/make-admin.js)                           |
| **2. Borrower Ownership Lock**                | บันทึก `borrowedByUid` ลง `units` ทุกครั้งที่ยืม — ผู้ใช้คนอื่นไม่สามารถกดคืนหรือแก้สถานะของที่คนอื่นยืมอยู่ได้                                                                                                                                                                        | [firestore.rules](firestore.rules), [frontend/src/lib/db.ts](frontend/src/lib/db.ts)                         |
| **3. Anti-Spoofing & Strict Schema**          | บังคับ `int` สำหรับจำนวนสินค้า (`0..1,000,000` และ `1..100`), ป้องกันปลอม `userId.role` / `firebaseUid` / `approvedBy` ตอนสร้างใบยืม และจำกัด action ของ `auditLogs` สำหรับผู้ใช้ทั่วไป                                                                                                | [firestore.rules](firestore.rules)                                                                           |
| **4. XSS & Image URL Sanitization**           | อนุญาตเฉพาะ `https://` และ `data:image/(jpeg\|png\|webp);base64,...` (บล็อก `javascript:`, `http://`, `data:text/html`, `data:image/svg+xml`) ทั้งฝั่งเว็บและ rules + `escapeHtml()` ในหน้าพิมพ์ป้าย QR + ป้องกัน CSV formula injection                                                | [frontend/src/utils/format.ts](frontend/src/utils/format.ts), [firestore.rules](firestore.rules)             |
| **5. OWASP HTTP Headers & CSP**               | เปิดใช้งาน `Content-Security-Policy`, `Strict-Transport-Security (HSTS)`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` และ `Permissions-Policy: camera=(self), microphone=(), geolocation=()` | [firebase.json](firebase.json)                                                                               |
| **6. Bot Protection & Cloud Functions Ready** | รองรับ **Firebase App Check (`ReCaptchaV3Provider`)** ทันทีเมื่อใส่ `VITE_RECAPTCHA_SITE_KEY` และเตรียมโค้ด Cloud Functions (`borrowItem`, `returnItem`) สำหรับย้าย Transaction ขึ้นฝั่งเซิร์ฟเวอร์เมื่อเปิดแผน Blaze                                                                  | [frontend/src/config/firebase.ts](frontend/src/config/firebase.ts), [functions/index.js](functions/index.js) |

---

## เทคโนโลยีที่ใช้ (Tech Stack)

| ส่วนประกอบ                 | เทคโนโลยี                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Frontend**               | React 19, TypeScript 6, Vite 8, CSS Variables, PWA Manifest                                                    |
| **QR Code**                | `qrcode` (สร้าง/พิมพ์ป้าย QR), `jsqr` (สแกนผ่านกล้องแบบเรียลไทม์)                                              |
| **Auth & Database**        | Firebase Authentication (Google), Cloud Firestore (Transactions & Batch Writes), Firebase App Check (optional) |
| **Hosting & Serverless**   | Firebase Hosting (`qrcodeborrowdiwa.web.app`), Firebase Cloud Functions v2 (`functions/`, optional Blaze)      |
| **Admin CLI**              | Node.js + `firebase-admin` (`backend/make-admin.js`)                                                           |
| **Quality, Tests & CI/CD** | Vitest 5, ESLint 10, Prettier 3, GitHub Actions (`.github/workflows/ci.yml`)                                   |

---

## โครงสร้างโปรเจกต์

```text
prodrafv2/
├── .github/workflows/
│   └── ci.yml                       # CI: ESLint, Prettier, Vitest, Build + Auto-deploy Firebase Hosting
├── backend/
│   ├── make-admin.js                # CLI ตั้ง/ถอนสิทธิ์ Admin Custom Claims ด้วย Firebase Admin SDK
│   └── package.json
├── functions/
│   ├── index.js                     # Cloud Functions v2 (borrowItem, returnItem) พร้อมใช้เมื่อเปิดแผน Blaze
│   └── package.json
├── frontend/
│   ├── public/
│   │   ├── favicon.svg              # โลโก้ QRdiwa สีเขียวพาสเทล
│   │   └── manifest.json            # PWA Web App Manifest
│   ├── src/
│   │   ├── components/              # Navbar (+ Sidebar/Bottom Nav/Notif), ItemModal, UnitsModal,
│   │   │                            # ProfileModal, ReturnConditionModal, QRCodeCard, QRScanner
│   │   ├── config/firebase.ts       # ตั้งค่า Firebase Auth, Firestore และ optional App Check
│   │   ├── lib/db.ts                # Firestore CRUD, Transactions, Batch Units, QR URL encode/decode
│   │   ├── pages/                   # LoginPage, InventoryPage, ItemDetailPage, MyBorrowingsPage, AdminPage
│   │   ├── utils/                   # router.ts, format.ts + unit tests (*.test.ts)
│   │   ├── App.tsx                  # State หลัก, Action Status Popup, Notifications, Route Guard
│   │   ├── App.css                  # สไตล์เลย์เอาต์และคอมโพเนนต์
│   │   └── index.css                # Design Tokens (White + Soft Pastel Green)
│   ├── Dockerfile
│   ├── index.html
│   └── package.json
├── docker-compose.yml               # รัน dev server ผ่าน Docker (พอร์ต 5174 -> 5173)
├── eslint.config.js                 # ESLint flat config (root + frontend + backend + functions)
├── prettier.config.js               # กฎการจัดรูปแบบโค้ดทั้งโปรเจกต์
├── firebase.json                    # ตั้งค่า Firestore Rules, Indexes, Hosting + OWASP Security Headers/CSP
├── firestore.rules                  # Cloud Firestore Security Rules (Hardened)
├── firestore.indexes.json           # Firestore Indexes
├── .firebaserc                      # โปรเจกต์ Firebase (qrcodeborrowdiwa)
└── .env.example                     # ตัวอย่างตัวแปรสภาพแวดล้อมสำหรับ Admin CLI
```

---

## โครงสร้างฐานข้อมูล Cloud Firestore

| Collection / Path               | ข้อมูลหลักที่เก็บ                                                                                                                                                             | สิทธิ์ตาม `firestore.rules`                                                                                                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}`                   | `firebaseUid`, `email`, `displayName`, `role`, `phone`, `department`, `createdAt`, `updatedAt`                                                                                | อ่าน/แก้ไขเฉพาะเจ้าของหรือ Admin (ห้ามเปลี่ยน `role` เอง, ห้ามลบ)                                                                                                                              |
| `items/{itemId}`                | `name`, `category`, `totalQuantity` (int), `availableQuantity` (int), `unit`, `description`, `location`, `imageUrl` (HTTPS / safe data URL ≤ 150KB), `status`                 | อ่าน: ผู้ใช้ที่ยืนยันอีเมลแล้ว / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้ปรับเฉพาะ `availableQuantity` ในช่วง `0..totalQuantity`                                                             |
| `items/{itemId}/units/{unitId}` | `itemId`, `serial`, `status` (`available` \| `borrowed` \| `maintenance` \| `lost`), `borrowedByUid`, `location`, `notes`, `qrId`                                             | อ่าน: ผู้ใช้ที่ยืนยันอีเมลแล้ว / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้ยืม (`available -> borrowed` พร้อมล็อก `borrowedByUid`) และเฉพาะเจ้าของคืน (`borrowed -> available \| maintenance`) |
| `borrowings/{id}`               | `userId` (map), `firebaseUid`, `items[]` (พร้อม `quantity` int `1..100`, `serialNumber`), `borrowDate`, `expectedReturnDate`, `actualReturnDate`, `reason`, `status`, `notes` | อ่าน: เจ้าของหรือ Admin / สร้าง: เฉพาะของตัวเอง (ห้ามปลอม role/approvedBy) / อัปเดต: Admin หรือเจ้าของกดคืน (`returned` + `notes`) / ห้ามลบ                                                    |
| `auditLogs/{id}`                | `action`, `details`, `performedBy`, `createdAt`                                                                                                                               | อ่าน: Admin เท่านั้น / สร้าง: ผู้ใช้สร้างได้เฉพาะ action ที่อนุญาต (ห้ามปลอม admin action, ห้ามแก้ไขหรือลบ)                                                                                    |

---

## การติดตั้ง รัน และทดสอบในเครื่อง

ต้องมี **Node.js 22+** ติดตั้งในเครื่อง

```bash
# 1. ติดตั้ง dependencies
npm install
npm --prefix frontend install

# 2. รันเว็บโหมดพัฒนา (http://localhost:5173)
npm run dev
```

หรือรันผ่าน Docker:

```bash
docker compose up --build
# เปิดใช้งานที่ http://localhost:5174
```

### คำสั่งทั้งหมด

| คำสั่ง                            | การทำงาน                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`                     | เปิด Vite dev server (`http://localhost:5173`)                                       |
| `npm test`                        | รัน **Vitest Unit Tests** (router, QR deep-link, overdue, XSS/imageUrl sanitization) |
| `npm run lint`                    | ตรวจโค้ดด้วย ESLint ทั้งโปรเจกต์ (root, frontend, backend, functions)                |
| `npm run lint:fix`                | แก้ปัญหา ESLint อัตโนมัติ                                                            |
| `npm run format`                  | จัดรูปแบบโค้ดทั้งโปรเจกต์ด้วย Prettier                                               |
| `npm run format:check`            | ตรวจสอบรูปแบบโค้ด (รันใน CI)                                                         |
| `npm --prefix frontend run build` | ตรวจ TypeScript (`tsc -b`) และสร้าง production build ที่ `frontend/dist`             |

---

## การตั้งสิทธิ์ผู้ดูแลระบบ (Admin Custom Claims)

1. ดาวน์โหลดไฟล์ **Service Account JSON** จาก Firebase Console > Project Settings > Service accounts > Generate new private key
2. บันทึกไฟล์ไว้ที่รากโปรเจกต์เป็น `serviceAccountKey.json` _(ถูกกันไว้ใน `.gitignore` แล้ว ห้าม commit ขึ้น Git)_
3. ติดตั้ง dependencies ของ CLI และรันคำสั่ง:

```powershell
# ติดตั้งครั้งแรก
npm --prefix backend install

# ตั้งสิทธิ์แอดมิน (PowerShell)
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\serviceAccountKey.json"
npm --prefix backend run make-admin -- user@example.com

# หรือส่ง path ผ่าน flag --key โดยตรง
npm --prefix backend run make-admin -- user@example.com --key ".\serviceAccountKey.json"

# ถอดสิทธิ์แอดมิน
npm --prefix backend run make-admin -- user@example.com --revoke
```

> หลังตั้งหรือถอดสิทธิ์ ผู้ใช้ต้อง **ออกจากระบบแล้วเข้าสู่ระบบใหม่** เพื่อให้ Firebase ID Token โหลด Custom Claim ล่าสุด

---

## การ Deploy, CI/CD และตัวเลือกเสริม (App Check / Cloud Functions)

### 1. Deploy ด้วยตนเองผ่าน Firebase CLI

```bash
npm --prefix frontend run build
npx firebase-tools deploy --only firestore:rules,hosting --project qrcodeborrowdiwa
```

### 2. CI & Auto-Deploy บน GitHub Actions

ไฟล์ [`.github/workflows/ci.yml`](.github/workflows/ci.yml) จะทำงานอัตโนมัติทุกครั้งที่มี `push` หรือ `pull_request` เข้า `main` / `master`:

1. `npm ci` และ `npm --prefix frontend ci`
2. `npm run lint` (ESLint) และ `npm run format:check` (Prettier)
3. `npm test` (Vitest Unit Tests)
4. `npm --prefix frontend run build` (TypeScript + Vite Build)
5. **Auto-deploy ขึ้น Firebase Hosting** (เฉพาะเมื่อ push เข้า `main` และมีการตั้งค่า GitHub Secret ชื่อ `FIREBASE_SERVICE_ACCOUNT_QRCODEBORROWDIWA` โดยนำเนื้อหาไฟล์ `serviceAccountKey.json` ทั้งหมดไปวางใน **Settings > Secrets and variables > Actions**)

### 3. เปิดใช้ Firebase App Check (ตัวเลือกเสริม กันบอท)

1. เปิด **Firebase Console > Build > App Check** และลงทะเบียนเว็บแอปด้วย **reCAPTCHA v3**
2. ตั้งค่า environment variable `VITE_RECAPTCHA_SITE_KEY=<site-key>` ก่อนรัน build

### 4. ย้าย Transaction ยืม-คืนขึ้น Cloud Functions (เมื่ออัปเกรดเป็นแผน Blaze)

โค้ดฟังก์ชันพร้อมใช้งานอยู่ที่ [`functions/index.js`](functions/index.js) (`borrowItem`, `returnItem` บน region `asia-southeast1`):

```bash
npm --prefix functions install
npx firebase-tools deploy --only functions --project qrcodeborrowdiwa
```

เมื่อ deploy เสร็จ สามารถสลับหน้าเว็บไปเรียก `httpsCallable(functions, 'borrowItem' / 'returnItem')` และปิดสิทธิ์ non-admin write บน `items` / `units` ใน `firestore.rules` เพื่อความปลอดภัยฝั่งเซิร์ฟเวอร์ 100%
