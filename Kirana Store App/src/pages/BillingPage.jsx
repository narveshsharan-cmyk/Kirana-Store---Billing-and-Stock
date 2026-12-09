import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  CheckCircle2,
  FileText,
  MessageCircle,
  Minus,
  Plus,
  Scale,
  Search,
  Trash2,
  UserPlus,
  X,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import {
  calculateBillSummary,
  formatQtyWithUnit,
  gramsToKg,
  kgToGrams,
  round2,
  round3,
} from '../lib/gst.js';
import {
  buildWhatsAppUrl,
  formatWhatsAppBillText,
  shareOrDownloadBillPdf,
} from '../lib/billShare.js';
import { computeInventoryAlerts } from '../lib/reports.js';
import { getUnitLabel } from '../i18n/labels.js';

export default function BillingPage({
  products,
  customers,
  shop,
  labels,
  lang,
  onOpenScanner,
  onSaveBill,
  onAddCustomer,
  onGoToStock,
}) {
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [cart, setCart] = useState([]); // [{ productId, name, unit, purchasePrice, sellingPrice, gstPercent, qty, stockQty }]
  const [discountType, setDiscountType] = useState('flat');
  const [discountValue, setDiscountValue] = useState('');
  const [gstMode, setGstMode] = useState(shop?.defaultGstMode || 'inclusive');
  const [paymentMode, setPaymentMode] = useState('cash'); // 'cash' | 'upi' | 'udhaar'
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [upiQrDataUrl, setUpiQrDataUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSavingBill, setIsSavingBill] = useState(false);

  // Loose weight modal state (for kg items)
  const [weightModal, setWeightModal] = useState({
    open: false,
    product: null,
    grams: '500',
    kg: '0.5',
    editingExisting: false,
  });

  // Saved bill receipt modal
  const [savedBill, setSavedBill] = useState(null);
  const [sharePhone, setSharePhone] = useState('');
  const [pdfNotice, setPdfNotice] = useState('');

  const summary = useMemo(
    () =>
      calculateBillSummary({
        items: cart,
        discountType,
        discountValue: Number(discountValue) || 0,
        gstMode,
      }),
    [cart, discountType, discountValue, gstMode]
  );

  // Generate UPI QR code whenever UPI is selected and total > 0
  useEffect(() => {
    let active = true;
    async function buildQr() {
      if (paymentMode !== 'upi' || !shop?.upiId || summary.grandTotal <= 0) {
        setUpiQrDataUrl('');
        return;
      }
      const upiUrl = `upi://pay?pa=${encodeURIComponent(
        shop.upiId
      )}&pn=${encodeURIComponent(shop.shopName || 'Kirana Store')}&am=${summary.grandTotal.toFixed(
        2
      )}&cu=INR`;
      try {
        const url = await QRCode.toDataURL(upiUrl, { width: 180, margin: 1 });
        if (active) setUpiQrDataUrl(url);
      } catch {
        if (active) setUpiQrDataUrl('');
      }
    }
    buildQr();
    return () => {
      active = false;
    };
  }, [paymentMode, shop?.upiId, shop?.shopName, summary.grandTotal]);

  const matchingProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return products.slice(0, 8);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
    );
  }, [products, searchText]);

  function openLooseWeightPicker(product, existingQtyKg = 0.5, editingExisting = false) {
    const startKg = existingQtyKg > 0 ? existingQtyKg : 0.5;
    setWeightModal({
      open: true,
      product,
      kg: String(round3(startKg)),
      grams: String(kgToGrams(startKg)),
      editingExisting,
    });
  }

  function addOrIncrementProduct(product, customQty = 1) {
    setErrorMsg('');
    if (product.unit === 'kg' && customQty === null) {
      const existing = cart.find((item) => item.productId === product.id);
      openLooseWeightPicker(product, existing ? existing.qty : 0.5, Boolean(existing));
      return;
    }

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.productId === product.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, qty: round3(item.qty + customQty) } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          purchasePrice: Number(product.purchasePrice) || 0,
          sellingPrice: Number(product.sellingPrice) || 0,
          gstPercent: Number(product.gstPercent) || 0,
          stockQty: Number(product.stockQty) || 0,
          qty: round3(customQty),
        },
      ];
    });
  }

  function handleSelectProduct(product) {
    // Loose kg items open the kg/grams selector so shopkeeper can pick 250g, 500g, 1.5kg, etc.
    if (product.unit === 'kg') {
      addOrIncrementProduct(product, null);
    } else {
      addOrIncrementProduct(product, 1);
    }
    setSearchText('');
  }

  function handleScanToAdd() {
    onOpenScanner((scannedCode) => {
      const match = products.find((p) => p.barcode === scannedCode);
      if (!match) {
        setSearchText(scannedCode);
        setErrorMsg(`No product found for barcode #${scannedCode}`);
        return;
      }
      if (match.unit === 'kg') {
        addOrIncrementProduct(match, null);
      } else {
        addOrIncrementProduct(match, 1);
      }
    });
  }

  function handleSetCartQty(productId, nextQty) {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, qty: round3(nextQty) } : item
      )
    );
  }

  function handleConfirmLooseWeight(e) {
    e.preventDefault();
    const kgVal = round3(Number(weightModal.kg) || 0);
    if (kgVal <= 0 || !weightModal.product) return;

    const product = weightModal.product;
    setCart((prev) => {
      const exists = prev.some((item) => item.productId === product.id);
      if (exists) {
        return prev.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                qty: weightModal.editingExisting ? kgVal : round3(item.qty + kgVal),
              }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unit: product.unit,
          purchasePrice: Number(product.purchasePrice) || 0,
          sellingPrice: Number(product.sellingPrice) || 0,
          gstPercent: Number(product.gstPercent) || 0,
          stockQty: Number(product.stockQty) || 0,
          qty: kgVal,
        },
      ];
    });
    setWeightModal({
      open: false,
      product: null,
      grams: '500',
      kg: '0.5',
      editingExisting: false,
    });
  }

  async function handleQuickAddCustomer(e) {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    const saved = await onAddCustomer({
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim(),
      currentBalance: 0,
    });
    setSelectedCustomerId(saved.id);
    setNewCustomerName('');
    setNewCustomerPhone('');
    setShowQuickCustomer(false);
  }

  async function handleSaveBill() {
    setErrorMsg('');
    if (cart.length === 0) return;

    let customer = null;
    if (paymentMode === 'udhaar') {
      customer = customers.find((c) => c.id === selectedCustomerId);
      if (!customer) {
        setErrorMsg(labels.needCustomerForUdhaar);
        return;
      }
    }

    const billPayload = {
      items: summary.items,
      subtotal: summary.subtotal,
      discountAmount: summary.discountAmount,
      gstTotal: summary.gstTotal,
      gstMode,
      grandTotal: summary.grandTotal,
      estimatedProfit: summary.estimatedProfit,
      paymentMode,
      customerId: customer ? customer.id : '',
      customerName: customer ? customer.name : '',
    };

    setIsSavingBill(true);
    try {
      const result = await onSaveBill(billPayload);
      setSavedBill(result.bill);
      setSharePhone(customer?.phone || '');
      setPdfNotice('');
      setCart([]);
      setDiscountValue('');
      setPaymentMode('cash');
      setSelectedCustomerId('');
    } catch (err) {
      setErrorMsg(err?.message || labels.errorGeneric);
    } finally {
      setIsSavingBill(false);
    }
  }

  function handleShareWhatsAppText() {
    if (!savedBill) return;
    const text = formatWhatsAppBillText(savedBill, shop, lang);
    const url = buildWhatsAppUrl(text, sharePhone);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleSharePdf() {
    if (!savedBill) return;
    setPdfNotice('');
    try {
      const res = await shareOrDownloadBillPdf(savedBill, shop, lang);
      if (!res.sharedNatively) {
        setPdfNotice(labels.pdfFallbackNote);
      }
    } catch {
      // User cancelled native share sheet — no error needed
    }
  }

  const alerts = useMemo(
    () => computeInventoryAlerts(products, shop?.expiryWarningDays ?? 15),
    [products, shop?.expiryWarningDays]
  );
  const hasAlerts =
    alerts.lowStockItems.length > 0 || alerts.expiringItems.length > 0;

  return (
    <div className="space-y-4 pb-28">
      {/* Home Screen Low-Stock & Expiry Alerts Banner */}
      {hasAlerts && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 shadow-2xs">
          <button
            type="button"
            onClick={() => setAlertsExpanded((v) => !v)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                  {labels.alertsBannerTitle}
                </p>
                <div className="mt-0.5 flex flex-wrap gap-2 text-xs font-bold">
                  {alerts.lowStockItems.length > 0 && (
                    <span className="rounded-md bg-red-100 px-2 py-0.5 text-red-800">
                      {labels.alertsLowCount.replace(
                        '{n}',
                        String(alerts.lowStockItems.length)
                      )}
                    </span>
                  )}
                  {alerts.expiringItems.length > 0 && (
                    <span className="rounded-md bg-amber-200 px-2 py-0.5 text-amber-950">
                      {labels.alertsExpCount.replace(
                        '{n}',
                        String(alerts.expiringItems.length)
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
            {alertsExpanded ? (
              <ChevronUp className="h-5 w-5 shrink-0 text-amber-800" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0 text-amber-800" />
            )}
          </button>

          {alertsExpanded && (
            <div className="mt-3 space-y-2 border-t border-amber-200 pt-2.5 text-xs">
              {alerts.lowStockItems.map((p) => (
                <div
                  key={`low_${p.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2"
                >
                  <span className="font-semibold text-slate-900">{p.name}</span>
                  <span
                    className={`font-bold ${
                      p.stockQty <= 0 ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {p.stockQty <= 0
                      ? labels.outOfStock
                      : `${p.stockQty} ${getUnitLabel(p.unit, lang)}`}
                  </span>
                </div>
              ))}

              {alerts.expiringItems.map((p) => (
                <div
                  key={`exp_${p.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2"
                >
                  <span className="font-semibold text-slate-900">{p.name}</span>
                  <span
                    className={`font-bold ${
                      p.expStatus === 'expired' ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {p.expStatus === 'expired'
                      ? `${labels.expired} (${p.expiryDate})`
                      : `${labels.expiresOn}: ${p.expiryDate}`}
                  </span>
                </div>
              ))}

              {onGoToStock && (
                <button
                  type="button"
                  onClick={onGoToStock}
                  className="mt-1 min-h-10 w-full rounded-xl bg-amber-800 text-xs font-bold text-white"
                >
                  {labels.viewAllInStock}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{labels.billingTitle}</h1>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => setCart([])}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-600"
          >
            {labels.clearBill}
          </button>
        )}
      </div>

      {/* Search + Camera Scan Bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={labels.searchBillingPlaceholder}
            className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 text-base focus:border-green-600 focus:outline-none"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              className="absolute right-2 top-2.5 flex h-7 w-7 items-center justify-center rounded-full text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleScanToAdd}
          className="flex min-h-12 items-center gap-1.5 rounded-xl bg-green-700 px-4 text-sm font-bold text-white shadow-sm active:bg-green-800"
        >
          <Camera className="h-5 w-5" />
          <span>{labels.scanItem}</span>
        </button>
      </div>

      {/* Quick-Pick Product Shelf */}
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {labels.tapToAdd}
        </p>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {matchingProducts.map((product) => (
            <button
              key={product.id}
              type="button"
              onClick={() => handleSelectProduct(product)}
              className="flex min-h-16 min-w-36 max-w-44 shrink-0 flex-col justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-2xs active:border-green-600 active:bg-green-50"
            >
              <span className="line-clamp-2 text-xs font-bold text-slate-900">
                {product.name}
              </span>
              <div className="mt-1.5 flex items-center justify-between gap-1 text-xs">
                <span className="font-bold text-green-700">
                  ₹{product.sellingPrice}/{product.unit === 'kg' ? 'kg' : getUnitLabel(product.unit, lang)}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    product.stockQty <= 0
                      ? 'bg-red-100 text-red-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {product.stockQty} {product.unit}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Cart Items */}
      {cart.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          {labels.cartEmpty}
        </div>
      ) : (
        <div className="space-y-2.5">
          {summary.items.map((item) => {
            const overStock = item.qty > item.stockQty;
            return (
              <div
                key={item.productId}
                className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-slate-900">{item.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      ₹{item.sellingPrice} / {getUnitLabel(item.unit, lang)}
                      {item.gstPercent > 0 && (
                        <span className="ml-2 font-medium text-slate-700">
                          • {labels.itemGst} {item.gstPercent}%: ₹{item.gstAmount.toFixed(2)}
                        </span>
                      )}
                    </p>
                    {overStock && (
                      <p className="mt-1 text-xs font-semibold text-amber-700">
                        {labels.stockWarning
                          .replace('{qty}', String(item.stockQty))
                          .replace('{unit}', item.unit)}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-base font-extrabold text-slate-900">
                      ₹{item.lineTotal.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Quantity controls */}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  {item.unit === 'kg' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const prod = products.find((p) => p.id === item.productId) || item;
                        openLooseWeightPicker(prod, item.qty, true);
                      }}
                      className="flex min-h-11 items-center gap-2 rounded-xl border border-green-700 bg-green-50 px-3 text-sm font-bold text-green-800"
                    >
                      <Scale className="h-4 w-4" />
                      <span>
                        {formatQtyWithUnit(item.qty, 'kg')} ({round3(item.qty)} kg)
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSetCartQty(item.productId, item.qty - 1)}
                        aria-label="Decrease quantity"
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 active:bg-slate-100"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-12 text-center text-base font-bold text-slate-900">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSetCartQty(item.productId, item.qty + 1)}
                        aria-label="Increase quantity"
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-green-700 bg-green-50 text-green-800 active:bg-green-100"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSetCartQty(item.productId, 0)}
                    aria-label={labels.delete}
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 active:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Checkout Controls (shown when cart has items) */}
      {cart.length > 0 && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          {/* Discount + GST Mode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {labels.discount}
              </label>
              <div className="flex">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder="0"
                  className="min-h-11 w-full rounded-l-xl border border-slate-300 px-2.5 text-sm focus:border-green-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDiscountType((prev) => (prev === 'flat' ? 'percent' : 'flat'))
                  }
                  className="min-h-11 shrink-0 rounded-r-xl border border-l-0 border-slate-300 bg-slate-100 px-3 text-xs font-bold text-slate-800"
                >
                  {discountType === 'flat' ? '₹' : '%'}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {labels.gstModeLabel}
              </label>
              <button
                type="button"
                onClick={() =>
                  setGstMode((prev) =>
                    prev === 'inclusive' ? 'exclusive' : 'inclusive'
                  )
                }
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-bold text-slate-800"
              >
                {gstMode === 'inclusive' ? labels.gstInclusive : labels.gstExclusive}
              </button>
            </div>
          </div>

          {/* Bill Summary */}
          <div className="space-y-1.5 border-t border-slate-100 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>{labels.subtotal}</span>
              <span>₹{summary.subtotal.toFixed(2)}</span>
            </div>
            {summary.discountAmount > 0 && (
              <div className="flex justify-between text-green-700">
                <span>{labels.discount}</span>
                <span>-₹{summary.discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>
                {labels.gstTotal} (
                {gstMode === 'inclusive' ? labels.gstInclusive : labels.gstExclusive})
              </span>
              <span>₹{summary.gstTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-extrabold text-slate-900">
              <span>{labels.grandTotal}</span>
              <span>₹{summary.grandTotal.toFixed(2)}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              {labels.paymentMethod}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'cash', label: labels.payCash },
                { id: 'upi', label: labels.payUpi },
                { id: 'udhaar', label: labels.payUdhaar },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`min-h-12 rounded-xl border text-sm font-bold transition-colors ${
                    paymentMode === m.id
                      ? 'border-green-700 bg-green-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* UPI QR Display */}
          {paymentMode === 'upi' && (
            <div className="rounded-xl bg-slate-50 p-3 text-center">
              {upiQrDataUrl ? (
                <div className="flex flex-col items-center gap-1.5">
                  <img
                    src={upiQrDataUrl}
                    alt="UPI Payment QR"
                    className="h-40 w-40 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <p className="text-xs font-medium text-slate-600">
                    {labels.upiScanHint} (₹{summary.grandTotal.toFixed(2)})
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600">{labels.upiNoIdHint}</p>
              )}
            </div>
          )}

          {/* Udhaar Customer Picker */}
          {paymentMode === 'udhaar' && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-900">
                  {labels.selectCustomer}
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer((v) => !v)}
                  className="flex min-h-9 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-bold text-amber-900 shadow-2xs"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{labels.quickAddCustomer}</span>
                </button>
              </div>

              {showQuickCustomer ? (
                <form onSubmit={handleQuickAddCustomer} className="space-y-2">
                  <input
                    type="text"
                    required
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                    placeholder={labels.customerName}
                    className="min-h-11 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      placeholder={labels.customerPhone}
                      className="min-h-11 flex-1 rounded-xl border border-amber-300 bg-white px-3 text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-11 rounded-xl bg-amber-800 px-4 text-sm font-bold text-white"
                    >
                      {labels.add}
                    </button>
                  </div>
                </form>
              ) : (
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm font-medium"
                >
                  <option value="">-- {labels.selectCustomer} --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''} — ₹{c.currentBalance}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Save Bill CTA */}
          <button
            type="button"
            disabled={isSavingBill}
            onClick={handleSaveBill}
            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-green-700 text-lg font-extrabold text-white shadow-md active:bg-green-800 disabled:opacity-60"
          >
            {isSavingBill ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <CheckCircle2 className="h-6 w-6" />
            )}
            <span>
              {isSavingBill
                ? labels.savingLabel
                : `${labels.saveBill} — ₹${summary.grandTotal.toFixed(2)}`}
            </span>
          </button>
        </div>
      )}

      {/* Loose Weight Picker Modal (kg & grams) */}
      {weightModal.open && weightModal.product && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-green-700" />
                <h2 className="text-lg font-bold text-slate-900">
                  {labels.looseWeightTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setWeightModal({ ...weightModal, open: false })}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-sm font-bold text-slate-800">
              {weightModal.product.name} — ₹{weightModal.product.sellingPrice}/kg
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{labels.looseWeightHint}</p>

            {/* Quick gram/kg presets */}
            <div className="mt-3 grid grid-cols-5 gap-2">
              {[100, 250, 500, 1000, 2000].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    setWeightModal((prev) => ({
                      ...prev,
                      grams: String(g),
                      kg: String(gramsToKg(g)),
                    }))
                  }
                  className={`min-h-11 rounded-xl border text-xs font-bold ${
                    Number(weightModal.grams) === g
                      ? 'border-green-700 bg-green-700 text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-800'
                  }`}
                >
                  {g >= 1000 ? `${g / 1000} kg` : `${g} g`}
                </button>
              ))}
            </div>

            <form onSubmit={handleConfirmLooseWeight} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {labels.gramsLabel}
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    value={weightModal.grams}
                    onChange={(e) => {
                      const g = e.target.value;
                      setWeightModal((prev) => ({
                        ...prev,
                        grams: g,
                        kg: g ? String(gramsToKg(g)) : '',
                      }));
                    }}
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {labels.kgLabel}
                  </label>
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    inputMode="decimal"
                    value={weightModal.kg}
                    onChange={(e) => {
                      const k = e.target.value;
                      setWeightModal((prev) => ({
                        ...prev,
                        kg: k,
                        grams: k ? String(kgToGrams(k)) : '',
                      }));
                    }}
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-green-50 p-3 text-center text-sm font-bold text-green-900">
                {weightModal.kg || 0} kg × ₹{weightModal.product.sellingPrice} = ₹
                {round2(
                  (Number(weightModal.kg) || 0) *
                    (Number(weightModal.product.sellingPrice) || 0)
                ).toFixed(2)}
              </div>

              <button
                type="submit"
                className="min-h-12 w-full rounded-xl bg-green-700 text-base font-bold text-white active:bg-green-800"
              >
                {labels.addToBill}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Saved Bill Receipt & WhatsApp/PDF Share Modal */}
      {savedBill && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-green-700">
                <CheckCircle2 className="h-6 w-6" />
                <h2 className="text-lg font-extrabold">{labels.billSavedTitle}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSavedBill(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {savedBill.syncStatus === 'pending' && (
              <div className="mb-3 rounded-xl bg-amber-50 p-2.5 text-center text-xs font-bold text-amber-900">
                {labels.billPendingSync}
              </div>
            )}

            {/* Clean On-Screen Receipt Preview */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="text-center">
                <p className="text-sm font-extrabold text-slate-900">
                  {shop?.shopName}
                </p>
                <p className="text-slate-500">
                  {labels.billNumber}: {savedBill.billNumber} • {labels.paidBy}:{' '}
                  {savedBill.paymentMode.toUpperCase()}
                </p>
                {savedBill.customerName && (
                  <p className="font-semibold text-slate-700">
                    {savedBill.customerName}
                  </p>
                )}
              </div>

              <div className="my-2 border-y border-dashed border-slate-300 py-2 space-y-1">
                {savedBill.items.map((it) => (
                  <div key={it.productId} className="flex justify-between gap-2">
                    <span className="flex-1 text-slate-800">
                      {it.name} ({formatQtyWithUnit(it.qty, it.unit)})
                    </span>
                    <span className="font-bold text-slate-900">
                      ₹{round2(it.lineTotal).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-0.5 text-slate-600">
                {savedBill.discountAmount > 0 && (
                  <div className="flex justify-between">
                    <span>{labels.discount}</span>
                    <span>-₹{round2(savedBill.discountAmount).toFixed(2)}</span>
                  </div>
                )}
                {savedBill.gstTotal > 0 && (
                  <div className="flex justify-between">
                    <span>{labels.gstTotal}</span>
                    <span>₹{round2(savedBill.gstTotal).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base font-extrabold text-slate-900">
                  <span>{labels.grandTotal}</span>
                  <span>₹{round2(savedBill.grandTotal).toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Share on WhatsApp (Text or PDF) */}
            <div className="mt-4 space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {labels.whatsappCustomerPhone}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={sharePhone}
                  onChange={(e) => setSharePhone(e.target.value)}
                  placeholder="9876543210"
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              <button
                type="button"
                onClick={handleShareWhatsAppText}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-600 text-sm font-bold text-white active:bg-green-700"
              >
                <MessageCircle className="h-5 w-5" />
                <span>{labels.shareWhatsAppText}</span>
              </button>

              <button
                type="button"
                onClick={handleSharePdf}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 text-sm font-bold text-white active:bg-slate-800"
              >
                <FileText className="h-5 w-5" />
                <span>{labels.shareWhatsAppPdf}</span>
              </button>

              {pdfNotice && (
                <p className="rounded-xl bg-amber-50 p-2.5 text-center text-xs font-semibold text-amber-800">
                  {pdfNotice}
                </p>
              )}

              <button
                type="button"
                onClick={() => setSavedBill(null)}
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700"
              >
                {labels.newBill}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
