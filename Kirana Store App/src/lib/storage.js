// Data storage layer with offline-first local saves and automatic sync queue.
// Saves locally first (fast on 2G/offline), then syncs to Firebase when online.
// Also works cleanly with an in-memory store inside Node unit tests.

import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase.js';
import { round2, round3 } from './gst.js';

const STORAGE_KEYS = {
  initialized: 'kiranapos_initialized_v1',
  shop: 'kiranapos_shop_v1',
  products: 'kiranapos_products_v1',
  bills: 'kiranapos_bills_v1',
  customers: 'kiranapos_customers_v1',
  khata: 'kiranapos_khata_v1',
  syncQueue: 'kiranapos_sync_queue_v1',
};

const NETWORK_TIMEOUT_MS = 4000;

// In-memory fallback when running outside a browser (e.g. Node unit tests)
const memoryStore = new Map();

function readStore(key, fallback) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    }
  } catch {
    // Ignore storage read errors and fall back
  }
  return memoryStore.has(key) ? memoryStore.get(key) : fallback;
}

function writeStore(key, value) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
      return;
    }
  } catch {
    // Ignore quota errors and store in memory
  }
  memoryStore.set(key, value);
}

export function isDeviceOnline() {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine;
  }
  return true;
}

/**
 * Race a network promise against a short timeout so slow internet never hangs the UI.
 */
function withTimeout(promise, ms = NETWORK_TIMEOUT_MS) {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error('Network timeout')), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timerId);
  });
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const DEFAULT_SHOP = {
  id: 'local_shop',
  shopName: 'Gupta Kirana Store',
  ownerName: 'Ramesh Gupta',
  phone: '9876543210',
  upiId: '',
  language: 'en',
  defaultGstMode: 'inclusive',
  defaultLowStockLimit: 5,
  expiryWarningDays: 15,
};

export function getSampleProducts() {
  const now = new Date().toISOString();
  const nextMonth = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  return [
    {
      id: 'prod_salt',
      name: 'Tata Salt 1kg / टाटा नमक',
      barcode: '8901058851234',
      purchasePrice: 22,
      sellingPrice: 28,
      gstPercent: 0,
      stockQty: 25,
      unit: 'packet',
      lowStockLimit: 5,
      expiryDate: '',
      updatedAt: now,
    },
    {
      id: 'prod_sugar',
      name: 'Loose Sugar / खुली चीनी',
      barcode: '',
      purchasePrice: 40,
      sellingPrice: 46,
      gstPercent: 5,
      stockQty: 18.5,
      unit: 'kg',
      lowStockLimit: 5,
      expiryDate: '',
      updatedAt: now,
    },
    {
      id: 'prod_dal',
      name: 'Toor Dal / तुअर दाल (खुली)',
      barcode: '',
      purchasePrice: 125,
      sellingPrice: 150,
      gstPercent: 0,
      stockQty: 12,
      unit: 'kg',
      lowStockLimit: 3,
      expiryDate: '',
      updatedAt: now,
    },
    {
      id: 'prod_oil',
      name: 'Fortune Mustard Oil 1L / सरसों तेल',
      barcode: '8901484010018',
      purchasePrice: 135,
      sellingPrice: 155,
      gstPercent: 5,
      stockQty: 10,
      unit: 'litre',
      lowStockLimit: 4,
      expiryDate: '',
      updatedAt: now,
    },
    {
      id: 'prod_biscuit',
      name: 'Parle-G Gold / पारले-जी',
      barcode: '8901719110016',
      purchasePrice: 8.5,
      sellingPrice: 10,
      gstPercent: 18,
      stockQty: 4,
      unit: 'packet',
      lowStockLimit: 5,
      expiryDate: nextMonth,
      updatedAt: now,
    },
  ];
}

function ensureLocalSeed() {
  if (!readStore(STORAGE_KEYS.initialized, false)) {
    writeStore(STORAGE_KEYS.shop, DEFAULT_SHOP);
    writeStore(STORAGE_KEYS.products, getSampleProducts());
    writeStore(STORAGE_KEYS.bills, []);
    writeStore(STORAGE_KEYS.customers, []);
    writeStore(STORAGE_KEYS.khata, []);
    writeStore(STORAGE_KEYS.syncQueue, []);
    writeStore(STORAGE_KEYS.initialized, true);
  }
}

export function resetSampleProducts() {
  const sample = getSampleProducts();
  writeStore(STORAGE_KEYS.products, sample);
  return sample;
}

// --- Offline Sync Queue ---
export function getSyncQueue() {
  ensureLocalSeed();
  return readStore(STORAGE_KEYS.syncQueue, []);
}

export function getPendingSyncCount() {
  return getSyncQueue().length;
}

function enqueueSyncOperation(op) {
  const queue = getSyncQueue();
  const next = [...queue, { id: createId('sync'), queuedAt: new Date().toISOString(), ...op }];
  writeStore(STORAGE_KEYS.syncQueue, next);
  return next;
}

async function applyOperationToFirestore(op) {
  if (!isFirebaseConfigured || !db || !op.shopId || op.shopId === 'local_shop') {
    return;
  }

  if (op.kind === 'shop') {
    await withTimeout(setDoc(doc(db, 'shops', op.payload.id), op.payload, { merge: true }));
    return;
  }

  if (op.kind === 'product_upsert') {
    await withTimeout(setDoc(doc(db, 'products', op.payload.id), op.payload, { merge: true }));
    return;
  }

  if (op.kind === 'product_delete') {
    await withTimeout(deleteDoc(doc(db, 'products', op.payload.productId)));
    return;
  }

  if (op.kind === 'customer_upsert') {
    await withTimeout(setDoc(doc(db, 'customers', op.payload.id), op.payload, { merge: true }));
    return;
  }

  if (op.kind === 'khata_tx') {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customers', op.payload.customer.id), op.payload.customer, { merge: true });
    batch.set(doc(db, 'khataTransactions', op.payload.tx.id), op.payload.tx);
    await withTimeout(batch.commit());
    return;
  }

  if (op.kind === 'bill_bundle') {
    const { bill, changedProducts, updatedCustomer, khataTx } = op.payload;
    const batch = writeBatch(db);
    batch.set(doc(db, 'bills', bill.id), { ...bill, syncStatus: 'synced' });
    for (const p of changedProducts) {
      batch.set(doc(db, 'products', p.id), p, { merge: true });
    }
    if (updatedCustomer) {
      batch.set(doc(db, 'customers', updatedCustomer.id), updatedCustomer, { merge: true });
    }
    if (khataTx) {
      batch.set(doc(db, 'khataTransactions', khataTx.id), khataTx);
    }
    await withTimeout(batch.commit());
  }
}

/**
 * Flush all queued offline operations when internet is available.
 * Accepts optional `isOnline` & `remoteSyncFn` overrides for clean unit testing.
 */
export async function flushSyncQueue({
  isOnline = isDeviceOnline(),
  remoteSyncFn = applyOperationToFirestore,
} = {}) {
  const queue = getSyncQueue();
  if (!isOnline || queue.length === 0) {
    return {
      syncedCount: 0,
      remainingCount: queue.length,
      bills: readStore(STORAGE_KEYS.bills, []),
      error: null,
    };
  }

  const remaining = [];
  const syncedBillIds = new Set();
  let syncedCount = 0;
  let lastError = null;

  for (let i = 0; i < queue.length; i += 1) {
    const op = queue[i];
    try {
      await remoteSyncFn(op);
      syncedCount += 1;
      if (op.kind === 'bill_bundle' && op.payload?.bill?.id) {
        syncedBillIds.add(op.payload.bill.id);
      }
    } catch (err) {
      // Stop on network failure and preserve remaining items in order
      lastError = err?.message || 'Sync failed';
      remaining.push(...queue.slice(i));
      break;
    }
  }

  writeStore(STORAGE_KEYS.syncQueue, remaining);

  // Mark synced bills so the UI updates their status badge immediately
  let bills = readStore(STORAGE_KEYS.bills, []);
  if (syncedBillIds.size > 0) {
    bills = bills.map((b) =>
      syncedBillIds.has(b.id) ? { ...b, syncStatus: 'synced' } : b
    );
    writeStore(STORAGE_KEYS.bills, bills);
  }

  return {
    syncedCount,
    remainingCount: remaining.length,
    bills,
    error: lastError,
  };
}

// --- Shop Settings ---
export async function loadShopSettings(shopId = 'local_shop') {
  ensureLocalSeed();
  if (isFirebaseConfigured && db && shopId !== 'local_shop' && isDeviceOnline()) {
    try {
      const snap = await withTimeout(getDoc(doc(db, 'shops', shopId)));
      if (snap.exists()) {
        const remote = { id: snap.id, ...snap.data() };
        writeStore(STORAGE_KEYS.shop, remote);
        return remote;
      }
    } catch {
      // Fall back to local cached shop settings when offline/slow
    }
  }
  return readStore(STORAGE_KEYS.shop, DEFAULT_SHOP);
}

export async function saveShopSettings(settings, { isOnline = isDeviceOnline() } = {}) {
  const clean = { ...DEFAULT_SHOP, ...settings };
  writeStore(STORAGE_KEYS.shop, clean);
  enqueueSyncOperation({ kind: 'shop', shopId: clean.id, payload: clean });
  await flushSyncQueue({ isOnline });
  return clean;
}

// --- Products ---
export async function loadProducts(shopId = 'local_shop') {
  ensureLocalSeed();
  if (isFirebaseConfigured && db && shopId !== 'local_shop' && isDeviceOnline()) {
    try {
      const q = query(collection(db, 'products'), where('shopId', '==', shopId));
      const snap = await withTimeout(getDocs(q));
      const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeStore(STORAGE_KEYS.products, remote);
      return remote;
    } catch {
      // Fall back to cached products if slow/offline
    }
  }
  return readStore(STORAGE_KEYS.products, []);
}

export async function saveProduct(
  product,
  shopId = 'local_shop',
  { isOnline = isDeviceOnline() } = {}
) {
  const now = new Date().toISOString();
  const record = {
    id: product.id || createId('prod'),
    shopId,
    name: String(product.name || '').trim(),
    barcode: String(product.barcode || '').trim(),
    purchasePrice: round2(Number(product.purchasePrice) || 0),
    sellingPrice: round2(Number(product.sellingPrice) || 0),
    gstPercent: Number(product.gstPercent) || 0,
    stockQty: round3(Math.max(0, Number(product.stockQty) || 0)),
    unit: product.unit || 'piece',
    lowStockLimit: Number(product.lowStockLimit ?? 5),
    expiryDate: product.expiryDate || '',
    updatedAt: now,
  };

  ensureLocalSeed();
  const list = readStore(STORAGE_KEYS.products, []);
  const idx = list.findIndex((p) => p.id === record.id);
  const updated = idx >= 0
    ? list.map((p) => (p.id === record.id ? record : p))
    : [record, ...list];
  writeStore(STORAGE_KEYS.products, updated);

  enqueueSyncOperation({ kind: 'product_upsert', shopId, payload: record });
  await flushSyncQueue({ isOnline });

  return { record, products: updated };
}

export async function deleteProduct(
  productId,
  shopId = 'local_shop',
  { isOnline = isDeviceOnline() } = {}
) {
  ensureLocalSeed();
  const list = readStore(STORAGE_KEYS.products, []);
  const updated = list.filter((p) => p.id !== productId);
  writeStore(STORAGE_KEYS.products, updated);

  enqueueSyncOperation({ kind: 'product_delete', shopId, payload: { productId } });
  await flushSyncQueue({ isOnline });

  return updated;
}

// --- Customers (for Udhaar in Billing & Khata) ---
export async function loadCustomers(shopId = 'local_shop') {
  ensureLocalSeed();
  if (isFirebaseConfigured && db && shopId !== 'local_shop' && isDeviceOnline()) {
    try {
      const q = query(collection(db, 'customers'), where('shopId', '==', shopId));
      const snap = await withTimeout(getDocs(q));
      const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeStore(STORAGE_KEYS.customers, remote);
      return remote;
    } catch {
      // Fall back to cached customers
    }
  }
  return readStore(STORAGE_KEYS.customers, []);
}

export async function saveCustomer(
  customer,
  shopId = 'local_shop',
  { isOnline = isDeviceOnline() } = {}
) {
  const now = new Date().toISOString();
  const record = {
    id: customer.id || createId('cust'),
    shopId,
    name: String(customer.name || '').trim(),
    phone: String(customer.phone || '').trim(),
    currentBalance: round2(Number(customer.currentBalance) || 0),
    lastActivityAt: now,
  };

  ensureLocalSeed();
  const list = readStore(STORAGE_KEYS.customers, []);
  const idx = list.findIndex((c) => c.id === record.id);
  const updated = idx >= 0
    ? list.map((c) => (c.id === record.id ? record : c))
    : [record, ...list];
  writeStore(STORAGE_KEYS.customers, updated);

  enqueueSyncOperation({ kind: 'customer_upsert', shopId, payload: record });
  await flushSyncQueue({ isOnline });

  return { record, customers: updated };
}

export async function loadKhataTransactions(shopId = 'local_shop') {
  ensureLocalSeed();
  if (isFirebaseConfigured && db && shopId !== 'local_shop' && isDeviceOnline()) {
    try {
      const q = query(
        collection(db, 'khataTransactions'),
        where('shopId', '==', shopId),
        orderBy('createdAt', 'desc')
      );
      const snap = await withTimeout(getDocs(q));
      const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeStore(STORAGE_KEYS.khata, remote);
      return remote;
    } catch {
      // Fall back to cached khata ledger
    }
  }
  return readStore(STORAGE_KEYS.khata, []);
}

export async function recordCustomerRepayment({
  customerId,
  amount,
  paymentMode = 'cash',
  note = '',
  shopId = 'local_shop',
  isOnline = isDeviceOnline(),
}) {
  const paid = round2(Math.max(0, Number(amount) || 0));
  if (paid <= 0) throw new Error('Repayment amount must be greater than 0');

  ensureLocalSeed();
  const customers = readStore(STORAGE_KEYS.customers, []);
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) throw new Error('Customer not found');

  const now = new Date().toISOString();
  const updatedCustomer = {
    ...customer,
    currentBalance: round2(Math.max(0, customer.currentBalance - paid)),
    lastActivityAt: now,
  };
  const updatedCustomers = customers.map((c) =>
    c.id === customerId ? updatedCustomer : c
  );

  const tx = {
    id: createId('khata'),
    shopId,
    customerId,
    type: 'repayment',
    amount: paid,
    paymentMode,
    note: String(note || '').trim(),
    createdAt: now,
  };
  const khata = [tx, ...readStore(STORAGE_KEYS.khata, [])];

  writeStore(STORAGE_KEYS.customers, updatedCustomers);
  writeStore(STORAGE_KEYS.khata, khata);

  enqueueSyncOperation({
    kind: 'khata_tx',
    shopId,
    payload: { customer: updatedCustomer, tx },
  });
  await flushSyncQueue({ isOnline });

  return {
    customer: updatedCustomer,
    customers: updatedCustomers,
    transaction: tx,
    khataTransactions: khata,
  };
}

export async function recordManualUdhaar({
  customerId,
  amount,
  note = '',
  shopId = 'local_shop',
  isOnline = isDeviceOnline(),
}) {
  const credit = round2(Math.max(0, Number(amount) || 0));
  if (credit <= 0) throw new Error('Udhaar amount must be greater than 0');

  ensureLocalSeed();
  const customers = readStore(STORAGE_KEYS.customers, []);
  const customer = customers.find((c) => c.id === customerId);
  if (!customer) throw new Error('Customer not found');

  const now = new Date().toISOString();
  const updatedCustomer = {
    ...customer,
    currentBalance: round2(customer.currentBalance + credit),
    lastActivityAt: now,
  };
  const updatedCustomers = customers.map((c) =>
    c.id === customerId ? updatedCustomer : c
  );

  const tx = {
    id: createId('khata'),
    shopId,
    customerId,
    type: 'udhaar',
    amount: credit,
    note: String(note || '').trim(),
    createdAt: now,
  };
  const khata = [tx, ...readStore(STORAGE_KEYS.khata, [])];

  writeStore(STORAGE_KEYS.customers, updatedCustomers);
  writeStore(STORAGE_KEYS.khata, khata);

  enqueueSyncOperation({
    kind: 'khata_tx',
    shopId,
    payload: { customer: updatedCustomer, tx },
  });
  await flushSyncQueue({ isOnline });

  return {
    customer: updatedCustomer,
    customers: updatedCustomers,
    transaction: tx,
    khataTransactions: khata,
  };
}

// --- Bills & Automatic Stock Reduction ---
export async function loadBills(shopId = 'local_shop') {
  ensureLocalSeed();
  if (isFirebaseConfigured && db && shopId !== 'local_shop' && isDeviceOnline()) {
    try {
      const q = query(
        collection(db, 'bills'),
        where('shopId', '==', shopId),
        orderBy('createdAt', 'desc')
      );
      const snap = await withTimeout(getDocs(q));
      const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      writeStore(STORAGE_KEYS.bills, remote);
      return remote;
    } catch {
      // Fall back to cached bills when slow/offline
    }
  }
  return readStore(STORAGE_KEYS.bills, []);
}

/**
 * Save a completed bill immediately to local storage, reduce stock, and queue cloud sync.
 * Never blocks on slow/dropped internet: if offline, the bill stays marked `syncStatus: 'pending'`
 * and syncs automatically when `flushSyncQueue` runs on reconnect.
 */
export async function saveBillAndReduceStock({
  billData,
  shopId = 'local_shop',
  isOnline = isDeviceOnline(),
  remoteSyncFn,
}) {
  ensureLocalSeed();
  const now = new Date().toISOString();
  const existingBills = readStore(STORAGE_KEYS.bills, []);
  const nextNumber = existingBills.length + 1;
  const billNumber = `INV-${String(nextNumber).padStart(4, '0')}`;

  const billRecord = {
    id: createId('bill'),
    billNumber,
    shopId,
    syncStatus: 'pending',
    ...billData,
    createdAt: now,
  };

  // 1. Reduce product stock locally
  const currentProducts = readStore(STORAGE_KEYS.products, []);
  const qtyByProductId = new Map();
  for (const item of billRecord.items || []) {
    const prev = qtyByProductId.get(item.productId) || 0;
    qtyByProductId.set(item.productId, round3(prev + Number(item.qty)));
  }

  const changedProducts = [];
  const updatedProducts = currentProducts.map((product) => {
    const soldQty = qtyByProductId.get(product.id);
    if (!soldQty) return product;

    // Clamp at 0 so stock never becomes negative in case physical stock wasn't updated first
    const nextStock = round3(Math.max(0, Number(product.stockQty) - soldQty));
    const updatedProduct = {
      ...product,
      stockQty: nextStock,
      updatedAt: now,
    };
    changedProducts.push(updatedProduct);
    return updatedProduct;
  });

  // 2. If payment is Udhaar, increase customer's Khata balance
  let updatedCustomers = readStore(STORAGE_KEYS.customers, []);
  let updatedCustomer = null;
  let khataTx = null;

  if (billRecord.paymentMode === 'udhaar' && billRecord.customerId) {
    updatedCustomers = updatedCustomers.map((cust) => {
      if (cust.id !== billRecord.customerId) return cust;
      updatedCustomer = {
        ...cust,
        currentBalance: round2(cust.currentBalance + billRecord.grandTotal),
        lastActivityAt: now,
      };
      return updatedCustomer;
    });

    if (updatedCustomer) {
      khataTx = {
        id: createId('khata'),
        shopId,
        customerId: updatedCustomer.id,
        type: 'udhaar',
        amount: billRecord.grandTotal,
        billId: billRecord.id,
        billNumber: billRecord.billNumber,
        createdAt: now,
      };
    }
  }

  // 3. Persist locally immediately (zero blocking)
  let updatedBills = [billRecord, ...existingBills];
  writeStore(STORAGE_KEYS.bills, updatedBills);
  writeStore(STORAGE_KEYS.products, updatedProducts);
  writeStore(STORAGE_KEYS.customers, updatedCustomers);
  let updatedKhata = readStore(STORAGE_KEYS.khata, []);
  if (khataTx) {
    updatedKhata = [khataTx, ...updatedKhata];
    writeStore(STORAGE_KEYS.khata, updatedKhata);
  }

  // 4. Queue for cloud sync & try flushing if online
  enqueueSyncOperation({
    kind: 'bill_bundle',
    shopId,
    payload: {
      bill: billRecord,
      changedProducts,
      updatedCustomer,
      khataTx,
    },
  });

  const syncResult = await flushSyncQueue({
    isOnline,
    remoteSyncFn: remoteSyncFn || applyOperationToFirestore,
  });
  updatedBills = syncResult.bills;
  const finalBill = updatedBills.find((b) => b.id === billRecord.id) || billRecord;

  return {
    bill: finalBill,
    bills: updatedBills,
    products: updatedProducts,
    customers: updatedCustomers,
    khataTransactions: updatedKhata,
    pendingSyncCount: syncResult.remainingCount,
  };
}
