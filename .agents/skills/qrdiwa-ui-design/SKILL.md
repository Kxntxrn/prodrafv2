---
name: qrdiwa-ui-design
description: >-
  Enforces QRdiwa's iOS 26/27 Liquid Glass (Apple Sky Blue) design system,
  Option B top-nav desktop gallery, Mobile B2 2-column grid with floating
  glass dock, Profile menu popover logout, inline SVG icon kit, native dialog
  top-layer rules, and responsive layout standards. Use when creating, styling,
  editing, or redesigning UI components, pages, modals, tables, or CSS in
  frontend/src/.
---

# QRdiwa UI Design System

Follow this checklist whenever building or editing UI in `frontend/src/`.

## 1. Design Tokens (`frontend/src/index.css`)

- **Light Mode — Calm Neutral Minimal (Soft Tonal Layering):**
  - Neutral alabaster canvas: `--bg-base` (`#f5f5f7`, no radial mesh gradient on `body`)
  - Borderless tonal cards & surfaces: `--bg-surface` (`#ffffff`), `--bg-card` (`#ffffff`), `--bg-subtle` (`#ebebef`), `--bg-muted` (`#e9e9ee`)
  - Whisper hairlines & minimal shadow: `--border-color` (`rgba(24,24,27,0.07)`), `--glass-shadow`
  - Subtle blur (`--glass-blur`) reserved for sticky navbar, mobile floating dock, and popovers
  - Neutral ink: `--color-text-primary` (`#18181b`) / `--color-text-secondary` (`#52525b`) / `--color-text-muted` (`#71717a`)
- **Primary Graphite** so semantic status badges pop immediately:
  - Light: `--color-primary` (`#27272a`), `--btn-primary-bg` (`#27272a`), `--btn-primary-text` (`#ffffff`)
  - Dark: `--color-primary` (`#f4f4f5`), `--btn-primary-bg` (`#f4f4f5`), `--btn-primary-text` (`#18181b`)
  - Always pair `background: var(--btn-primary-bg)` with `color: var(--btn-primary-text)` for WCAG AAA contrast in both modes.
- **Crisp Semantic Tints** for status pills, alerts, and Admin KPI icons:
  - Available (`ว่าง`): `--color-success-dot` (`#16a34a`), `--color-success-bg`, `--color-success` (`#15803d`)
  - Out/Overdue (`หมด`): `--color-danger-dot` (`#ef4444`), `--color-danger-bg`, `--color-danger` (`#dc2626`)
  - Warning/Maintenance: `--color-warning-dot` (`#f59e0b`), `--color-warning-bg`, `--color-warning` (`#b45309`)
- Typography: Apple-feel stack (`-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Anuphan', system-ui, sans-serif`) and `.font-mono` (`Source Code Pro` with `tabular-nums`) for stock counts, serial numbers, IDs, dates, and keyboard shortcuts.
- **Dark Mode — Deep Graphite Tonal Layering (`:root[data-theme='dark']`):**
  - Default follows system (`system`), switchable via `Light / Dark / System` control inside the Profile Popover Menu (`frontend/src/utils/theme.ts`), with FOUC-prevention script in `frontend/index.html`.
  - Deep graphite canvas (`#0f0f11`), tonal cards (`#18181b`), recessed wells (`#232328`), light-graphite primary CTA (`#f4f4f5` with `#18181b` ink), and readable ink (`#f4f4f5` / `#a1a1aa` / `#71717a`).
  - **QR scan safety:** always keep QR code preview frames (`QRCodeCard`, print windows) on crisp `#ffffff` background in both light and dark modes.
- **Comfort Mode (`:root[data-comfort='on']`):**
  - Toggleable `โหมดอ่านง่าย` switch in the Profile Popover Menu (`frontend/src/utils/theme.ts`), persisted in `localStorage` (`qrdiwa_comfort_v1`) with FOUC init in `frontend/index.html`.
  - Uses near-opaque high-contrast surfaces, disables heavy blur, increases readable text size and tap targets, and pairs with low-stock amber cues (`.item-qty.low`) and subtle admin table zebra striping.
- Prefer CSS custom properties over hardcoded colors in `App.css` and components.

## 2. Layout & Navigation Architecture (Preserved)

- **Desktop (Option B — Vercel Top-Nav Gallery, `max-width: 1280px`):**
  - Sticky frosted glass top navigation bar (`<header className="navbar">`) — no left desktop sidebar.
  - Capsule pill nav (`คลังอุปกรณ์`, `ประวัติของฉัน`, `แดชบอร์ดแอดมิน` for admin only) on the left; glossy Sky Blue pill `สแกน QR ยืม-คืน` CTA, circular notification bell popover, and **Profile glass pill** on the right.
  - **Logout lives inside the Profile popover menu** (click once on Profile -> `แก้ไขโปรไฟล์` / `ออกจากระบบ`), never as a standalone header button.
  - Inventory renders an airy 3-column Liquid Glass gallery grid with floating `⌘K` pill search toolbar.
- **Mobile (Mobile B2, `<= 768px`):**
  - Compact frosted top bar (`QRdiwa` + Bell + Profile Avatar; no admin dot on regular users).
  - Horizontally scrollable single-line pill chips + **2-column compact Liquid Glass equipment grid** (`grid-template-columns: repeat(2, minmax(0, 1fr))`) with frosted corner status pill on thumbnails.
  - Floating Liquid Glass bottom dock (`.mobile-bottom-nav`): symmetric 3-column grid for regular users (`คลังอุปกรณ์` | elevated Sky Blue `สแกน QR` | `ประวัติของฉัน`) and 4-column grid for admins adding `แอดมิน`.

## 3. Icons, Status Indicators, Motion & Modals

- **Do not use raw emojis** anywhere in UI chrome, buttons, navigation tabs, modals, or status badges.
- Reuse `1.75px`-stroke inline SVG icons and `CategoryIllustration` from `frontend/src/components/Icons.tsx` (always `aria-hidden="true"`).
- Pair status pills (`.status-badge.available | maintenance | unavailable`) with `<span className="status-dot" aria-hidden="true" />`.
- Use semantic `<button type="button">` for clickable cards, list rows, brand marks, and back links — never `<div onClick>`.
- Build every modal with `frontend/src/components/ModalDialog.tsx` (native `<dialog>` + `showModal()`, `closedby`, `aria-labelledby`, `overscroll-behavior: contain`, `@starting-style` + `transition-behavior: allow-discrete`). Do NOT add `role="dialog"` or `aria-modal` to native modal `<dialog>`.
- Use `frontend/src/components/ConfirmModal.tsx` instead of `window.confirm()` or `window.prompt()`.
- Keep spring/spatial motion inside `@media (prefers-reduced-motion: no-preference)` and provide smooth short opacity fades under `prefers-reduced-motion: reduce`.

## 4. Verification

Before finishing UI changes, run from the repository root:

```powershell
npm.cmd run format
npm.cmd run format:check
npm.cmd run lint
npm.cmd test
npm.cmd run test:node
npm.cmd --prefix frontend run build
```

- All checks must exit with code `0`.
- Keep zero Vite chunk-size warnings and avoid adding new npm dependencies unless explicitly requested.
- Never commit or push automatically without user request.
