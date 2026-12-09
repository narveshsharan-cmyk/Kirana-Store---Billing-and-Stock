# KiranaPOS — Inventory, Billing & Khata App for Indian Kirana Stores

**KiranaPOS** is a mobile-first Progressive Web App (PWA) designed for small Indian kirana (grocery) shop owners using low-end Android phones, even on slow or spotty internet connections. It works offline out of the box and supports both **English** and **Hindi (हिंदी)** with a single tap.

---

## Features

1. **Product & Stock Management**
   - Add, edit, delete, and search products by name or barcode.
   - Track purchase price, selling price (MRP), stock quantity, unit (`price`, `kg`, `litre`, `packet`), per-item GST (`0%`, `5%`, `12%`, `18%`), low-stock alert limit, and optional expiry date.
   - Quick `+` / `-` buttons on product cards for fast stock updates, plus filter chips for **All**, **Low Stock**, and **Expiring**.

2. **Camera Barcode Scanning**
   - Scan product barcodes with the phone's rear camera (`html5-qrcode`) to fill the barcode field when adding products or to add items directly to a bill.
   - Includes a manual barcode entry fallback when a camera is unavailable or a barcode is damaged.

3. **Fast Billing Screen (POS)**
   - Scan barcodes or tap items from quick search; scanning an existing item increments quantity automatically.
   - **Loose Weight Support:** Dedicated **grams (`g`) & kilograms (`kg`)** picker for loose items (`100 g`, `250 g`, `500 g`, `1 kg`, `2 kg`, or custom weights).
   - **Per-Item GST & Discounts:** Supports both **GST Included in MRP** and **GST Added on Top**, plus flat (`₹`) or percentage (`%`) bill discounts.
   - **Payment Options:** **Cash**, **UPI** (displays a scannable UPI QR code when your Shop UPI ID is set in Settings), or **Udhaar (Credit)** with inline quick-add customer.
   - **Automatic Stock Deduction:** Saving a bill immediately reduces stock for every sold item.
   - **WhatsApp & PDF Bill Sharing:** Share itemized bills on WhatsApp as formatted text (`wa.me`) or export/share an A5 PDF invoice.

4. **Khata (Udhaar) Book**
   - Tracks total Udhaar owed across all customers and each customer's running balance.
   - Tap any customer to open their **Khata Ledger** showing every Udhaar bill, manual credit entry, and Cash/UPI repayment with timestamps and notes.
   - Send polite payment reminders directly on WhatsApp (including your UPI ID if configured).

5. **Home Screen Stock & Expiry Alerts**
   - Displays a collapsible **Stock & Expiry Alerts** banner at the top of the Home (`Bill`) screen whenever items are out of stock, at/below their low-stock limit, expired, or expiring soon.

6. **Daily & Monthly Sales Reports**
   - View **Total Sales**, **Estimated Profit**, **Bill Count**, and **Cash / UPI / Udhaar** split for any day or month.
   - Includes a lightweight **Sales vs. Profit** bar chart, **Top-Selling Items** list, and **Items Running Out**.

7. **Offline-First Reliability & Excel Backup**
   - Saves bills, stock updates, and Khata entries locally right away—never freezes on weak connections.
   - Queues pending changes when offline and syncs automatically when connection returns.
   - One-tap **Export Backup to Excel (`.xlsx`)** creates a 4-sheet workbook (`Products`, `Bills`, `Khata_Customers`, `Khata_Ledger`) from **Settings** or **Reports**.

---

## Tech Stack

- **Frontend & Styling:** React 19, Vite, Tailwind CSS v4, Lucide Icons
- **PWA / Offline App Shell:** `vite-plugin-pwa`
- **Database & Sync:** Firebase (`firebase` — Firestore with `persistentLocalCache` + Firebase Auth), with automatic browser `localStorage` fallback when `.env` Firebase keys are not configured
- **Barcode & Receipts:** `html5-qrcode` (camera scanner), `jspdf` (PDF invoices), `qrcode` (UPI QR codes), `xlsx` (Excel backup)

---

## Folder Structure

```text
kirana-pos/
├── SPEC.md                 # App specification & database schema
├── CLAUDE.md               # AI assistant project guide
├── AGENTS.md               # Coding agent instructions
├── README.md               # App overview & setup guide
├── .env.example            # Optional Firebase configuration template
├── public/                 # PWA icon & static assets
├── src/
│   ├── components/         # BottomNav, BarcodeScannerModal, SalesChart
│   ├── i18n/               # English & Hindi labels (labels.js)
│   ├── lib/                # firebase.js, storage.js, gst.js, reports.js, billShare.js, excelBackup.js
│   ├── pages/              # BillingPage, ProductsPage, CustomersPage, ReportsPage, SettingsPage
│   ├── App.jsx             # App shell, navigation, offline sync status
│   └── main.jsx            # Entry point & PWA registration
└── tests/
    └── billing.test.js     # Automated tests for billing, GST, stock, offline sync, reports & Excel export
```

---

## How to Run Locally

> On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

1. **Install dependencies:**
   ```bash
   npm.cmd install
   ```

2. **Start the app:**
   ```bash
   npm.cmd run dev
   ```
   Open `http://localhost:5173` in Chrome. To preview the mobile phone layout, press `F12` -> `Ctrl+Shift+M` and choose a `360 x 800` viewport.

3. **Run automated tests:**
   ```bash
   npm.cmd test
   ```

4. **Build for production (PWA):**
   ```bash
   npm.cmd run build
   ```

### Optional: Connect Your Firebase Project
The app runs immediately in **Local Offline Mode** without any setup. To enable Firebase cloud sync across devices:
1. Copy `.env.example` to `.env`.
2. Fill in your `VITE_FIREBASE_*` keys from the Firebase Console.
3. Restart `npm.cmd run dev`.
