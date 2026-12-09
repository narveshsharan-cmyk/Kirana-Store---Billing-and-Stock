// Bill formatting and sharing helpers:
// 1. Clean WhatsApp text receipt (`wa.me` link)
// 2. Clean PDF invoice using jsPDF + Web Share API (with download fallback)

import { jsPDF } from 'jspdf';
import { formatQtyWithUnit, round2 } from './gst.js';

function formatDateTime(isoString) {
  const date = isoString ? new Date(isoString) : new Date();
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPaymentLabel(mode, lang = 'en') {
  if (lang === 'hi') {
    if (mode === 'upi') return 'UPI';
    if (mode === 'udhaar') return 'उधार (Khata)';
    return 'नकद (Cash)';
  }
  if (mode === 'upi') return 'UPI';
  if (mode === 'udhaar') return 'Udhaar (Credit)';
  return 'Cash';
}

/**
 * Format a clean WhatsApp receipt message with itemized quantities, GST, discount, and total.
 */
export function formatWhatsAppBillText(bill, shop, lang = 'en') {
  const isHi = lang === 'hi';
  const lines = [];

  lines.push(`*${shop?.shopName || 'Kirana Store'}*`);
  if (shop?.phone) lines.push(`Ph: ${shop.phone}`);
  lines.push('------------------------------');
  lines.push(
    isHi
      ? `बिल नं: *${bill.billNumber}*`
      : `Bill No: *${bill.billNumber}*`
  );
  lines.push(
    isHi
      ? `तारीख: ${formatDateTime(bill.createdAt)}`
      : `Date: ${formatDateTime(bill.createdAt)}`
  );
  if (bill.customerName) {
    lines.push(
      isHi ? `ग्राहक: ${bill.customerName}` : `Customer: ${bill.customerName}`
    );
  }
  lines.push('------------------------------');

  for (const item of bill.items) {
    const qtyText = formatQtyWithUnit(item.qty, item.unit);
    const gstNote = item.gstPercent > 0 ? ` (GST ${item.gstPercent}%)` : '';
    lines.push(
      `• ${item.name} — ${qtyText} × ₹${round2(item.sellingPrice)} = *₹${round2(
        item.lineTotal
      )}*${gstNote}`
    );
  }

  lines.push('------------------------------');
  lines.push(
    isHi
      ? `कुल (Subtotal): ₹${round2(bill.subtotal)}`
      : `Subtotal: ₹${round2(bill.subtotal)}`
  );

  if (bill.discountAmount > 0) {
    lines.push(
      isHi
        ? `छूट (Discount): -₹${round2(bill.discountAmount)}`
        : `Discount: -₹${round2(bill.discountAmount)}`
    );
  }

  if (bill.gstTotal > 0) {
    const gstModeNote =
      bill.gstMode === 'inclusive'
        ? isHi
          ? ' (MRP में शामिल)'
          : ' (incl. in MRP)'
        : '';
    lines.push(
      isHi
        ? `कुल GST: ₹${round2(bill.gstTotal)}${gstModeNote}`
        : `Total GST: ₹${round2(bill.gstTotal)}${gstModeNote}`
    );
  }

  lines.push(
    isHi
      ? `*कुल देय राशि: ₹${round2(bill.grandTotal)}*`
      : `*Grand Total: ₹${round2(bill.grandTotal)}*`
  );
  lines.push(
    isHi
      ? `भुगतान: ${formatPaymentLabel(bill.paymentMode, 'hi')}`
      : `Payment: ${formatPaymentLabel(bill.paymentMode, 'en')}`
  );
  lines.push('------------------------------');
  lines.push(isHi ? 'धन्यवाद! फिर पधारें 🙏' : 'Thank you for shopping with us! 🙏');

  return lines.join('\n');
}

/**
 * Clean a 10-digit Indian phone number into international WhatsApp format (91XXXXXXXXXX).
 */
export function normalizeIndianPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  return digits;
}

export function buildWhatsAppUrl(text, phone = '') {
  const encoded = encodeURIComponent(text);
  const cleanPhone = normalizeIndianPhone(phone);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/**
 * Format a polite WhatsApp Khata payment reminder for a customer.
 */
export function formatWhatsAppReminderText(customer, shop, lang = 'en') {
  const balance = round2(Number(customer?.currentBalance) || 0).toFixed(2);
  const shopName = shop?.shopName || 'Kirana Store';
  if (lang === 'hi') {
    const upiNote = shop?.upiId ? `\nUPI ID: ${shop.upiId}` : '';
    return `नमस्ते ${customer.name} जी,\n*${shopName}* में आपका बकाया उधार *₹${balance}* है। कृपया समय मिलने पर भुगतान करें।${upiNote}\nधन्यवाद 🙏`;
  }
  const upiNote = shop?.upiId ? `\nUPI ID: ${shop.upiId}` : '';
  return `Hello ${customer.name},\nYour pending Khata balance at *${shopName}* is *₹${balance}*. Please pay at your convenience.${upiNote}\nThank you! 🙏`;
}

/**
 * Generate a crisp A5 PDF invoice (note: jsPDF built-in Helvetica renders ASCII cleanly,
 * so we strip non-Latin characters in PDF labels while keeping English names/prices legible).
 */
export function createBillPdfBlob(bill, shop) {
  // Using A5 portrait (148 x 210 mm) — ideal for mobile viewing and small thermal/A5 prints
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });

  let y = 14;
  const pageWidth = 148;
  const left = 10;
  const right = pageWidth - 10;

  // Shop header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(shop?.shopName || 'Kirana Store', pageWidth / 2, y, { align: 'center' });
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (shop?.phone) {
    doc.text(`Phone: ${shop.phone}`, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }
  if (shop?.upiId) {
    doc.text(`UPI ID: ${shop.upiId}`, pageWidth / 2, y, { align: 'center' });
    y += 5;
  }

  doc.line(left, y, right, y);
  y += 6;

  // Bill metadata
  doc.setFontSize(9.5);
  doc.text(`Bill No: ${bill.billNumber}`, left, y);
  doc.text(`Date: ${formatDateTime(bill.createdAt)}`, right, y, { align: 'right' });
  y += 5;

  if (bill.customerName) {
    doc.text(`Customer: ${bill.customerName}`, left, y);
    y += 5;
  }
  doc.text(`Payment: ${formatPaymentLabel(bill.paymentMode, 'en')}`, left, y);
  y += 4;

  doc.line(left, y, right, y);
  y += 6;

  // Table Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Item', left, y);
  doc.text('Qty', 80, y, { align: 'right' });
  doc.text('GST', 102, y, { align: 'right' });
  doc.text('Amount', right, y, { align: 'right' });
  y += 3;
  doc.line(left, y, right, y);
  y += 5;

  // Table Rows
  doc.setFont('helvetica', 'normal');
  for (const item of bill.items) {
    // Keep ASCII-safe product title so jsPDF Helvetica never prints garbled glyphs for Hindi script
    const asciiName =
      String(item.name || '')
        .replace(/[^\x20-\x7E]/g, '')
        .replace(/\s*\/\s*$/, '')
        .trim() || 'Item';
    const shortName = asciiName.length > 30 ? `${asciiName.slice(0, 29)}...` : asciiName;
    const qtyText = formatQtyWithUnit(item.qty, item.unit);

    doc.text(shortName, left, y);
    doc.text(qtyText, 80, y, { align: 'right' });
    doc.text(`${item.gstPercent || 0}%`, 102, y, { align: 'right' });
    doc.text(`Rs.${round2(item.lineTotal).toFixed(2)}`, right, y, { align: 'right' });
    y += 6;

    // Start new page if invoice gets long
    if (y > 185) {
      doc.addPage();
      y = 14;
    }
  }

  doc.line(left, y, right, y);
  y += 6;

  // Totals
  doc.setFontSize(9.5);
  doc.text('Subtotal:', 95, y);
  doc.text(`Rs.${round2(bill.subtotal).toFixed(2)}`, right, y, { align: 'right' });
  y += 5;

  if (bill.discountAmount > 0) {
    doc.text('Discount:', 95, y);
    doc.text(`-Rs.${round2(bill.discountAmount).toFixed(2)}`, right, y, {
      align: 'right',
    });
    y += 5;
  }

  if (bill.gstTotal > 0) {
    const gstLabel =
      bill.gstMode === 'inclusive' ? 'GST (incl.):' : 'GST Total:';
    doc.text(gstLabel, 95, y);
    doc.text(`Rs.${round2(bill.gstTotal).toFixed(2)}`, right, y, {
      align: 'right',
    });
    y += 5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Grand Total:', 90, y + 1);
  doc.text(`Rs.${round2(bill.grandTotal).toFixed(2)}`, right, y + 1, {
    align: 'right',
  });
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Thank you! Visit again.', pageWidth / 2, y, { align: 'center' });

  const blob = doc.output('blob');
  const fileName = `${bill.billNumber || 'KiranaBill'}.pdf`;
  return { blob, fileName };
}

/**
 * Share the PDF bill directly via Android's native share sheet (which opens WhatsApp with PDF attached).
 * If the browser does not support sharing files (common on desktop), download the PDF instead.
 */
export async function shareOrDownloadBillPdf(bill, shop, lang = 'en') {
  const { blob, fileName } = createBillPdfBlob(bill, shop);
  const file = new File([blob], fileName, { type: 'application/pdf' });

  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title: `${shop?.shopName || 'KiranaPOS'} - ${bill.billNumber}`,
      text: formatWhatsAppBillText(bill, shop, lang),
      files: [file],
    });
    return { sharedNatively: true, fileName };
  }

  // Fallback: trigger PDF file download
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { sharedNatively: false, fileName };
}
