# CLAUDE.md — Project Guide for KiranaPOS

## What This App Is
**KiranaPOS** is an inventory, billing, and khata (udhaar) web app built for small Indian kirana (grocery) stores. It is designed to run smoothly on low-end Android phones with weak or intermittent internet, and installs as a Progressive Web App (PWA).

## Tech Stack
- **Frontend:** React 19 + Vite + Tailwind CSS v4 (`@tailwindcss/vite`)
- **PWA / Offline App Shell:** `vite-plugin-pwa`
- **Database & Auth:** Firebase (`firebase` — Firestore with `persistentLocalCache` for offline writes + Firebase Auth), with an automatic **Local Storage fallback** when `.env` Firebase keys are not configured.
- **Camera Barcode Scanner:** `html5-qrcode` (rear camera scanning + manual barcode fallback)
- **Bill Sharing:** WhatsApp `wa.me` text receipts + `jspdf` PDF invoice generation (with Web Share API file sharing on Android)
- **UPI QR:** `qrcode` (`upi://pay?...` QR code generation)
- **Icons:** `lucide-react`

## Folder Structure
```
kirana-pos/
├── SPEC.md                 # Product & database specification
├── CLAUDE.md               # Guide for Claude / AI assistants
├── AGENTS.md               # Guide for coding agents
├── .env.example            # Optional Firebase environment variables
├── public/                 # Static assets & PWA icon
├── src/
│   ├── components/         # Reusable UI pieces (BottomNav, BarcodeScannerModal, etc.)
│   ├── i18n/               # English & Hindi UI labels (labels.js)
│   ├── lib/                # Firebase setup, local/cloud storage, GST math, PDF/WhatsApp helpers
│   ├── pages/              # Main screens (BillingPage, ProductsPage, CustomersPage, SettingsPage)
│   ├── App.jsx             # App shell, navigation, online/offline indicator
│   ├── index.css           # Tailwind CSS entry
│   └── main.jsx            # React entry & PWA registration
└── tests/                  # Automated unit tests (node --test)
```

## How to Run the App
On Windows PowerShell (use `npm.cmd` if PowerShell script execution is restricted):
```bash
npm.cmd install
npm.cmd run dev
```
Then open `http://localhost:5173` in Chrome (for mobile layout testing, open Chrome DevTools -> Toggle Device Toolbar -> `360x800`).

To run unit tests and production build:
```bash
npm.cmd test
npm.cmd run build
```

## Coding Rules
1. **Simple, readable code:** Write plain, straightforward React and JavaScript. Avoid clever abstractions or unnecessary indirection.
2. **Comment the tricky parts:** Add short, plain-English comments explaining *why* on non-obvious logic (e.g., GST inclusive vs. exclusive math, `kg` ↔ `grams` weight conversion, camera scanner cleanup in React, offline Firestore vs. localStorage fallback).
3. **Mobile-first design:** Design for a 360px-wide Android screen first. Use large tap targets (`min-h-[48px]`), high-contrast text, and thumb-friendly bottom navigation.
4. **Bilingual support (EN / HI):** Never hardcode user-facing strings in components when a label belongs in `src/i18n/labels.js`. Keep both English (`en`) and Hindi (`hi`) labels updated together.
5. **Decimal safety:** Always round money and `kg`/`litre` weights cleanly (`Math.round(n * 100) / 100` or `1000`) so JavaScript floating-point math never produces `0.30000000000000004`.
