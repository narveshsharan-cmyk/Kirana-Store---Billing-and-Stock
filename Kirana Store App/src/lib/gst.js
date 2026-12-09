// Pure billing, GST, and loose-weight calculation helpers.
// Kept free of browser/Firebase dependencies so they are easy to read and unit test.

/**
 * Round rupees/paise cleanly to 2 decimal places to avoid JS float issues like 0.1 + 0.2 = 0.30000000000000004.
 */
export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/**
 * Round stock quantities (kg / litre) cleanly to 3 decimal places (nearest gram / ml).
 */
export function round3(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
}

/**
 * Convert grams to kilograms for loose items (e.g. 250g -> 0.25 kg).
 */
export function gramsToKg(grams) {
  const numericGrams = Number(grams) || 0;
  return round3(Math.max(0, numericGrams / 1000));
}

/**
 * Convert kilograms to grams for display in the weight picker (e.g. 0.25 kg -> 250 g).
 */
export function kgToGrams(kg) {
  const numericKg = Number(kg) || 0;
  return Math.round(Math.max(0, numericKg * 1000));
}

/**
 * Format a quantity cleanly for display (e.g. 0.25 kg -> "250 g (0.25 kg)" or "2 kg").
 */
export function formatQtyWithUnit(qty, unit) {
  const n = round3(qty);
  if (unit === 'kg' && n > 0 && n < 1) {
    return `${kgToGrams(n)} g`;
  }
  return `${n} ${unit}`;
}

/**
 * Calculate price, GST, and estimated profit for a single bill item.
 *
 * Why two GST modes?
 * - 'inclusive' (most common in Indian kirana stores): The sellingPrice (MRP) already includes GST.
 *   Example: ₹105 MRP at 5% GST -> taxable base = 105 / 1.05 = ₹100, GST = ₹5, customer pays ₹105.
 * - 'exclusive': GST is added on top of sellingPrice.
 *   Example: ₹100 price at 5% GST -> taxable base = ₹100, GST = ₹5, customer pays ₹105.
 */
export function calculateItemTotals(item, gstMode = 'inclusive') {
  const qty = Number(item.qty) || 0;
  const sellingPrice = Number(item.sellingPrice) || 0;
  const purchasePrice = Number(item.purchasePrice) || 0;
  const gstPercent = Number(item.gstPercent) || 0;

  const baseAmount = round2(sellingPrice * qty);

  let taxableAmount = baseAmount;
  let gstAmount = 0;
  let lineTotal = baseAmount;

  if (gstPercent > 0) {
    if (gstMode === 'exclusive') {
      taxableAmount = baseAmount;
      gstAmount = round2((baseAmount * gstPercent) / 100);
      lineTotal = round2(taxableAmount + gstAmount);
    } else {
      // GST is already inside the MRP, so extract the GST portion without inflating the price
      taxableAmount = round2(baseAmount / (1 + gstPercent / 100));
      gstAmount = round2(baseAmount - taxableAmount);
      lineTotal = baseAmount;
    }
  }

  const lineCost = round2(purchasePrice * qty);
  const lineProfit = round2(lineTotal - lineCost);

  return {
    qty: round3(qty),
    gstPercent,
    taxableAmount,
    gstAmount,
    lineTotal,
    lineProfit,
  };
}

/**
 * Calculate complete bill totals from cart items, discount, and GST mode.
 */
export function calculateBillSummary({
  items = [],
  discountType = 'flat', // 'flat' (₹) or 'percent' (%)
  discountValue = 0,
  gstMode = 'inclusive',
}) {
  const computedItems = items.map((item) => {
    const calc = calculateItemTotals(item, gstMode);
    return {
      ...item,
      ...calc,
    };
  });

  const subtotalBeforeDiscount = round2(
    computedItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  const gstTotal = round2(
    computedItems.reduce((sum, item) => sum + item.gstAmount, 0)
  );
  const rawProfit = round2(
    computedItems.reduce((sum, item) => sum + item.lineProfit, 0)
  );

  const numericDiscount = Math.max(0, Number(discountValue) || 0);
  let discountAmount = 0;
  if (discountType === 'percent') {
    const clampedPct = Math.min(100, numericDiscount);
    discountAmount = round2((subtotalBeforeDiscount * clampedPct) / 100);
  } else {
    discountAmount = round2(Math.min(subtotalBeforeDiscount, numericDiscount));
  }

  const grandTotal = round2(Math.max(0, subtotalBeforeDiscount - discountAmount));
  const estimatedProfit = round2(rawProfit - discountAmount);

  return {
    items: computedItems,
    subtotal: subtotalBeforeDiscount,
    discountAmount,
    gstTotal,
    grandTotal,
    estimatedProfit,
  };
}
