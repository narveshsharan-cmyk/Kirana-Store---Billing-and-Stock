# Kirana Store Inventory & Billing App — Version 1 Specification (`SPEC.md`)

> **Status:** Draft v1 — Waiting for owner review and approval before writing any code.  
> **Target User:** Small Indian kirana (grocery) shop owner using a low-end Android phone, sometimes on a weak or intermittent internet connection.

---

## 1. Plain-Language Tech Stack Recommendation

Because you want something **simple to build, cheap/free to run, installable on an Android phone (PWA), able to use the phone camera, and reliable on weak internet**, here is the recommended stack:

| Part of the App | Recommended Choice | What It Does (In Plain Language) | Why It Fits Your Store |
| :--- | :--- | :--- | :--- |
| **App Screen & Logic (Frontend)** | **React + Vite + Tailwind CSS** | Builds the buttons, screens, forms, and layout that run inside the phone's browser. | Fast and lightweight on low-end Android phones; loads quickly even on 3G/weak 4G. |
| **Installable Phone App (PWA)** | **Vite PWA Plugin** | Lets the shop owner tap *"Add to Home Screen"* in Chrome so the website behaves like a real Android app with an icon and full-screen view. | No Play Store approval needed; works offline for cached screens; instant updates. |
| **Camera Barcode Scanner** | **`html5-qrcode`** | Uses the phone's rear camera right inside the web app to read product barcodes (EAN-13, EAN-8, UPC, etc.). | Free, open-source, works in Android Chrome over HTTPS without building a native Android app. |
| **Database & Login (Backend)** | **Firebase (Firestore + Firebase Auth)** *(Recommended over Supabase for weak internet)* | Stores products, bills, and khata records in the cloud and handles shop owner login. | **Built-in offline support:** If internet drops mid-bill, Firebase automatically saves the bill on the phone and syncs it to the cloud once signal returns. *(Note: Supabase is great if you ever want advanced SQL accounting later, but it requires extra custom code to work offline.)* |
| **WhatsApp Bill Sharing** | **WhatsApp `wa.me` Link** | Opens WhatsApp on the owner's phone with the itemized bill already typed out, ready to tap Send. | 100% free — no WhatsApp Business API approval or per-message fees required. |
| **Hosting** | **Firebase Hosting** (or Vercel) | Puts the web app on a secure `https://` web link (HTTPS is required for the camera and PWA to work). | Generous free tier; one-command updates. |

---

## 2. Core Features (Version 1)

### 2.1 Simple Shop Owner Login & Setup
- **Login:** Owner logs in once and stays signed in on their phone.
- **First-Time Shop Setup:** Enter Shop Name, Phone Number, Address (optional), UPI ID (optional, for payment QR/bill text), and Low-Stock default threshold (e.g., 5 units).

### 2.2 Product Inventory Management
- **Add / Edit Product:**
  - Product Name (e.g., *"Tata Salt 1kg"*)
  - Barcode (typed manually or scanned with phone camera)
  - Purchase Price (cost price, used to calculate profit)
  - Selling Price / MRP
  - Current Stock Quantity (supports decimals for `kg` and `litre`, e.g., `2.5 kg`)
  - Unit: `piece`, `kg`, `litre`, or `packet`
  - Optional: Expiry Date
  - Optional: Low-Stock Alert Level (defaults to shop setting, e.g. `5`, can be overridden per product)
  - Optional: GST % (`0%`, `5%`, `12%`, `18%` — *to be confirmed in open questions*)
- **Fast Search:** Search products by typing name or scanning barcode.
- **Quick Stock Update:** Easily add new stock when a distributor delivers goods (`+ Add Stock`).

### 2.3 Camera Barcode Scanning
- **In Billing:** Tap the **Scan** button -> point rear camera at item -> item is added to the bill (or quantity increases by 1 if already in the bill) with a short beep/vibration.
- **In Inventory:** Scan a new product's barcode to auto-fill the barcode field; if the barcode already exists, open that product for quick editing or stock top-up.
- **Fallback:** Always allow searching/typing by name or barcode number in case a barcode is damaged or missing (e.g., loose rice/dal).

### 2.4 Fast Billing Screen (POS)
- **Add Items:** Scan barcode or tap from search list.
- **Edit Cart Items:** `+` / `-` buttons to change quantity, tap quantity to enter decimal weights (e.g. `0.5 kg`), or remove item.
- **Discounts:** Apply a flat ₹ discount or % discount to the total bill.
- **GST Calculation:** Automatically calculate and show GST breakdown (*exact GST mode to be confirmed: per-item GST vs. MRP-inclusive vs. flat GST*).
- **Payment Modes:**
  1. **Cash** — mark bill paid immediately.
  2. **UPI** — mark bill paid by UPI (optionally show a scannable UPI QR code with the exact bill amount).
  3. **Udhaar (Credit)** — select an existing customer or quickly add a new customer (Name + Phone), and add the bill amount to their Khata balance.
- **Automatic Stock Deduction:** Completing a bill automatically reduces the stock of every sold item.
- **Share Bill on WhatsApp:** Tap **"Share on WhatsApp"** after checkout to send a clean text receipt (Shop Name, Bill #, Date, Item list, Discount, GST, Total, Payment Status/Mode) directly to the customer's WhatsApp number.

### 2.5 Khata (Udhaar) Book
- **Customer List:** Shows all customers with udhaar balances, sorted by highest amount owed or most recent activity, plus total market udhaar receivable at the top.
- **Add Customer:** Name, Phone Number, optional Note.
- **Customer Ledger:** View history of credit bills and repayments for each customer.
- **Record Repayment:** Tap **"Receive Payment"**, enter amount received (Cash or UPI), reduce balance immediately, and optionally send a WhatsApp payment confirmation message.

### 2.6 Low-Stock & Expiry Alerts
- **Alerts Screen / Home Banner:**
  - **Low Stock:** Lists items where `stockQty <= lowStockThreshold` (and Out-of-Stock items highlighted in red at the top).
  - **Expiry Alerts:** Lists items with an expiry date that are **already expired** or **expiring within 15 days** (configurable, e.g. 7 / 15 / 30 days).
- **Badge Count:** Show alert count on the Alerts/Stock tab so the owner notices problems immediately.

### 2.7 Sales & Profit Reports
- **Today's Summary (Daily):**
  - Total Sales (₹)
  - Total Estimated Profit (₹) = `(Selling Price - Purchase Price) × Qty - Discounts`
  - Breakdown by Payment Mode: Cash vs. UPI vs. Udhaar Given (plus Udhaar Collected today)
  - Number of Bills
- **Monthly Summary:** Same metrics for the current month (and ability to pick a past month).
- **Top-Selling Items:** Ranked list of best-selling products by quantity sold and revenue.
- **Items Running Out:** Quick view of low-stock / out-of-stock items needing reorder.

---

## 3. Screens & Navigation (Mobile-First)

Designed for a small Android screen (360px wide) with large, thumb-friendly buttons and a **4-tab Bottom Navigation Bar** (plus simple sub-screens):

1. **Login / Shop Setup Screen** (shown only when logged out or on first use)
2. **Tab 1: Bill (Home / POS)** *(default screen after login so the owner can start billing in 1 tap)*
   - Search bar + Camera Scan button
   - Current cart items with `+` / `-` and price
   - Sticky bottom bar showing Total & **"Proceed to Pay"** button
   - Checkout Sheet: Discount, GST summary, Cash / UPI / Udhaar selection, **Complete Bill**, and **Share on WhatsApp**
3. **Tab 2: Stock (Inventory & Alerts)**
   - Summary chips: All Items | Low Stock (count) | Expiring Soon (count)
   - Search + Scan to find/add product
   - `+ Add Product` floating button
   - Add/Edit Product Form
4. **Tab 3: Khata (Udhaar Book)**
   - Total Udhaar Owed banner
   - Search customer + `+ Add Customer`
   - Customer Detail & Ledger screen with **"Record Repayment"** and **"Send Reminder on WhatsApp"**
5. **Tab 4: Reports & Settings**
   - Today vs. This Month toggle
   - Sales, Profit, Cash/UPI/Udhaar split
   - Top-Selling Items & Running-Out Items
   - Shop Settings link (Shop Name, UPI ID, Alerts threshold, Logout)

---

## 4. Database Tables (Firestore Collections)

Even though Firebase Firestore stores documents instead of traditional spreadsheet rows, you can think of each **Collection** below as a table. All shop data is scoped to the logged-in shop (`shopId`).

### Table 1: `shops` (1 record per store)
| Field | Type | Example / Notes |
| :--- | :--- | :--- |
| `id` | Text | Matches the logged-in owner's user ID |
| `ownerName` | Text | `"Ramesh Gupta"` |
| `shopName` | Text | `"Gupta Kirana Store"` |
| `phone` | Text | `"9876543210"` |
| `upiId` | Text (optional) | `"ramesh@okicici"` |
| `gstNumber` | Text (optional) | `"27ABCDE1234F1Z5"` |
| `defaultLowStockLimit` | Number | `5` |
| `expiryWarningDays` | Number | `15` |
| `createdAt` | Date/Time | Timestamp |

### Table 2: `products` (1 record per item in the store)
| Field | Type | Example / Notes |
| :--- | :--- | :--- |
| `id` | Text | Auto-generated ID |
| `shopId` | Text | Links to `shops.id` |
| `name` | Text | `"Tata Salt 1kg"` |
| `barcode` | Text (optional) | `"8901058851234"` |
| `purchasePrice` | Number | `22.00` (₹) |
| `sellingPrice` | Number | `28.00` (₹ MRP) |
| `gstPercent` | Number | `0`, `5`, `12`, or `18` |
| `stockQty` | Number | `24` (supports decimals like `12.5`) |
| `unit` | Text | `"piece"` \| `"kg"` \| `"litre"` \| `"packet"` |
| `lowStockLimit` | Number | `5` |
| `expiryDate` | Date (optional) | `"2027-03-15"` |
| `updatedAt` | Date/Time | Timestamp |

### Table 3: `bills` (1 record per completed sale)
| Field | Type | Example / Notes |
| :--- | :--- | :--- |
| `id` | Text | Auto-generated ID |
| `billNumber` | Number / Text | `"INV-0042"` (human-friendly sequential number) |
| `shopId` | Text | Links to `shops.id` |
| `items` | List of Objects | Each item: `productId`, `name`, `unit`, `qty`, `purchasePrice`, `sellingPrice`, `gstPercent`, `lineTotal` |
| `subtotal` | Number | `250.00` |
| `discountAmount` | Number | `10.00` |
| `gstAmount` | Number | `12.00` |
| `grandTotal` | Number | `240.00` |
| `estimatedProfit` | Number | `38.00` |
| `paymentMode` | Text | `"cash"` \| `"upi"` \| `"udhaar"` |
| `customerId` | Text (optional) | Filled if `paymentMode == "udhaar"` (or linked customer) |
| `customerName` | Text (optional) | `"Suresh Verma"` |
| `createdAt` | Date/Time | Timestamp (used for Daily / Monthly reports) |

### Table 4: `customers` (1 record per Khata customer)
| Field | Type | Example / Notes |
| :--- | :--- | :--- |
| `id` | Text | Auto-generated ID |
| `shopId` | Text | Links to `shops.id` |
| `name` | Text | `"Suresh Verma"` |
| `phone` | Text | `"9811223344"` |
| `currentBalance` | Number | `450.00` (amount customer currently owes) |
| `lastActivityAt` | Date/Time | Timestamp |

### Table 5: `khataTransactions` (every Udhaar bill & repayment)
| Field | Type | Example / Notes |
| :--- | :--- | :--- |
| `id` | Text | Auto-generated ID |
| `shopId` | Text | Links to `shops.id` |
| `customerId` | Text | Links to `customers.id` |
| `type` | Text | `"udhaar"` (added debt) \| `"repayment"` (paid back) |
| `amount` | Number | `240.00` |
| `paymentMode` | Text (optional) | `"cash"` \| `"upi"` (for repayments) |
| `billId` | Text (optional) | Links to `bills.id` if created from a bill |
| `note` | Text (optional) | `"Paid via Google Pay"` |
| `createdAt` | Date/Time | Timestamp |

---

## 5. Offline & Low-End Phone Behavior

- **Offline Database Cache:** Enable Firestore local persistence so products, customers, and recent bills stay cached on the phone. If internet drops, the owner can still search products, scan barcodes, create bills, deduct local stock, and record udhaar. Changes sync automatically when internet returns.
- **Sync Indicator:** Show a small, clear status pill at the top: `Online` (green) or `Offline — Saved on phone` (amber).
- **Performance:** Keep pages light (no heavy animations or large images), use big buttons (`48px+` height), and support dark/high-contrast readable text for bright shop lighting.

---

## 6. Step-by-Step Build Order

We will build and test one small piece at a time:

1. **Step 1 — Project & PWA Setup:** Create the React + Vite + Tailwind app, configure PWA installation (`manifest`, service worker), and connect Firebase (with offline persistence enabled).
2. **Step 2 — Login & Shop Settings:** Build simple shop owner login and first-time Shop Profile setup screen.
3. **Step 3 — Product Inventory:** Build the Stock tab (Add/Edit product, units, purchase/selling price, expiry date, quick stock `+` update, search).
4. **Step 4 — Camera Barcode Scanner:** Integrate `html5-qrcode` camera scanner into Add Product and test scanning real grocery barcodes on an Android phone.
5. **Step 5 — Billing Screen & Checkout:** Build the Billing cart, quantity/decimal input, discount, GST calculation, Cash/UPI/Udhaar checkout, and automatic stock deduction.
6. **Step 6 — WhatsApp Bill Sharing:** Add the formatted WhatsApp receipt generator (`wa.me` share button) after billing.
7. **Step 7 — Khata (Udhaar) Book:** Build the Customers list, Customer ledger, and Record Repayment + WhatsApp payment reminder.
8. **Step 8 — Low-Stock & Expiry Alerts:** Add alert filters, red/amber badges, and warning banners.
9. **Step 9 — Sales & Profit Reports:** Build Daily & Monthly reports (sales, profit, payment mode split, top-selling items, running-out items).
10. **Step 10 — Testing & Deployment:** Test on a low-end Android phone in offline/airplane mode and weak network, fix any rough edges, and deploy live to Firebase Hosting (`https://...`).

---

## 7. Open Questions to Confirm Before Coding

1. **App Language:** English only, Hindi/Hinglish, or an English + Hindi toggle?
2. **Owner Login Method:** Google Sign-In (1-tap, 100% free), Email + Password, or Phone Number + OTP (note: Firebase free tier limits Phone OTP to 10 SMS/day unless billing is enabled)?
3. **GST Style:** Do you want GST **included inside the MRP** (common in kirana shops — e.g. MRP ₹100 already includes GST, bill just shows GST breakup), GST **added on top of price**, or a simple toggle/optional GST?
4. **UPI Payment:** Is tapping **"UPI"** to record payment enough, or should the screen also show a **UPI QR code** for the customer to scan?
5. **Offline Requirement:** Does the shop need to bill with **zero internet** (offline queue), or mainly handle **slow/spotty internet**?
6. **Single Phone vs. Multiple Phones:** In v1, will only the shop owner use one phone, or do helpers/family need to log in on multiple phones?
