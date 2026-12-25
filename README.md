# QRdiwa — ระบบยืม-คืนพัสดุอุปกรณ์รายชิ้นด้วย QR Code

[![CI](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml/badge.svg)](https://github.com/Kxntxrn/prodrafv2/actions/workflows/ci.yml)
[![Firebase Hosting](https://img.shields.io/badge/Live-qrcodeborrowdiwa.web.app-27272a?logo=firebase&logoColor=white)](https://qrcodeborrowdiwa.web.app)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Vitest](https://img.shields.io/badge/Tests-Vitest-6e9f18?logo=vitest&logoColor=white)

เว็บแอปพลิเคชัน (รองรับ **PWA**) สำหรับบริหารจัดการคลังพัสดุและยืม-คืนอุปกรณ์รายชิ้นด้วย **QR Code** พัฒนาด้วย React 19 + TypeScript + Vite เชื่อมต่อโดยตรงกับ **Firebase Authentication**, **Cloud Firestore** และโฮสต์บน **Firebase Hosting** พร้อมระบบรักษาความปลอดภัยเต็มรูปแบบและ CI/CD อัตโนมัติ

> **ใช้งานจริง (Production):** https://qrcodeborrowdiwa.web.app

---

## ฟีเจอร์หลักทั้งหมด

### 1. ระบบ QR Code รายชิ้น, ตะกร้ายืม & ยืม-คืนอัตโนมัติ

- **สร้าง QR Code รายชิ้นอัตโนมัติ** — เมื่อแอดมินเพิ่มอุปกรณ์ใหม่ (เช่น จำนวน 5 ชิ้น) ระบบสร้างเอกสาร `units` พร้อม QR Code ประจำแต่ละชิ้นด้วย `writeBatch` ทันที (สูงสุด 100 ชิ้นต่อครั้ง) และมีปุ่มสร้างอัตโนมัติย้อนหลังสำหรับสินค้าเดิม
- **พิมพ์ป้าย QR ทั้งเดี่ยว, รายสินค้า และพิมพ์รวมหลายขนาด (Bulk Print A4)** — เลือกพิมพ์ป้าย QR เฉพาะชิ้น (`QRCodeCard.tsx`), รวมทุกชิ้นของสินค้าเดียวเป็นตาราง 3 คอลัมน์บนกระดาษ A4 (`UnitsModal.tsx`) หรือ **พิมพ์ป้าย QR รวมข้ามหลายสินค้า** กรองตามหมวดหมู่/สถานที่ และเลือกขนาดป้ายได้ 3 แบบ (**ใหญ่ 3 คอลัมน์ / กลาง 4 คอลัมน์ / จิ๋ว 5 คอลัมน์**) (`BulkQrPrintModal.tsx`)
- **QR แบบ Deep-Link เข้าหน้ายืมตรงๆ** — รหัส QR เก็บ URL `https://qrcodeborrowdiwa.web.app/#/items/<itemId>?unit=<unitId>` สแกนได้ทั้งจากกล้องมือถือปกติและ **ปุ่มสแกน QR ในแอป** บนแถบเมนูด้านบน (**Top-Nav**) ของเดสก์ท็อป และ **Floating Bottom Dock** บนมือถือ หากยังไม่ล็อกอินระบบจะจำลิงก์ปลายทางและพากลับมาหน้าอุปกรณ์ชิ้นนั้นทันทีหลังเข้าสู่ระบบ
- **ตะกร้ายืมหลายรายการในใบเดียว (Borrow Cart) & สแกนใส่ตะกร้าต่อเนื่อง** — เพิ่มอุปกรณ์เข้าตะกร้าได้ทันทีจากปุ่ม `ใส่ตะกร้า` บนการ์ดอุปกรณ์ หน้ารายละเอียด หรือโหมด **`สแกนใส่ตะกร้า`** ต่อเนื่องในตัวสแกน QR (พร้อมการสั่นแจ้งเตือน Haptic Feedback) แสดงแถบตะกร้าลอยด้านล่าง, ปุ่มเลือกวันคืนด่วน (`วันนี้` / `พรุ่งนี้` / `+3 วัน` / `+7 วัน`) และเหตุผลยืมด่วน โดยตอนกดยืนยันจะกรอกฟอร์มเดียวแล้วส่งเป็น Transaction แยกต่อชิ้นเพื่อให้ยังคงคืนแยกชิ้นได้และสอดคล้องกับ `firestore.rules`
- **ยืม-คืนอัตโนมัติ, คืนหลายรายการ & เลื่อนวันคืน (Self-Service)** — ยืมและคืนอุปกรณ์ได้ทันทีผ่าน Firestore Transaction (หัก/คืนสต็อก, ล็อกเจ้าของ `borrowedByUid`, เปลี่ยนสถานะ unit, สร้างใบยืม และบันทึก Audit Log แบบ non-blocking) รองรับ **เลือกคืนหลายรายการพร้อมกัน (Batch Return)**, ปุ่ม **`ยืมซ้ำ`** ในประวัติ และ **เลื่อนวันคืน** ด้วยตนเอง (สูงสุด 90 วัน)
- **ตรวจสภาพก่อนคืน (Return Condition Check)** — ตอนกดคืนสามารถเลือก **สภาพปกติ** หรือ **ชำรุด / ต้องซ่อม** พร้อมระบุอาการ หากแจ้งชำรุดระบบจะเปลี่ยนสถานะชิ้นนั้นเป็น `maintenance` อัตโนมัติและไม่คืนยอดกลับเข้าสต็อกพร้อมยืม

### 2. ประสบการณ์ผู้ใช้ (UX & PWA)

- **ดีไซน์ Calm Neutral Minimal (Soft Tonal Layering) + ฟอนต์ฟีล Apple (`SF Pro` / `Anuphan`)** — พื้นหลังขาวนวล `#f5f5f7` คู่การ์ดขาว `#ffffff` แยกชั้นด้วยเฉดสีนุ่มๆ ปุ่มหลักเทาแกรไฟต์ `#27272a` เพื่อให้สีสถานะ (`ว่าง` / `ใกล้หมด` / `หมด`) เด่นชัด พร้อม **Deep Graphite Dark Mode** (ค่าเริ่มต้นตามระบบ `system`) และ **โหมดอ่านง่าย (Comfort Mode)** สลับได้ใน Profile Popover Menu (คงพื้นหลัง QR เป็นสีขาวเพื่อให้สแกนติดเสมอ), **Option B Top-Nav** บนเดสก์ท็อป (`max-width: 1280px`), **Mobile B2 กริด 2 คอลัมน์** พร้อม **Floating Bottom Dock** และชุดไอคอน SVG เฉพาะตัว (`Icons.tsx`, ไม่ใช้อีโมจิ)
- **รองรับคลังสินค้าขนาดใหญ่ (200–300+ รายการ)** — แถบสรุป 3 ช่องประหยัดพื้นที่, ค้นหาได้ทั้งชื่อ/รายละเอียด/สถานที่ (รองรับคีย์ลัด `⌘K` / `Ctrl+K`), **ปักหมุดรายการโปรด (Favorites)** ขึ้นบนสุดอัตโนมัติ (เก็บใน `localStorage`), **กรองตามห้อง/สถานที่ (`location`)**, **จัดเรียง** (`ล่าสุด` / `พร้อมยืมมาก→น้อย` / `ใกล้หมด` / `ชื่อ ก–ฮ`), ปุ่มกรอง **พร้อมยืมเท่านั้น**, ชิปหมวดหมู่ภาษาไทย, สลับมุมมอง Grid/List, ปุ่ม **ล้างตัวกรองทั้งหมด** และแบ่งโหลดทีละ 24 รายการ
- **หน้ารายการยืมของฉัน (My Borrowings)** — แยกแท็บ **`กำลังยืมอยู่`** / **`ประวัติที่คืนแล้ว`** พร้อมป้ายนับถอยหลังวันคืนแบบเรียลไทม์ (`เกินกำหนด` / `ครบกำหนดวันนี้` / `เหลือ X วัน`), **เลือกคืนหลายรายการพร้อมกัน (Batch Return)**, ปุ่ม **`ยืมซ้ำ`** สำหรับรายการที่คืนแล้ว, ปุ่มเลื่อนวันคืน/คืนอุปกรณ์ และปุ่มทางลัดไปเลือกดูอุปกรณ์เมื่อไม่มีรายการ
- **รูปภาพอุปกรณ์ (Item Photo)** — อัปโหลดรูปจากมือถือ/คอม (ย่อขนาดอัตโนมัติไม่เกิน 480px JPEG ≤ 145KB ไม่ต้องเสียค่า Storage) หรือวางลิงก์ `https://`
- **โปรไฟล์ผู้ใช้** — แก้ไขชื่อที่แสดง เบอร์โทรศัพท์ และแผนก/สาขา ผ่าน Profile Popover เพื่อให้แอดมินติดต่อติดตามของได้ทันที
- **กระดิ่งแจ้งเตือน (Notification Bell) & Action Status Popup** — แจ้งเตือนรายการที่ใกล้ครบกำหนดคืนภายใน 24 ชม. หรือเกินกำหนดคืนของตัวเอง พร้อม Popup วงกลมหมุน/ติ๊กถูก และแบนเนอร์ Toast ด้านบนสไตล์ iOS บนมือถือ (ไม่บังแถบตะกร้าลอยด้านล่าง)
- **ความเสถียร, Offline & PWA เต็มรูปแบบ** — ใช้ Native `<dialog>` (`ModalDialog.tsx`, `ConfirmModal.tsx`) แทน `window.confirm/prompt`, มี `ErrorBoundary`, **Offline Banner**, และ **Service Worker** (`frontend/public/sw.js` แคช App Shell และไฟล์ Static อัตโนมัติ) พร้อมไอคอน `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`, `favicon.svg` และ `manifest.json`

### 3. แดชบอร์ดผู้ดูแลระบบ (Admin Console)

- **แท็บภาพรวม (Overview Dashboard)** — การ์ด KPI 4 ใบ, กราฟแท่ง SVG ย้อนหลัง 7 วัน, กราฟโดนัทสัดส่วนสต็อก, แผงอุปกรณ์ซ่อมบำรุง (`ซ่อมเสร็จ / คืนสต็อก`), รายการเกินกำหนดพร้อมปุ่ม **`ทวงคืน`** (คัดลอกข้อความ LINE) และรับคืน, Top 5 อุปกรณ์ที่ถูกยืมบ่อยสุด และกิจกรรมล่าสุด 5 รายการ
- **แท็บรายการยืม-คืน (Requests)** — ป้ายแดง **`เกินกำหนด X วัน`**, **ช่องค้นหา + กรองช่วงวันที่**, กรองสถานะ, ปุ่ม **`คัดลอกทวงของ`** (ข้อความภาษาไทยพร้อมส่ง LINE) และปุ่ม **Export CSV** (UTF-8 BOM + ป้องกัน CSV formula injection)
- **แท็บจัดการคลังอุปกรณ์ (Inventory)** — เพิ่ม/แก้ไข/ลบอุปกรณ์, **โหมดตรวจนับสต็อกด้วย QR Code (`StockAuditModal.tsx`)** เทียบของจริงกับระบบพร้อม Export รายงาน CSV, **โหมดแอดมินสแกนรับคืนต่อเนื่อง**, **Import CSV** (สูงสุด 100 แถว/ครั้ง), **Export CSV คลังอุปกรณ์ทั้งหมด** และ **พิมพ์ป้าย QR รวมหลายขนาด (`BulkQrPrintModal.tsx`)**
- **แท็บบันทึกประวัติ (Audit Logs)** — แสดงประวัติกิจกรรมล่าสุด 100 รายการเรียงตามเวลาพร้อมช่องค้นหาแบบเรียลไทม์

---

## โฟลว์การทำงาน (QR, Borrow Cart & Auto Borrow/Return)

```mermaid
flowchart LR
  A["แอดมินเพิ่มอุปกรณ์ หรือนำเข้า CSV"] --> B["Batch สร้าง N Units + QR URL อัตโนมัติ"]
  B --> C["พิมพ์ป้าย QR รายชิ้น หรือ Bulk Print A4"]
  C --> D["ผู้ใช้สแกน QR (กล้องมือถือ หรือตัวสแกนในแอป)"]
  D --> E{"เลือกโหมดการทำงาน"}
  E -- "สแกนใส่ตะกร้า" --> F["สะสมหลายรายการใน Borrow Cart"]
  E -- "เปิดหน้าอุปกรณ์" --> G{"ล็อกอิน Google แล้ว?"}
  G -- ยัง --> H["ล็อกอินแล้วเด้งกลับหน้าชิ้นเดิม"]
  H --> I["หน้าอุปกรณ์ (#/items/:id?unit=:unitId)"]
  G -- แล้ว --> I
  F --> J["เลือกวันคืนด่วน + ยืนยัน (Transaction แยกต่อชิ้น)"]
  I -- ว่าง --> J
  I -- ยืมโดยตัวเอง --> K{"จัดการรายการที่ยืมอยู่"}
  K -- เลื่อนวันคืน --> L["อัปเดต expectedReturnDate (สูงสุด 90 วัน)"]
  K -- คืนปกติ --> M["คืนสต็อก + unit=available"]
  K -- แจ้งชำรุด --> N["unit=maintenance (งดให้ยืมต่ออัตโนมัติ)"]
```

---

## ระบบความปลอดภัย (6 ชั้น)

ดูรายละเอียดนโยบายเพิ่มเติมได้ที่ [`SECURITY.md`](SECURITY.md)

| ชั้นป้องกัน                                   | รายละเอียดที่บังคับใช้จริง                                                                                                                                                                                                                                                             | ไฟล์ที่เกี่ยวข้อง                                                                                                                                                |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Authentication & Admin Claims**          | บังคับ `email_verified == true` สำหรับทุก request และคุมสิทธิ์แอดมินผ่าน Firebase Custom Claims (`admin: true`) เท่านั้น (ตอน `--revoke` จะสั่งยกเลิก refresh token เดิมด้วย)                                                                                                          | [firestore.rules](firestore.rules), [backend/make-admin.js](backend/make-admin.js)                                                                               |
| **2. Borrower Ownership Lock**                | บันทึก `borrowedByUid` ลง `units` ทุกครั้งที่ยืม — ผู้ใช้คนอื่นไม่สามารถกดคืนหรือแก้สถานะของที่คนอื่นยืมอยู่ได้                                                                                                                                                                        | [firestore.rules](firestore.rules), [frontend/src/lib/borrowings.ts](frontend/src/lib/borrowings.ts)                                                             |
| **3. Anti-Spoofing & Strict Schema**          | บังคับ `int` สำหรับจำนวนสินค้า (`0..1,000,000` และ `1..100`), ป้องกันปลอม `userId.role` / `firebaseUid` / `approvedBy` ตอนสร้างใบยืม, จำกัด action ของ `auditLogs` และมีชุดทดสอบ invariant อัตโนมัติ                                                                                   | [firestore.rules](firestore.rules), [tests/firestore-rules.test.js](tests/firestore-rules.test.js)                                                               |
| **4. XSS & Image URL Sanitization**           | อนุญาตเฉพาะ `https://` และ `data:image/(jpeg\|png\|webp);base64,...` (บล็อก `javascript:`, `http://`, `data:text/html`, `data:image/svg+xml`) ทั้งฝั่งเว็บและ rules + `escapeHtml()` ในหน้าพิมพ์ป้าย QR + ป้องกัน CSV formula injection                                                | [frontend/src/utils/format.ts](frontend/src/utils/format.ts), [firestore.rules](firestore.rules)                                                                 |
| **5. OWASP HTTP Headers & CSP**               | เปิดใช้งาน `Content-Security-Policy`, `Strict-Transport-Security (HSTS)`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` และ `Permissions-Policy: camera=(self), microphone=(), geolocation=()` | [firebase.json](firebase.json)                                                                                                                                   |
| **6. Bot Protection & Cloud Functions Ready** | รองรับ **Firebase App Check (`ReCaptchaV3Provider`)** ทันทีเมื่อใส่ `VITE_RECAPTCHA_SITE_KEY` และเตรียมโค้ด Cloud Functions (`borrowItem`, `returnItem`) พร้อมตัวตรวจ input และ unit tests สำหรับย้าย Transaction ขึ้นฝั่งเซิร์ฟเวอร์เมื่อเปิดแผน Blaze                                | [frontend/src/config/firebase.ts](frontend/src/config/firebase.ts), [functions/index.js](functions/index.js), [functions/validation.js](functions/validation.js) |

---

## เทคโนโลยีที่ใช้ (Tech Stack)

| ส่วนประกอบ                 | เทคโนโลยี                                                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Frontend**               | React 19, TypeScript 6, Vite 8, CSS Variables (Liquid Glass), PWA Manifest                                     |
| **QR Code**                | `qrcode` (สร้าง/พิมพ์ป้าย QR), `jsqr` (สแกนผ่านกล้องแบบเรียลไทม์)                                              |
| **Auth & Database**        | Firebase Authentication (Google), Cloud Firestore (Transactions & Batch Writes), Firebase App Check (optional) |
| **Hosting & Serverless**   | Firebase Hosting (`qrcodeborrowdiwa.web.app`), Firebase Cloud Functions v2 (`functions/`, optional Blaze)      |
| **Admin CLI**              | Node.js + `firebase-admin` (`backend/make-admin.js`)                                                           |
| **Quality, Tests & CI/CD** | Vitest 5, Node Test Runner (`node --test`), ESLint 10, Prettier 3, GitHub Actions (`.github/workflows/ci.yml`) |

---

## โครงสร้างโปรเจกต์

```text
prodrafv2/
├── .github/
│   ├── workflows/ci.yml             # CI: ESLint, Prettier, Vitest, Node tests, Syntax check, Build + Auto-deploy Hosting
│   ├── dependabot.yml               # อัปเดต dependencies อัตโนมัติรายสัปดาห์
│   └── pull_request_template.md     # เทมเพลตตรวจสอบก่อนเปิด PR
├── backend/
│   ├── make-admin.js                # CLI ตั้ง/ถอนสิทธิ์ Admin Custom Claims (พร้อม revoke refresh token)
│   └── package.json
├── functions/
│   ├── index.js                     # Cloud Functions v2 (borrowItem, returnItem) พร้อมใช้เมื่อเปิดแผน Blaze
│   ├── validation.js                # ตรวจสอบ input ฝั่งเซิร์ฟเวอร์สำหรับ Cloud Functions
│   ├── validation.test.js           # Node unit tests สำหรับ validation.js
│   └── package.json
├── tests/
│   └── firestore-rules.test.js      # Node invariant tests สำหรับ firestore.rules
├── frontend/
│   ├── public/
│   │   ├── favicon.svg              # โลโก้ QRdiwa สไตล์ Apple Sky Blue Liquid Glass
│   │   ├── icon-192.png             # ไอคอน PWA ขนาด 192×192
│   │   ├── icon-512.png             # ไอคอน PWA ขนาด 512×512
│   │   ├── apple-touch-icon.png     # ไอคอนหน้าจอโฮมสำหรับ iOS
│   │   └── manifest.json            # PWA Web App Manifest
│   ├── src/
│   │   ├── components/              # Navbar (+ Theme Switcher), ItemModal, UnitsModal, BulkQrPrintModal,
│   │   │                            # StockAuditModal, CartModal, ProfileModal, ReturnConditionModal,
│   │   │                            # ConfirmModal, ModalDialog, QRCodeCard, QRScanner, ErrorBoundary, Icons
│   │   ├── config/firebase.ts       # ตั้งค่า Firebase Auth, Firestore และ optional App Check
│   │   ├── lib/
│   │   │   ├── db.ts                # Barrel export รวมฟังก์ชัน Firestore ทั้งหมด
│   │   │   ├── types.ts             # TypeScript types กลางของโดเมนข้อมูล
│   │   │   ├── qr.ts / qr.test.ts   # สร้างและถอดรหัส QR Deep-Link + unit tests
│   │   │   ├── auditLogs.ts         # บันทึกและอ่าน Audit Logs
│   │   │   ├── users.ts             # โปรไฟล์ผู้ใช้
│   │   │   ├── items.ts             # CRUD อุปกรณ์และ batch import
│   │   │   ├── units.ts             # CRUD รายชิ้น (units) และเปลี่ยนสถานะซ่อมบำรุง
│   │   │   └── borrowings.ts        # Transaction ยืม-คืน, เลื่อนวันคืน และคำนวณประวัติ
│   │   ├── pages/
│   │   │   ├── LoginPage.tsx
│   │   │   ├── InventoryPage.tsx
│   │   │   ├── ItemDetailPage.tsx
│   │   │   ├── MyBorrowingsPage.tsx
│   │   │   ├── AdminPage.tsx
│   │   │   └── admin/               # AdminOverviewTab, AdminRequestsTab, AdminInventoryTab, AdminLogsTab
│   │   ├── utils/                   # router.ts, format.ts, cart.ts, favorites.ts, audit.ts, theme.ts,
│   │   │                            # borrowPresets.ts + unit tests (*.test.ts)
│   │   ├── App.tsx                  # State หลัก, Borrow Cart, Action Status Popup, Notifications, Route Guard
│   │   ├── App.css                  # สไตล์เลย์เอาต์ Top-Nav, Liquid Glass Cards และคอมโพเนนต์
│   │   └── index.css                # Design Tokens (Calm Neutral Minimal + Apple Typography)
│   ├── Dockerfile
│   ├── index.html
│   └── package.json
├── docker-compose.yml               # รัน dev server ผ่าน Docker (พอร์ต 5174 -> 5173)
├── eslint.config.js                 # ESLint flat config (root + frontend + backend + functions)
├── prettier.config.js               # กฎการจัดรูปแบบโค้ดทั้งโปรเจกต์
├── firebase.json                    # ตั้งค่า Firestore Rules, Indexes, Hosting + OWASP Security Headers/CSP
├── firestore.rules                  # Cloud Firestore Security Rules (Hardened)
├── firestore.indexes.json           # Firestore Indexes
├── SECURITY.md                      # นโยบายความปลอดภัยและช่องทางรายงานช่องโหว่
├── .firebaserc                      # โปรเจกต์ Firebase (qrcodeborrowdiwa)
└── .env.example                     # ตัวอย่างตัวแปรสภาพแวดล้อมสำหรับ Admin CLI
```

---

## โครงสร้างฐานข้อมูล Cloud Firestore

| Collection / Path               | ข้อมูลหลักที่เก็บ                                                                                                                                                             | สิทธิ์ตาม `firestore.rules`                                                                                                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users/{uid}`                   | `firebaseUid`, `email`, `displayName`, `role`, `phone`, `department`, `createdAt`, `updatedAt`                                                                                | อ่าน/แก้ไขเฉพาะเจ้าของหรือ Admin (ห้ามเปลี่ยน `role` เอง, ห้ามลบ)                                                                                                                                                |
| `items/{itemId}`                | `name`, `category`, `totalQuantity` (int), `availableQuantity` (int), `unit`, `description`, `location`, `imageUrl` (HTTPS / safe data URL ≤ 150KB), `status`                 | อ่าน: ผู้ใช้ที่ยืนยันอีเมลแล้ว / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้ปรับเฉพาะ `availableQuantity` ในช่วง `0..totalQuantity`                                                                               |
| `items/{itemId}/units/{unitId}` | `itemId`, `serial`, `status` (`available` \| `borrowed` \| `maintenance` \| `lost`), `borrowedByUid`, `location`, `notes`, `qrId`                                             | อ่าน: ผู้ใช้ที่ยืนยันอีเมลแล้ว / สร้าง-ลบ: Admin / อัปเดต: Admin หรือผู้ใช้ยืม (`available -> borrowed` พร้อมล็อก `borrowedByUid`) และเฉพาะเจ้าของคืน (`borrowed -> available \| maintenance`)                   |
| `borrowings/{id}`               | `userId` (map), `firebaseUid`, `items[]` (พร้อม `quantity` int `1..100`, `serialNumber`), `borrowDate`, `expectedReturnDate`, `actualReturnDate`, `reason`, `status`, `notes` | อ่าน: เจ้าของหรือ Admin / สร้าง: เฉพาะของตัวเอง (`items.size() == 1`, ห้ามปลอม role/approvedBy) / อัปเดต: Admin หรือเจ้าของเลื่อน `expectedReturnDate` (สูงสุด 90 วัน) หรือกดคืน (`returned` + `notes`) / ห้ามลบ |
| `auditLogs/{id}`                | `action`, `details`, `performedBy`, `createdAt`                                                                                                                               | อ่าน: Admin เท่านั้น / สร้าง: ผู้ใช้สร้างได้เฉพาะ action ที่อนุญาต (ห้ามปลอม admin action, ห้ามแก้ไขหรือลบ)                                                                                                      |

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

| คำสั่ง                            | การทำงาน                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run dev`                     | เปิด Vite dev server (`http://localhost:5173`)                                                         |
| `npm test`                        | รัน **Vitest Unit Tests** (`router`, `qr`, `format`, `cart`, `favorites`, `audit`, `theme`)            |
| `npm run test:node`               | รัน **Node & Rules Invariant Tests** (`functions/validation.test.js`, `tests/firestore-rules.test.js`) |
| `npm run lint`                    | ตรวจโค้ดด้วย ESLint ทั้งโปรเจกต์ (root, frontend, backend, functions)                                  |
| `npm run lint:fix`                | แก้ปัญหา ESLint อัตโนมัติ                                                                              |
| `npm run format`                  | จัดรูปแบบโค้ดทั้งโปรเจกต์ด้วย Prettier                                                                 |
| `npm run format:check`            | ตรวจสอบรูปแบบโค้ด (รันใน CI)                                                                           |
| `npm --prefix frontend run build` | ตรวจ TypeScript (`tsc -b`) และสร้าง production build ที่ `frontend/dist`                               |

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

# ถอดสิทธิ์แอดมิน (ยกเลิก refresh tokens เดิมให้อัตโนมัติ)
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
4. `npm run test:node` (Node & Firestore Rules Invariant Tests)
5. `node --check backend/make-admin.js && node --check functions/index.js`
6. `npm --prefix frontend run build` (พร้อม optional `VITE_RECAPTCHA_SITE_KEY` จาก GitHub Secrets)
7. **Auto-deploy ขึ้น Firebase Hosting** (เฉพาะเมื่อ push เข้า `main` และมีการตั้งค่า GitHub Secret ชื่อ `FIREBASE_SERVICE_ACCOUNT_QRCODEBORROWDIWA` โดยนำเนื้อหาไฟล์ `serviceAccountKey.json` ทั้งหมดไปวางใน **Settings > Secrets and variables > Actions**)

### 3. เปิดใช้ Firebase App Check (ตัวเลือกเสริม กันบอท)

1. เปิด **Firebase Console > Build > App Check** และลงทะเบียนเว็บแอปด้วย **reCAPTCHA v3**
2. ตั้งค่า environment variable `VITE_RECAPTCHA_SITE_KEY=<site-key>` (หรือใน GitHub Secrets) ก่อนรัน build

### 4. ย้าย Transaction ยืม-คืนขึ้น Cloud Functions (เมื่ออัปเกรดเป็นแผน Blaze)

โค้ดฟังก์ชันพร้อมใช้งานอยู่ที่ [`functions/index.js`](functions/index.js) (`borrowItem`, `returnItem` บน region `asia-southeast1`):

```bash
npm --prefix functions install
npx firebase-tools deploy --only functions --project qrcodeborrowdiwa
```

เมื่อ deploy เสร็จ สามารถสลับหน้าเว็บไปเรียก `httpsCallable(functions, 'borrowItem' / 'returnItem')` และปิดสิทธิ์ non-admin write บน `items` / `units` ใน `firestore.rules` เพื่อความปลอดภัยฝั่งเซิร์ฟเวอร์ 100%
