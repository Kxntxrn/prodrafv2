# QRdiwa — ระบบยืม-คืนพัสดุอุปกรณ์ด้วย QR Code

[![CI](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml/badge.svg)](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml)
[![Firebase Hosting](https://img.shields.io/badge/Live-qrcodeborrowdiwa.web.app-2d7a56?logo=firebase&logoColor=white)](https://qrcodeborrowdiwa.web.app)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)

เว็บแอปพลิเคชันสำหรับบริหารจัดการคลังพัสดุและยืม-คืนอุปกรณ์รายชิ้นด้วย **QR Code** พัฒนาด้วย React 19 + TypeScript + Vite เชื่อมต่อโดยตรงกับ **Firebase Authentication**, **Cloud Firestore** และโฮสต์บน **Firebase Hosting**

> **ใช้งานจริง (Production):** https://qrcodeborrowdiwa.web.app

---

## ฟีเจอร์หลัก

- **เข้าสู่ระบบด้วย Google & แยกสิทธิ์ด้วย Custom Claims** — ล็อกอินผ่าน Firebase Auth โดยสิทธิ์ผู้ดูแลระบบควบคุมผ่าน Custom Claim `admin: true` ทั้งฝั่งหน้าเว็บและ `firestore.rules`
- **สร้าง QR Code รายชิ้นอัตโนมัติ** — เมื่อแอดมินเพิ่มอุปกรณ์ใหม่ (เช่น จำนวน 5 ชิ้น) ระบบสร้างเอกสาร `units` พร้อม QR Code ประจำแต่ละชิ้นทันที (สูงสุด 100 ชิ้นต่อครั้ง) และมีปุ่มสั่งพิมพ์ป้าย QR แยกชิ้น
- **QR แบบ Deep-Link เข้าหน้ายืมตรงๆ** — รหัส QR เก็บ URL รูปแบบ `https://qrcodeborrowdiwa.web.app/#/items/<itemId>?unit=<unitId>` สแกนได้ทั้งจากกล้องมือถือปกติและตัวสแกนในเว็บ หากยังไม่ล็อกอินระบบจะจำลิงก์ปลายทางและพากลับมาหน้าอุปกรณ์ชิ้นนั้นทันทีหลังเข้าสู่ระบบ
- **ยืม-คืนอัตโนมัติลดภาระแอดมิน (Self-Service)** — ผู้ใช้สแกน QR เพื่อยืมหรือคืนอุปกรณ์ได้ทันทีผ่าน Firestore Transaction (หัก/คืนสต็อก, เปลี่ยนสถานะ unit, บันทึกใบยืม และบันทึก Audit Log แบบ non-blocking)
- **แดชบอร์ดผู้ดูแลระบบ (Admin Console)** — จัดการคลังสินค้า (เพิ่ม/แก้ไข/ลบพร้อมลบ `units` ย่อย), จัดการ Units & พิมพ์ QR, สแกน QR ผูกใบยืม, อัปเดตสถานะรายการยืม และดู Audit Logs 100 รายการล่าสุด
- **รองรับทั้งคอมและมือถือ** — ดีไซน์โทนขาว-เขียวพาสเทล มี Sidebar ด้านซ้ายบนหน้าจอใหญ่, แถบเมนูด้านล่าง (Bottom Tab Bar) บนมือถือ และ Popup แสดงสถานะหมุน/ติ๊กถูกระหว่างทำรายการ

---

## โฟลว์การทำงาน (QR & Auto Borrow/Return)

```mermaid
flowchart LR
  A["แอดมินเพิ่มอุปกรณ์ (จำนวน N ชิ้น)"] --> B["สร้าง N Units + QR URL อัตโนมัติ"]
  B --> C["พิมพ์ป้าย QR ติดอุปกรณ์แต่ละชิ้น"]
  C --> D["ผู้ใช้สแกน QR ด้วยกล้องมือถือ"]
  D --> E{"ล็อกอิน Google แล้ว?"}
  E -- ยัง --> F["ล็อกอิน Google แล้วเด้งกลับหน้าชิ้นเดิม"]
  E -- แล้ว --> G["หน้าอุปกรณ์ชิ้นนั้น (#/items/:id?unit=:unitId)"]
  F --> G
  G -- สถานะว่าง --> H["กดยืมทันที (Transaction หักสต็อก + unit=borrowed)"]
  G -- กำลังยืมโดยตัวเอง --> I["กดคืนทันที (Transaction คืนสต็อก + unit=available)"]
```

---

## เทคโนโลยีที่ใช้ (Tech Stack)

| ส่วนประกอบ          | เทคโนโลยี                                                                       |
| ------------------- | ------------------------------------------------------------------------------- |
| **Frontend**        | React 19, TypeScript 6, Vite 8, CSS Variables                                   |
| **QR Code**         | `qrcode` (สร้างและพิมพ์ป้าย QR), `jsqr` (สแกนผ่านกล้องแบบเรียลไทม์)             |
| **Auth & Database** | Firebase Authentication (Google), Cloud Firestore (Transactions & Batch Writes) |
| **Hosting**         | Firebase Hosting (`qrcodeborrowdiwa.web.app`)                                   |
| **Admin CLI**       | Node.js + `firebase-admin` (`backend/make-admin.js`)                            |
| **Quality & CI/CD** | ESLint 10, Prettier 3, GitHub Actions (`.github/workflows/ci.yml`)              |

---

## โครงสร้างโปรเจกต์

```text
prodrafv2/
├── .github/workflows/
│   └── ci.yml                  # CI: ESLint, Prettier, Build + Auto-deploy Firebase Hosting
├── backend/
│   ├── make-admin.js           # CLI ตั้ง/ถอนสิทธิ์ Admin Custom Claims ด้วย Firebase Admin SDK
│   └── package.json
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/         # Navbar (+ Sidebar/Bottom Nav), ItemModal, UnitsModal, QRCodeCard, QRScanner
│   │   ├── config/firebase.ts  # ตั้งค่า Firebase Client SDK
│   │   ├── lib/db.ts           # Firestore CRUD, Transactions (ยืม/คืน/สแกน), Batch Units, QR encode/decode
│   │   ├── pages/              # LoginPage, InventoryPage, ItemDetailPage, MyBorrowingsPage, AdminPage
│   │   ├── utils/              # router.ts (Hash + Query routing), format.ts
│   │   ├── App.tsx             # State หลัก, Action Status Popup, Route Guard
│   │   ├── App.css             # สไตล์เลย์เอาต์และคอมโพเนนต์
│   │   └── index.css           # Design Tokens (White + Soft Pastel Green)
│   ├── Dockerfile
│   ├── index.html
│   └── package.json
├── docker-compose.yml          # รัน dev server ผ่าน Docker (พอร์ต 5174 -> 5173)
├── eslint.config.js            # ESLint flat config (root + frontend + backend)
├── prettier.config.js          # กฎการจัดรูปแบบโค้ดทั้งโปรเจกต์
├── firebase.json               # ตั้งค่า Firestore Rules, Indexes และ Hosting (frontend/dist)
├── firestore.rules             # Cloud Firestore Security Rules
├── firestore.indexes.json      # Firestore Indexes
├── .firebaserc                 # โปรเจกต์ Firebase (qrcodeborrowdiwa)
└── .env.example                # ตัวอย่างตัวแปรสภาพแวดล้อมสำหรับ Admin CLI
```

---

## โครงสร้างฐานข้อมูล Cloud Firestore

| Collection / Path               | ข้อมูลที่เก็บ                                                                                                                                       | สิทธิ์ตาม `firestore.rules`                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}`                   | โปรไฟล์ผู้ใช้ (`firebaseUid`, `email`, `displayName`, `role`, `phone`, `department`)                                                                | อ่าน/แก้ไขได้เฉพาะเจ้าของหรือ Admin (ห้ามเปลี่ยน `role` เอง)                                                               |
| `items/{itemId}`                | ข้อมูลอุปกรณ์หลัก (`name`, `category`, `totalQuantity`, `availableQuantity`, `unit`, `location`, `status`)                                          | อ่าน: ทุกคนที่ล็อกอิน / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้ปรับเฉพาะ `availableQuantity` ระหว่างยืม-คืน             |
| `items/{itemId}/units/{unitId}` | อุปกรณ์รายชิ้น (`itemId`, `serial`, `status`, `location`, `notes`, `qrId`)                                                                          | อ่าน: ทุกคนที่ล็อกอิน / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้สลับเฉพาะ `available` ↔ `borrowed`                       |
| `borrowings/{id}`               | รายการยืม-คืน (`userId`, `firebaseUid`, `items[]` พร้อม `serialNumber`, `status`, `borrowDate`, `expectedReturnDate`, `actualReturnDate`, `reason`) | อ่าน: เจ้าของหรือ Admin / สร้าง: ผู้ใช้สร้างให้ตัวเอง (`pending`/`borrowed`) / อัปเดต: Admin หรือเจ้าของกดคืน (`returned`) |
| `auditLogs/{id}`                | ประวัติกิจกรรม (`action`, `details`, `performedBy`, `createdAt`)                                                                                    | อ่าน: Admin เท่านั้น / สร้าง: ผู้ใช้ที่ล็อกอิน (ห้ามแก้ไขหรือลบ)                                                           |

---

## การติดตั้งและรันในเครื่อง (Local Development)

ต้องมี **Node.js 22+** ติดตั้งในเครื่อง

```bash
# 1. ติดตั้ง dependencies (root สำหรับ lint/format และ frontend สำหรับตัวเว็บ)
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

### คำสั่งที่มีให้ใช้งาน

| คำสั่ง                            | การทำงาน                                                                 |
| --------------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`                     | เปิด Vite dev server ของ frontend                                        |
| `npm run lint`                    | ตรวจโค้ดด้วย ESLint ทั้งโปรเจกต์                                         |
| `npm run lint:fix`                | แก้ปัญหา ESLint อัตโนมัติ                                                |
| `npm run format`                  | จัดรูปแบบโค้ดทั้งโปรเจกต์ด้วย Prettier                                   |
| `npm run format:check`            | ตรวจสอบรูปแบบโค้ด (ใช้ใน CI)                                             |
| `npm --prefix frontend run build` | ตรวจ TypeScript (`tsc -b`) และสร้าง production build ที่ `frontend/dist` |

---

## การตั้งสิทธิ์ผู้ดูแลระบบ (Admin Custom Claims)

ระบบใช้ Firebase Custom Claims (`admin: true`) เป็นตัวกำหนดสิทธิ์แอดมินทั้งฝั่ง client และใน `firestore.rules`:

1. ดาวน์โหลดไฟล์ **Service Account JSON** จาก Firebase Console > Project Settings > Service accounts > Generate new private key
2. บันทึกไฟล์ไว้ที่รากโปรเจกต์เป็น `serviceAccountKey.json` _(ถูกตั้งไว้ใน `.gitignore` แล้ว ห้าม commit ขึ้น Git)_
3. ติดตั้ง dependencies ของ CLI และรันคำสั่งตั้งสิทธิ์:

```powershell
# ติดตั้งครั้งแรก
npm --prefix backend install

# ตั้งสิทธิ์แอดมิน (PowerShell)
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\serviceAccountKey.json"
npm --prefix backend run make-admin -- user@example.com

# หรือส่ง path ผ่าน flag --key โดยตรง
npm --prefix backend run make-admin -- user@example.com --key ".\serviceAccountKey.json"
```

ถอดสิทธิ์แอดมิน:

```powershell
npm --prefix backend run make-admin -- user@example.com --revoke
```

> หลังตั้งหรือถอดสิทธิ์ ผู้ใช้ต้อง **ออกจากระบบแล้วเข้าสู่ระบบใหม่** เพื่อให้ Firebase ID Token โหลด Custom Claim ล่าสุด

---

## การ Deploy และ CI/CD

### Deploy ด้วยตนเองผ่าน Firebase CLI

```bash
# 1. สร้าง production build
npm --prefix frontend run build

# 2. Deploy ทั้ง Firestore Rules และ Firebase Hosting
npx firebase-tools deploy --only firestore:rules,hosting --project qrcodeborrowdiwa
```

### CI & Auto-Deploy บน GitHub Actions

ไฟล์ [`.github/workflows/ci.yml`](.github/workflows/ci.yml) จะทำงานอัตโนมัติทุกครั้งที่มี `push` หรือ `pull_request` เข้าสาขา `main` / `master`:

1. ติดตั้ง dependencies (`npm ci` และ `npm --prefix frontend ci`)
2. ตรวจสอบคุณภาพโค้ด (`npm run lint` และ `npm run format:check`)
3. ตรวจ TypeScript และ build (`npm --prefix frontend run build`)
4. **Auto-deploy ขึ้น Firebase Hosting** (เฉพาะเมื่อ push ขึ้น `main` และมีการตั้งค่า GitHub Secret ชื่อ `FIREBASE_SERVICE_ACCOUNT_QRCODEBORROWDIWA` โดยนำเนื้อหา JSON จากไฟล์ Service Account ไปวางใน **Settings > Secrets and variables > Actions**; หากยังไม่ตั้งค่า Secret ขั้นตอนนี้จะถูกข้ามไปโดยไม่ทำให้ CI ล้มเหลว)
