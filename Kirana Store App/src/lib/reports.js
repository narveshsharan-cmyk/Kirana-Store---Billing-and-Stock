// Pure sales & inventory reporting helpers for Daily and Monthly views.

import { round2, round3 } from './gst.js';

/**
 * Determine if a product is expired, expiring soon, or ok.
 */
export function getExpiryStatus(expiryDate, warningDays = 15) {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'expired';
  if (diffDays <= warningDays) return 'soon';
  return 'ok';
}

/**
 * Collect low-stock/out-of-stock and expired/expiring-soon alerts for Home & Stock screens.
 */
export function computeInventoryAlerts(products = [], warningDays = 15) {
  const lowStockItems = [];
  const expiringItems = [];

  for (const p of products) {
    if (Number(p.stockQty) <= Number(p.lowStockLimit ?? 5)) {
      lowStockItems.push(p);
    }
    const expStatus = getExpiryStatus(p.expiryDate, warningDays);
    if (expStatus === 'expired' || expStatus === 'soon') {
      expiringItems.push({ ...p, expStatus });
    }
  }

  return {
    lowStockItems: lowStockItems.sort(
      (a, b) => Number(a.stockQty) - Number(b.stockQty)
    ),
    expiringItems: expiringItems.sort((a, b) =>
      String(a.expiryDate).localeCompare(String(b.expiryDate))
    ),
  };
}

/**
 * Format a JS Date into YYYY-MM-DD in local time.
 */
export function toLocalDateKey(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format a JS Date into YYYY-MM in local time.
 */
export function toLocalMonthKey(dateInput) {
  return toLocalDateKey(dateInput).slice(0, 7);
}

/**
 * Compute daily or monthly sales summary, profit, payment breakdown, top-selling items,
 * low-stock items, and chart buckets.
 *
 * - For 'daily': filters bills for `dateKey` (defaults to today) and builds a 7-day chart ending on `dateKey`.
 * - For 'monthly': filters bills for `monthKey` (defaults to current month) and builds weekly buckets (W1..W5) for the month.
 */
export function computeSalesReport(
  bills = [],
  products = [],
  { period = 'daily', dateKey = toLocalDateKey(), monthKey = toLocalMonthKey() } = {}
) {
  const filteredBills = bills.filter((bill) => {
    const key = toLocalDateKey(bill.createdAt);
    if (period === 'monthly') {
      return key.startsWith(monthKey);
    }
    return key === dateKey;
  });

  let totalSales = 0;
  let totalProfit = 0;
  let cashTotal = 0;
  let upiTotal = 0;
  let udhaarTotal = 0;

  const itemStats = new Map();

  for (const bill of filteredBills) {
    const grand = Number(bill.grandTotal) || 0;
    const profit = Number(bill.estimatedProfit) || 0;
    totalSales += grand;
    totalProfit += profit;

    if (bill.paymentMode === 'upi') upiTotal += grand;
    else if (bill.paymentMode === 'udhaar') udhaarTotal += grand;
    else cashTotal += grand;

    for (const item of bill.items || []) {
      const key = item.productId || item.name;
      const existing = itemStats.get(key) || {
        productId: key,
        name: item.name,
        unit: item.unit || 'piece',
        qtySold: 0,
        revenue: 0,
        profit: 0,
      };
      existing.qtySold = round3(existing.qtySold + (Number(item.qty) || 0));
      existing.revenue = round2(existing.revenue + (Number(item.lineTotal) || 0));
      existing.profit = round2(existing.profit + (Number(item.lineProfit) || 0));
      itemStats.set(key, existing);
    }
  }

  const topSellingItems = Array.from(itemStats.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  const runningOutItems = products
    .filter((p) => Number(p.stockQty) <= Number(p.lowStockLimit ?? 5))
    .sort((a, b) => Number(a.stockQty) - Number(b.stockQty));

  // Build chart buckets
  const chartData =
    period === 'monthly'
      ? buildMonthlyWeekBuckets(bills, monthKey)
      : buildLast7DaysBuckets(bills, dateKey);

  return {
    period,
    billCount: filteredBills.length,
    totalSales: round2(totalSales),
    totalProfit: round2(totalProfit),
    cashTotal: round2(cashTotal),
    upiTotal: round2(upiTotal),
    udhaarTotal: round2(udhaarTotal),
    topSellingItems,
    runningOutItems,
    chartData,
  };
}

function buildLast7DaysBuckets(bills, endDateKey) {
  const endDate = new Date(`${endDateKey}T00:00:00`);
  const buckets = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(endDate);
    d.setDate(endDate.getDate() - offset);
    const key = toLocalDateKey(d);
    const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    buckets.push({ key, label, sales: 0, profit: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const bill of bills) {
    const bKey = toLocalDateKey(bill.createdAt);
    const target = bucketMap.get(bKey);
    if (target) {
      target.sales = round2(target.sales + (Number(bill.grandTotal) || 0));
      target.profit = round2(target.profit + (Number(bill.estimatedProfit) || 0));
    }
  }
  return buckets;
}

function buildMonthlyWeekBuckets(bills, monthKey) {
  const buckets = [
    { key: 'W1', label: '1-7', sales: 0, profit: 0 },
    { key: 'W2', label: '8-14', sales: 0, profit: 0 },
    { key: 'W3', label: '15-21', sales: 0, profit: 0 },
    { key: 'W4', label: '22-28', sales: 0, profit: 0 },
    { key: 'W5', label: '29+', sales: 0, profit: 0 },
  ];

  for (const bill of bills) {
    const key = toLocalDateKey(bill.createdAt);
    if (!key.startsWith(monthKey)) continue;
    const day = Number(key.slice(8, 10)) || 1;
    const idx = Math.min(4, Math.floor((day - 1) / 7));
    buckets[idx].sales = round2(buckets[idx].sales + (Number(bill.grandTotal) || 0));
    buckets[idx].profit = round2(
      buckets[idx].profit + (Number(bill.estimatedProfit) || 0)
    );
  }
  return buckets;
}
