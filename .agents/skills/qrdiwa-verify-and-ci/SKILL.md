---
name: qrdiwa-verify-and-ci
description: >-
  Runs QRdiwa's full local verification pipeline (ESLint, Prettier, Vitest unit
  tests, and TypeScript/Vite production build) mirroring .github/workflows/ci.yml.
  Use before committing, opening a PR, deploying, or after finishing code changes
  in this repository.
---

# QRdiwa Verify & CI

Mirror the checks executed by `.github/workflows/ci.yml` on Node 22.

## Verification Steps

Run from the repository root (`prodrafv2/`):

1. **ESLint** (root + frontend + backend + functions):

   ```powershell
   npm run lint
   ```

   To auto-fix: `npm run lint:fix`

2. **Prettier formatting check**:

   ```powershell
   npm run format:check
   ```

   To auto-format: `npm run format`

3. **Unit tests (Vitest)**:

   ```powershell
   npm test
   ```

   (Runs `npm --prefix frontend run test` -> `vitest run`.)

4. **Type-check & production build**:
   ```powershell
   npm --prefix frontend run build
   ```
   (Runs `tsc -b && vite build` and outputs to `frontend/dist`.)

## Validation

- All 4 commands must exit with code `0`.
- Remember that `firebase.json` serves `frontend/dist`, so always rebuild before manual hosting deploys.
