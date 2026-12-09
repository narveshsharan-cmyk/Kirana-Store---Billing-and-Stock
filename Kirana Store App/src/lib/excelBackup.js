// Export all shop data (Products, Bills, Khata Customers, Khata Ledger) to an Excel (.xlsx) workbook.

import * as XLSX from 'xlsx';
import { formatQtyWithUnit, round2 } from './gst.js';

/**
 * Build a multi-sheet XLSX workbook from shop records.
 * Separated from browser download so it can also be unit-tested in Node.
 */
export function buildExcelBackupWorkbook({
  products = [],
  bills = [],
  customers = [],
  khataTransactions = [],
}) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Products & Stock
  const productRows = products.map((p) => ({
    Name: p.name || '',
    Barcode: p.barcode || '',
    Purchase_Price_INR: round2(p.purchasePrice || 0),
    Selling_Price_INR: round2(p.sellingPrice || 0),
    GST_Percent: Number(p.gstPercent || 0),
    Stock_Qty: Number(p.stockQty || 0),
    Unit: p.unit || 'piece',
    Low_Stock_Alert_At: Number(p.lowStockLimit ?? 5),
    Expiry_Date: p.expiryDate || '',
  }));
  const wsProducts = XLSX.utils.json_to_sheet(
    productRows.length
      ? productRows
      : [{ Name: '', Barcode: '', Purchase_Price_INR: 0, Selling_Price_INR: 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products');

  // Sheet 2: Bills
  const billRows = bills.map((b) => ({
    Bill_No: b.billNumber || '',
    Date_Time: b.createdAt ? new Date(b.createdAt).toLocaleString('en-IN') : '',
    Payment_Mode: (b.paymentMode || '').toUpperCase(),
    Customer: b.customerName || '',
    Subtotal_INR: round2(b.subtotal || 0),
    Discount_INR: round2(b.discountAmount || 0),
    GST_INR: round2(b.gstTotal || 0),
    Grand_Total_INR: round2(b.grandTotal || 0),
    Estimated_Profit_INR: round2(b.estimatedProfit || 0),
    Sync_Status: b.syncStatus || 'synced',
    Items: (b.items || [])
      .map((it) => `${it.name} (${formatQtyWithUnit(it.qty, it.unit)})`)
      .join('; '),
  }));
  const wsBills = XLSX.utils.json_to_sheet(
    billRows.length
      ? billRows
      : [{ Bill_No: '', Date_Time: '', Grand_Total_INR: 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsBills, 'Bills');

  // Sheet 3: Khata Customers
  const customerRows = customers.map((c) => ({
    Customer_Name: c.name || '',
    Phone: c.phone || '',
    Balance_Owed_INR: round2(c.currentBalance || 0),
    Last_Activity: c.lastActivityAt
      ? new Date(c.lastActivityAt).toLocaleString('en-IN')
      : '',
  }));
  const wsCustomers = XLSX.utils.json_to_sheet(
    customerRows.length
      ? customerRows
      : [{ Customer_Name: '', Phone: '', Balance_Owed_INR: 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsCustomers, 'Khata_Customers');

  // Sheet 4: Khata Ledger Transactions
  const customerNameById = new Map(customers.map((c) => [c.id, c.name]));
  const khataRows = khataTransactions.map((t) => ({
    Date_Time: t.createdAt ? new Date(t.createdAt).toLocaleString('en-IN') : '',
    Customer: customerNameById.get(t.customerId) || t.customerId || '',
    Type: t.type === 'repayment' ? 'Repayment' : 'Udhaar',
    Amount_INR: round2(t.amount || 0),
    Payment_Mode: t.paymentMode ? t.paymentMode.toUpperCase() : '',
    Bill_No: t.billNumber || '',
    Note: t.note || '',
  }));
  const wsKhata = XLSX.utils.json_to_sheet(
    khataRows.length ? khataRows : [{ Date_Time: '', Customer: '', Amount_INR: 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsKhata, 'Khata_Ledger');

  return wb;
}

/**
 * Trigger an Excel (.xlsx) backup file download in the browser.
 */
export function downloadExcelBackup({
  products = [],
  bills = [],
  customers = [],
  khataTransactions = [],
  shopName = 'KiranaPOS',
}) {
  const wb = buildExcelBackupWorkbook({
    products,
    bills,
    customers,
    khataTransactions,
  });

  const safeName =
    String(shopName || 'KiranaPOS')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'KiranaPOS';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `${safeName}_Backup_${dateStamp}.xlsx`;

  XLSX.writeFile(wb, fileName);

  return {
    fileName,
    counts: {
      products: products.length,
      bills: bills.length,
      customers: customers.length,
      khataTransactions: khataTransactions.length,
    },
  };
}
