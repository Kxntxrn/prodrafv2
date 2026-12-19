---
name: qrdiwa-ui-design
description: >-
  Enforces QRdiwa's Monochrome Workspace (Light Mode) design system, Option B
  top-nav desktop gallery, Mobile B2 2-column grid, Profile menu popover logout,
  inline SVG icon kit, native dialog top-layer rules, and responsive layout
  standards. Use when creating, styling, editing, or redesigning UI components,
  pages, modals, tables, or CSS in frontend/src/.
---

# QRdiwa UI Design System

Follow this checklist whenever building or editing UI in `frontend/src/`.

## 1. Design Tokens (`frontend/src/index.css`)

- **Light Mode only**, pure monochrome White / Black / Gray (`DESIGN.md`):
  - Canvas: `--bg-base` (`#fafafa`)
  - Surfaces/Cards/Header: `--bg-surface` (`#ffffff`)
  - Subtle fills/pills: `--bg-subtle` (`#f4f4f5`)
  - Hairline borders: `--border-color` (`#e4e4e7`) / `--border-strong` (`#d4d4d8`)
  - Ink: `--color-text-primary` (`#09090b`) / `--color-text-secondary` (`#52525b`) / `--color-text-muted` (`#6f6f78`)
- **Primary monochrome black** for primary buttons, active filter chips, brand mark, and QR scan CTAs:
  - `--color-primary` (`#18181b`), hover `--color-primary-hover` (`#27272a`)
- **Semantic colors strictly limited to tiny status dots, quiet availability pills, and alerts**:
  - Available (`ว่าง`): `--color-success-dot` (`#10b981`), `--color-success-bg` (`#ecfdf5`), `--color-success` (`#065f46`)
  - Out/Overdue (`หมด`): `--color-danger-dot` (`#ef4444`), `--color-danger-bg` (`#fef2f2`), `--color-danger` (`#991b1b`)
  - Warning/Maintenance: `--color-warning-dot` (`#f59e0b`), `--color-warning-bg` (`#fffbeb`), `--color-warning` (`#92400e`)
- Typography: `IBM Plex Sans Thai` for UI copy and `.font-mono` (`Source Code Pro` with `tabular-nums`) for stock counts, serial numbers, IDs, dates, and keyboard shortcuts.
- Prefer CSS custom properties over hardcoded hex colors in `App.css` and components.

## 2. Layout & Navigation Architecture

- **Desktop (Option B — Vercel Top-Nav Gallery, `max-width: 1280px`):**
  - Sticky minimal top navigation bar (`<header className="navbar">`) — no left desktop sidebar.
  - Horizontal nav links (`คลังอุปกรณ์`, `ประวัติของฉัน`, `แดชบอร์ดแอดมิน` for admin only) on the left; primary black `สแกน QR ยืม-คืน` CTA, notification bell popover, and **Profile menu pill** on the right.
  - **Logout lives inside the Profile popover menu** (click once on Profile -> `แก้ไขโปรไฟล์` / `ออกจากระบบ`), never as a standalone header button.
  - Inventory renders an airy 3-column gallery grid with elevated `⌘K` search toolbar and structured `#fafafa` card footers.
- **Mobile (Mobile B2, `<= 768px`):**
  - Compact top bar (`QRdiwa` + Bell + Profile Avatar; no admin dot on regular users).
  - Horizontally scrollable single-line filter chips + **2-column compact equipment grid** (`grid-template-columns: repeat(2, minmax(0, 1fr))`) with corner status pill on thumbnails.
  - Bottom navigation bar (`.mobile-bottom-nav`): symmetric 3-column grid for regular users (`คลังอุปกรณ์` | elevated black `สแกน QR` | `ประวัติของฉัน`) and 4-column grid for admins adding `แอดมิน`.

## 3. Icons, Status Indicators & Modals

- **Do not use raw emojis** anywhere in UI chrome, buttons, navigation tabs, modals, or status badges.
- Reuse `1.75px`-stroke inline SVG icons and `CategoryIllustration` from `frontend/src/components/Icons.tsx` (always `aria-hidden="true"`).
- Pair status pills (`.status-badge.available | maintenance | unavailable`) with `<span className="status-dot" aria-hidden="true" />`.
- Use semantic `<button type="button">` for clickable cards, list rows, brand marks, and back links — never `<div onClick>`.
- Build every modal with `frontend/src/components/ModalDialog.tsx` (native `<dialog>` + `showModal()`, `closedby`, `aria-labelledby`, `overscroll-behavior: contain`, `@starting-style` + `transition-behavior: allow-discrete`). Do NOT add `role="dialog"` or `aria-modal` to native modal `<dialog>`.
- Use `frontend/src/components/ConfirmModal.tsx` instead of `window.confirm()` or `window.prompt()`.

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
