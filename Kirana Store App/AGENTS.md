# AGENTS.md — Coding Agent Instructions

## Overview
This repository holds **KiranaPOS**, a mobile-first PWA for small Indian kirana (grocery) stores. Read `SPEC.md` and `CLAUDE.md` before making changes.

## Tech Stack
- **UI:** React 19 + Vite + Tailwind CSS v4 + `lucide-react`
- **PWA:** `vite-plugin-pwa`
- **Backend / Offline Sync:** Firebase Firestore (`persistentLocalCache`) & Firebase Auth, with seamless `localStorage` fallback when `VITE_FIREBASE_*` env vars are empty.
- **Hardware / Docs:** `html5-qrcode` (camera barcodes), `jspdf` (PDF bills), `qrcode` (UPI QR).

## Commands
- Install dependencies: `npm.cmd install`
- Start dev server: `npm.cmd run dev` (opens at `http://localhost:5173`)
- Run tests: `npm.cmd test`
- Production build: `npm.cmd run build`

## Engineering Guidelines
- **Keep code simple and readable:** Prefer small single-purpose functions (`src/lib/gst.js`, `src/lib/billShare.js`, `src/lib/storage.js`) and clear component props.
- **Comment tricky logic:** Explain *why* for camera lifecycle cleanup, weight conversions (`grams` to `kg`), GST rounding, and offline storage sync.
- **Mobile-first UI:** All primary action buttons must be at least `48px` tall (`min-h-12`) with clear labels and high contrast for bright shop lighting on low-end Android screens.
- **Bilingual (English + Hindi):** Add all visible text keys to `src/i18n/labels.js` for both `en` and `hi`.
- **Verify changes:** After editing code, run `npm.cmd test` and `npm.cmd run build`, and verify the running app in the browser or via HTTP/DOM checks.
