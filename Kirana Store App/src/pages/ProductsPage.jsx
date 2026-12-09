import React, { useMemo, useState } from 'react';
import {
  Camera,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
  AlertTriangle,
  Minus,
  Loader2,
} from 'lucide-react';
import { getUnitLabel } from '../i18n/labels.js';
import { round3 } from '../lib/gst.js';
import { getExpiryStatus } from '../lib/reports.js';

const EMPTY_FORM = {
  id: '',
  name: '',
  barcode: '',
  purchasePrice: '',
  sellingPrice: '',
  gstPercent: 0,
  stockQty: '',
  unit: 'piece',
  lowStockLimit: 5,
  expiryDate: '',
};

export default function ProductsPage({
  products,
  shop,
  labels,
  lang,
  onSaveProduct,
  onDeleteProduct,
  onOpenScanner,
}) {
  const [searchText, setSearchText] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'low' | 'expiring'
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const warningDays = shop?.expiryWarningDays ?? 15;

  const counts = useMemo(() => {
    let low = 0;
    let expiring = 0;
    for (const p of products) {
      if (Number(p.stockQty) <= Number(p.lowStockLimit ?? 5)) low += 1;
      const expStatus = getExpiryStatus(p.expiryDate, warningDays);
      if (expStatus === 'expired' || expStatus === 'soon') expiring += 1;
    }
    return { all: products.length, low, expiring };
  }, [products, warningDays]);

  const filteredProducts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      if (filter === 'low') {
        return Number(p.stockQty) <= Number(p.lowStockLimit ?? 5);
      }
      if (filter === 'expiring') {
        const st = getExpiryStatus(p.expiryDate, warningDays);
        return st === 'expired' || st === 'soon';
      }
      return true;
    });
  }, [products, searchText, filter, warningDays]);

  function openNewForm(prefillBarcode = '') {
    setNotice('');
    setForm({
      ...EMPTY_FORM,
      barcode: prefillBarcode,
      lowStockLimit: shop?.defaultLowStockLimit ?? 5,
    });
    setIsFormOpen(true);
  }

  function openEditForm(product) {
    setNotice('');
    setForm({
      id: product.id,
      name: product.name || '',
      barcode: product.barcode || '',
      purchasePrice: String(product.purchasePrice ?? ''),
      sellingPrice: String(product.sellingPrice ?? ''),
      gstPercent: Number(product.gstPercent ?? 0),
      stockQty: String(product.stockQty ?? ''),
      unit: product.unit || 'piece',
      lowStockLimit: Number(product.lowStockLimit ?? 5),
      expiryDate: product.expiryDate || '',
    });
    setIsFormOpen(true);
  }

  function handleScanForForm() {
    onOpenScanner((scannedCode) => {
      // If adding a new product and barcode already belongs to an item, open it for editing
      if (!form.id) {
        const existing = products.find((p) => p.barcode === scannedCode);
        if (existing) {
          openEditForm(existing);
          setNotice(labels.barcodeMatchedExisting);
          return;
        }
      }
      setForm((prev) => ({ ...prev, barcode: scannedCode }));
    });
  }

  function handleScanToSearch() {
    onOpenScanner((scannedCode) => {
      const existing = products.find((p) => p.barcode === scannedCode);
      if (existing) {
        setSearchText(scannedCode);
      } else {
        openNewForm(scannedCode);
      }
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) {
      setFormError(labels.errorProductName);
      return;
    }
    const sellingPrice = Number(form.sellingPrice);
    if (Number.isNaN(sellingPrice) || sellingPrice < 0) {
      setFormError(labels.errorInvalidPrice);
      return;
    }

    setIsSaving(true);
    try {
      await onSaveProduct({
        id: form.id || undefined,
        name: form.name.trim(),
        barcode: form.barcode.trim(),
        purchasePrice: Number(form.purchasePrice) || 0,
        sellingPrice,
        gstPercent: Number(form.gstPercent) || 0,
        stockQty: Number(form.stockQty) || 0,
        unit: form.unit,
        lowStockLimit: Number(form.lowStockLimit) || 0,
        expiryDate: form.expiryDate || '',
      });
      setIsFormOpen(false);
      setNotice('');
    } catch (err) {
      setFormError(err?.message || labels.errorGeneric);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleQuickAdjustStock(product, delta) {
    const nextQty = round3(Math.max(0, Number(product.stockQty) + delta));
    await onSaveProduct({ ...product, stockQty: nextQty });
  }

  async function handleDelete(product) {
    if (window.confirm(`${labels.confirmDelete}\n(${product.name})`)) {
      await onDeleteProduct(product.id);
    }
  }

  return (
    <div className="space-y-4 pb-24">
      {/* Header + Add Product Button */}
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{labels.productsTitle}</h1>
        <button
          type="button"
          onClick={() => openNewForm()}
          className="flex min-h-12 items-center gap-1.5 rounded-xl bg-green-700 px-4 text-sm font-bold text-white shadow-sm active:bg-green-800"
        >
          <Plus className="h-5 w-5" />
          <span>{labels.addProduct.replace(/^\+\s*/, '')}</span>
        </button>
      </div>

      {/* Search + Camera Scan Bar */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={labels.searchProductsPlaceholder}
            className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-9 text-base focus:border-green-600 focus:outline-none"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              aria-label={labels.close}
              className="absolute right-2 top-2.5 flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={handleScanToSearch}
          className="flex min-h-12 items-center gap-1.5 rounded-xl border border-green-700 bg-green-50 px-3.5 text-sm font-bold text-green-800 active:bg-green-100"
        >
          <Camera className="h-5 w-5" />
          <span>{labels.scan}</span>
        </button>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'all', label: `${labels.allItems} (${counts.all})` },
          { id: 'low', label: `${labels.lowStock} (${counts.low})` },
          { id: 'expiring', label: `${labels.expiringSoon} (${counts.expiring})` },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors ${
              filter === chip.id
                ? 'bg-slate-900 text-white'
                : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Product Cards List */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          {labels.noProductsFound}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProducts.map((product) => {
            const isOut = Number(product.stockQty) <= 0;
            const isLow =
              !isOut &&
              Number(product.stockQty) <= Number(product.lowStockLimit ?? 5);
            const expStatus = getExpiryStatus(product.expiryDate, warningDays);

            return (
              <div
                key={product.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold text-slate-900">
                      {product.name}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">
                        {labels.mrpLabel}: ₹{product.sellingPrice} /{' '}
                        {getUnitLabel(product.unit, lang)}
                      </span>
                      <span>•</span>
                      <span>
                        {labels.costLabel}: ₹{product.purchasePrice}
                      </span>
                      {product.gstPercent > 0 && (
                        <>
                          <span>•</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">
                            GST {product.gstPercent}%
                          </span>
                        </>
                      )}
                    </div>
                    {product.barcode && (
                      <p className="mt-1 font-mono text-xs text-slate-400">
                        #{product.barcode}
                      </p>
                    )}
                  </div>

                  {/* Edit & Delete Buttons */}
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(product)}
                      aria-label={labels.edit}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:bg-slate-200"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(product)}
                      aria-label={labels.delete}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-red-600 active:bg-red-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Stock Status & Quick +/- Controls */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                        isOut
                          ? 'bg-red-100 text-red-800'
                          : isLow
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-green-100 text-green-800'
                      }`}
                    >
                      {(isOut || isLow) && <AlertTriangle className="h-3.5 w-3.5" />}
                      {isOut
                        ? labels.outOfStock
                        : `${labels.stockLeft}: ${product.stockQty} ${getUnitLabel(
                            product.unit,
                            lang
                          )}`}
                    </span>

                    {expStatus === 'expired' && (
                      <span className="rounded-lg bg-red-100 px-2 py-1 text-xs font-bold text-red-800">
                        {labels.expired} ({product.expiryDate})
                      </span>
                    )}
                    {expStatus === 'soon' && (
                      <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">
                        {labels.expiresOn}: {product.expiryDate}
                      </span>
                    )}
                  </div>

                  {/* Quick stock step buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleQuickAdjustStock(product, -1)}
                      aria-label="Decrease stock"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 active:bg-slate-100"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAdjustStock(product, 1)}
                      aria-label="Increase stock"
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-green-700 bg-green-50 text-green-800 active:bg-green-100"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Bottom Sheet Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {form.id ? labels.editProduct : labels.addProduct.replace(/^\+\s*/, '')}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {notice && (
              <div className="mb-3 rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
                {notice}
              </div>
            )}
            {formError && (
              <div className="mb-3 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  {labels.productName} *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={labels.productNamePlaceholder}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  {labels.barcode}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    placeholder={labels.barcodePlaceholder}
                    className="min-h-12 flex-1 rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleScanForForm}
                    className="flex min-h-12 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white active:bg-slate-800"
                  >
                    <Camera className="h-5 w-5" />
                    <span>{labels.scan}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.purchasePrice}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    value={form.purchasePrice}
                    onChange={(e) =>
                      setForm({ ...form, purchasePrice: e.target.value })
                    }
                    placeholder="0"
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.sellingPrice} *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    inputMode="decimal"
                    value={form.sellingPrice}
                    onChange={(e) =>
                      setForm({ ...form, sellingPrice: e.target.value })
                    }
                    placeholder="0"
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.stockQty} *
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    required
                    inputMode="decimal"
                    value={form.stockQty}
                    onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
                    placeholder="0"
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.unit}
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-green-600 focus:outline-none"
                  >
                    <option value="piece">{labels.unitPiece}</option>
                    <option value="kg">{labels.unitKg}</option>
                    <option value="litre">{labels.unitLitre}</option>
                    <option value="packet">{labels.unitPacket}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.gstRate}
                  </label>
                  <select
                    value={form.gstPercent}
                    onChange={(e) =>
                      setForm({ ...form, gstPercent: Number(e.target.value) })
                    }
                    className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-green-600 focus:outline-none"
                  >
                    <option value={0}>0% (Exempt)</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    {labels.lowStockLimit}
                  </label>
                  <input
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={form.lowStockLimit}
                    onChange={(e) =>
                      setForm({ ...form, lowStockLimit: e.target.value })
                    }
                    className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  {labels.expiryDate}
                </label>
                <input
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-green-600 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-700"
                >
                  {labels.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-green-700 text-base font-bold text-white active:bg-green-800 disabled:opacity-60"
                >
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isSaving ? labels.savingLabel : labels.save}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
