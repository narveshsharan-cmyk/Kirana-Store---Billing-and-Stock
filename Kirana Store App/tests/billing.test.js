import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  calculateBillSummary,
  calculateItemTotals,
  formatQtyWithUnit,
  gramsToKg,
  kgToGrams,
} from '../src/lib/gst.js';
import {
  deleteProduct,
  flushSyncQueue,
  getPendingSyncCount,
  loadBills,
  loadCustomers,
  loadKhataTransactions,
  loadProducts,
  recordCustomerRepayment,
  recordManualUdhaar,
  saveBillAndReduceStock,
  saveCustomer,
  saveProduct,
} from '../src/lib/storage.js';
import {
  buildWhatsAppUrl,
  formatWhatsAppBillText,
  formatWhatsAppReminderText,
} from '../src/lib/billShare.js';
import {
  computeInventoryAlerts,
  computeSalesReport,
  toLocalDateKey,
  toLocalMonthKey,
} from '../src/lib/reports.js';
import { buildExcelBackupWorkbook } from '../src/lib/excelBackup.js';

test('gramsToKg and kgToGrams convert loose weights cleanly', () => {
  assert.equal(gramsToKg(50), 0.05);
  assert.equal(gramsToKg(250), 0.25);
  assert.equal(gramsToKg(500), 0.5);
  assert.equal(gramsToKg(1250), 1.25);
  assert.equal(kgToGrams(0.25), 250);
  assert.equal(formatQtyWithUnit(0.25, 'kg'), '250 g');
  assert.equal(formatQtyWithUnit(2, 'kg'), '2 kg');
});

test('per-item GST calculates inclusive and exclusive modes accurately', () => {
  const inclusive = calculateItemTotals(
    { qty: 1, sellingPrice: 105, purchasePrice: 90, gstPercent: 5 },
    'inclusive'
  );
  assert.equal(inclusive.lineTotal, 105);
  assert.equal(inclusive.taxableAmount, 100);
  assert.equal(inclusive.gstAmount, 5);
  assert.equal(inclusive.lineProfit, 15);

  const exclusive = calculateItemTotals(
    { qty: 2, sellingPrice: 100, purchasePrice: 80, gstPercent: 18 },
    'exclusive'
  );
  assert.equal(exclusive.taxableAmount, 200);
  assert.equal(exclusive.gstAmount, 36);
  assert.equal(exclusive.lineTotal, 236);
  assert.equal(exclusive.lineProfit, 76);
});

test('bill summary handles mixed GST rates, flat & percent discounts, and clamping', () => {
  const flatSummary = calculateBillSummary({
    items: [
      {
        productId: 'p1',
        name: 'Loose Sugar',
        unit: 'kg',
        qty: gramsToKg(500), // 0.5 kg
        sellingPrice: 46,
        purchasePrice: 40,
        gstPercent: 5,
      },
      {
        productId: 'p2',
        name: 'Parle-G',
        unit: 'packet',
        qty: 2,
        sellingPrice: 10,
        purchasePrice: 8.5,
        gstPercent: 18,
      },
    ],
    discountType: 'flat',
    discountValue: 3,
    gstMode: 'inclusive',
  });

  // 0.5 * 46 = 23, 2 * 10 = 20 => subtotal 43, discount 3 => grandTotal 40
  assert.equal(flatSummary.subtotal, 43);
  assert.equal(flatSummary.discountAmount, 3);
  assert.equal(flatSummary.grandTotal, 40);
  assert.ok(flatSummary.gstTotal > 0);

  // Percentage discount & over-discount clamping
  const pctSummary = calculateBillSummary({
    items: [{ productId: 'p3', name: 'Oil', unit: 'litre', qty: 1, sellingPrice: 200, purchasePrice: 180, gstPercent: 0 }],
    discountType: 'percent',
    discountValue: 10,
    gstMode: 'inclusive',
  });
  assert.equal(pctSummary.discountAmount, 20);
  assert.equal(pctSummary.grandTotal, 180);

  const clamped = calculateBillSummary({
    items: [{ productId: 'p3', name: 'Oil', unit: 'litre', qty: 1, sellingPrice: 50, purchasePrice: 40, gstPercent: 0 }],
    discountType: 'flat',
    discountValue: 999,
    gstMode: 'inclusive',
  });
  assert.equal(clamped.discountAmount, 50);
  assert.equal(clamped.grandTotal, 0);
});

test('stock deduction handles decimal weights, duplicate lines, and zero-floor clamping', async () => {
  const { record: dal } = await saveProduct({
    name: 'Test Moong Dal',
    purchasePrice: 90,
    sellingPrice: 120,
    gstPercent: 0,
    stockQty: 1.0,
    unit: 'kg',
    lowStockLimit: 0.5,
  });

  // Bill 1: sell 250g + 500g in separate lines -> total 0.75 kg -> stock becomes 0.25 kg
  await saveBillAndReduceStock({
    billData: {
      items: [
        { productId: dal.id, name: dal.name, unit: 'kg', qty: gramsToKg(250), lineTotal: 30, lineProfit: 7.5 },
        { productId: dal.id, name: dal.name, unit: 'kg', qty: gramsToKg(500), lineTotal: 60, lineProfit: 15 },
      ],
      subtotal: 90,
      discountAmount: 0,
      gstTotal: 0,
      grandTotal: 90,
      estimatedProfit: 22.5,
      paymentMode: 'cash',
    },
  });

  let latestDal = (await loadProducts()).find((p) => p.id === dal.id);
  assert.equal(latestDal.stockQty, 0.25);

  // Bill 2: sell 500g when only 0.25 kg recorded -> stock clamps cleanly to 0 (no negative stock)
  await saveBillAndReduceStock({
    billData: {
      items: [
        { productId: dal.id, name: dal.name, unit: 'kg', qty: gramsToKg(500), lineTotal: 60, lineProfit: 15 },
      ],
      subtotal: 60,
      discountAmount: 0,
      gstTotal: 0,
      grandTotal: 60,
      estimatedProfit: 15,
      paymentMode: 'cash',
    },
  });

  latestDal = (await loadProducts()).find((p) => p.id === dal.id);
  assert.equal(latestDal.stockQty, 0);

  await deleteProduct(dal.id);
});

test('offline bills save locally, queue for sync, and flush cleanly when connection returns', async () => {
  // Drain any previous queue items first
  await flushSyncQueue({ isOnline: true, remoteSyncFn: async () => {} });

  const { record: atta } = await saveProduct(
    {
      name: 'Offline Atta 5kg',
      purchasePrice: 180,
      sellingPrice: 210,
      gstPercent: 0,
      stockQty: 8,
      unit: 'packet',
    },
    'local_shop',
    { isOnline: false }
  );

  // Save a bill while offline
  const offlineRes = await saveBillAndReduceStock({
    billData: {
      items: [
        { productId: atta.id, name: atta.name, unit: 'packet', qty: 2, lineTotal: 420, lineProfit: 60 },
      ],
      subtotal: 420,
      discountAmount: 0,
      gstTotal: 0,
      grandTotal: 420,
      estimatedProfit: 60,
      paymentMode: 'cash',
    },
    isOnline: false,
  });

  assert.equal(offlineRes.bill.syncStatus, 'pending');
  assert.ok(getPendingSyncCount() >= 2);
  const afterOfflineStock = (await loadProducts()).find((p) => p.id === atta.id);
  assert.equal(afterOfflineStock.stockQty, 6);

  // Simulate flaky sync failure first: queue stays intact
  const failedFlush = await flushSyncQueue({
    isOnline: true,
    remoteSyncFn: async () => {
      throw new Error('Slow 2G timeout');
    },
  });
  assert.ok(failedFlush.remainingCount >= 2);
  assert.equal(failedFlush.error, 'Slow 2G timeout');

  // Now connection returns and remote sync succeeds
  const syncedOps = [];
  const successFlush = await flushSyncQueue({
    isOnline: true,
    remoteSyncFn: async (op) => {
      syncedOps.push(op.kind);
    },
  });

  assert.equal(successFlush.remainingCount, 0);
  assert.equal(getPendingSyncCount(), 0);
  assert.ok(syncedOps.includes('bill_bundle'));
  const syncedBill = successFlush.bills.find((b) => b.id === offlineRes.bill.id);
  assert.equal(syncedBill.syncStatus, 'synced');

  await deleteProduct(atta.id);
});

test('product CRUD, loose weight billing, udhaar ledger, and Excel backup work end-to-end', async () => {
  await flushSyncQueue({ isOnline: true, remoteSyncFn: async () => {} });
  const initialProducts = await loadProducts();
  assert.ok(initialProducts.length >= 5);

  const { record: added } = await saveProduct({
    name: 'Test Basmati Rice',
    barcode: '8909999000001',
    purchasePrice: 80,
    sellingPrice: 100,
    gstPercent: 5,
    stockQty: 10,
    unit: 'kg',
  });
  assert.equal(added.stockQty, 10);

  await saveProduct({ ...added, sellingPrice: 110 });
  const afterEdit = (await loadProducts()).find((p) => p.id === added.id);
  assert.equal(afterEdit.sellingPrice, 110);

  const { record: customer } = await saveCustomer({
    name: 'Suresh Verma',
    phone: '9811223344',
  });

  const summary = calculateBillSummary({
    items: [
      {
        productId: added.id,
        name: afterEdit.name,
        unit: 'kg',
        qty: gramsToKg(500),
        sellingPrice: afterEdit.sellingPrice,
        purchasePrice: afterEdit.purchasePrice,
        gstPercent: afterEdit.gstPercent,
      },
    ],
    gstMode: 'inclusive',
  });

  const result = await saveBillAndReduceStock({
    billData: {
      items: summary.items,
      subtotal: summary.subtotal,
      discountAmount: 0,
      gstTotal: summary.gstTotal,
      gstMode: 'inclusive',
      grandTotal: summary.grandTotal,
      estimatedProfit: summary.estimatedProfit,
      paymentMode: 'udhaar',
      customerId: customer.id,
      customerName: customer.name,
    },
  });

  assert.equal(result.bill.grandTotal, 55);
  const updatedRice = (await loadProducts()).find((p) => p.id === added.id);
  assert.equal(updatedRice.stockQty, 9.5);

  const updatedCust = (await loadCustomers()).find((c) => c.id === customer.id);
  assert.equal(updatedCust.currentBalance, 55);

  const repayRes = await recordCustomerRepayment({
    customerId: customer.id,
    amount: 25,
    paymentMode: 'cash',
  });
  assert.equal(repayRes.customer.currentBalance, 30);

  await recordManualUdhaar({
    customerId: customer.id,
    amount: 70,
    note: 'Old khata balance',
  });
  const ledger = (await loadKhataTransactions()).filter(
    (t) => t.customerId === customer.id
  );
  assert.equal(ledger.length, 3);
  const custFinal = (await loadCustomers()).find((c) => c.id === customer.id);
  assert.equal(custFinal.currentBalance, 100);

  const reminderHi = formatWhatsAppReminderText(
    custFinal,
    { shopName: 'Gupta Kirana', upiId: 'gupta@upi' },
    'hi'
  );
  assert.match(reminderHi, /100\.00/);
  assert.match(reminderHi, /gupta@upi/);

  const waText = formatWhatsAppBillText(result.bill, { shopName: 'Gupta Kirana' }, 'hi');
  assert.match(waText, /500 g/);
  assert.match(buildWhatsAppUrl(waText, '9811223344'), /^https:\/\/wa\.me\/919811223344\?text=/);

  // Verify Excel multi-sheet workbook generation
  const allProducts = await loadProducts();
  const allBills = await loadBills();
  const allCustomers = await loadCustomers();
  const allKhata = await loadKhataTransactions();
  const wb = buildExcelBackupWorkbook({
    products: allProducts,
    bills: allBills,
    customers: allCustomers,
    khataTransactions: allKhata,
  });
  assert.deepEqual(wb.SheetNames, [
    'Products',
    'Bills',
    'Khata_Customers',
    'Khata_Ledger',
  ]);
  const billRows = XLSX.utils.sheet_to_json(wb.Sheets.Bills);
  assert.equal(billRows.length, allBills.length);

  const remaining = await deleteProduct(added.id);
  assert.equal(remaining.some((p) => p.id === added.id), false);
});

test('low-stock/expiry alerts and daily/monthly sales reports compute accurately', () => {
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const inFiveDays = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const sampleProducts = [
    { id: 'p1', name: 'Milk', stockQty: 0, lowStockLimit: 5, expiryDate: yesterday },
    { id: 'p2', name: 'Bread', stockQty: 5, lowStockLimit: 5, expiryDate: inFiveDays }, // equal to threshold triggers alert
    { id: 'p3', name: 'Rice', stockQty: 6, lowStockLimit: 5, expiryDate: '' }, // above threshold does not
  ];

  const alerts = computeInventoryAlerts(sampleProducts, 15);
  assert.equal(alerts.lowStockItems.length, 2);
  assert.equal(alerts.lowStockItems[0].id, 'p1');
  assert.equal(alerts.lowStockItems[1].id, 'p2');
  assert.equal(alerts.expiringItems.length, 2);
  assert.equal(alerts.expiringItems[0].expStatus, 'expired');
  assert.equal(alerts.expiringItems[1].expStatus, 'soon');

  const todayIso = new Date().toISOString();
  const sampleBills = [
    {
      id: 'b1',
      grandTotal: 150,
      estimatedProfit: 30,
      paymentMode: 'cash',
      createdAt: todayIso,
      items: [
        { productId: 'p3', name: 'Rice', unit: 'kg', qty: 1.5, lineTotal: 150, lineProfit: 30 },
      ],
    },
    {
      id: 'b2',
      grandTotal: 50,
      estimatedProfit: 10,
      paymentMode: 'upi',
      createdAt: todayIso,
      items: [
        { productId: 'p2', name: 'Bread', unit: 'packet', qty: 2, lineTotal: 50, lineProfit: 10 },
      ],
    },
  ];

  const daily = computeSalesReport(sampleBills, sampleProducts, {
    period: 'daily',
    dateKey: toLocalDateKey(),
  });
  assert.equal(daily.billCount, 2);
  assert.equal(daily.totalSales, 200);
  assert.equal(daily.totalProfit, 40);
  assert.equal(daily.cashTotal, 150);
  assert.equal(daily.upiTotal, 50);
  assert.equal(daily.topSellingItems[0].name, 'Rice');
  assert.equal(daily.runningOutItems.length, 2);
  assert.equal(daily.chartData.length, 7);

  const monthly = computeSalesReport(sampleBills, sampleProducts, {
    period: 'monthly',
    monthKey: toLocalMonthKey(),
  });
  assert.equal(monthly.totalSales, 200);
  assert.equal(monthly.chartData.length, 5);
});
