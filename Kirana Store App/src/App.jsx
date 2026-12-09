import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Wifi, WifiOff, Languages, RefreshCw, Loader2, AlertCircle, X } from 'lucide-react';
import { LABELS } from './i18n/labels.js';
import {
  DEFAULT_SHOP,
  deleteProduct,
  flushSyncQueue,
  getPendingSyncCount,
  loadBills,
  loadCustomers,
  loadKhataTransactions,
  loadProducts,
  loadShopSettings,
  recordCustomerRepayment,
  recordManualUdhaar,
  resetSampleProducts,
  saveBillAndReduceStock,
  saveCustomer,
  saveProduct,
  saveShopSettings,
} from './lib/storage.js';
import { getExpiryStatus } from './lib/reports.js';
import { downloadExcelBackup } from './lib/excelBackup.js';
import BottomNav from './components/BottomNav.jsx';
import BarcodeScannerModal from './components/BarcodeScannerModal.jsx';
import BillingPage from './pages/BillingPage.jsx';
import ProductsPage from './pages/ProductsPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('bill'); // 'bill' | 'products' | 'customers' | 'reports' | 'settings'
  const [shop, setShop] = useState(DEFAULT_SHOP);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [khataTransactions, setKhataTransactions] = useState([]);
  const [bills, setBills] = useState([]);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [globalError, setGlobalError] = useState('');
  const [loading, setLoading] = useState(true);

  // Camera scanner modal state
  const [scannerOpen, setScannerOpen] = useState(false);
  const scanCallbackRef = useRef(null);

  const lang = shop?.language === 'hi' ? 'hi' : 'en';
  const labels = LABELS[lang];

  const runSync = useCallback(
    async (onlineOverride = true) => {
      if (!onlineOverride) return;
      setIsSyncing(true);
      try {
        const res = await flushSyncQueue({ isOnline: true });
        setBills(res.bills);
        setPendingSyncCount(res.remainingCount);
        if (res.syncedCount > 0) {
          setSyncNotice(
            labels.syncedToast.replace('{n}', String(res.syncedCount))
          );
          setTimeout(() => setSyncNotice(''), 3500);
        }
        if (res.error) {
          setGlobalError(res.error);
        }
      } catch (err) {
        setGlobalError(err?.message || labels.errorGeneric);
      } finally {
        setIsSyncing(false);
      }
    },
    [labels.syncedToast, labels.errorGeneric]
  );

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      runSync(true);
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [runSync]);

  useEffect(() => {
    async function init() {
      try {
        const [
          loadedShop,
          loadedProducts,
          loadedCustomers,
          loadedKhata,
          loadedBills,
        ] = await Promise.all([
          loadShopSettings(),
          loadProducts(),
          loadCustomers(),
          loadKhataTransactions(),
          loadBills(),
        ]);
        setShop(loadedShop);
        setProducts(loadedProducts);
        setCustomers(loadedCustomers);
        setKhataTransactions(loadedKhata);
        setBills(loadedBills);
        setPendingSyncCount(getPendingSyncCount());

        if (typeof navigator === 'undefined' || navigator.onLine) {
          const syncRes = await flushSyncQueue({ isOnline: true });
          setBills(syncRes.bills);
          setPendingSyncCount(syncRes.remainingCount);
        }
      } catch (err) {
        setGlobalError(err?.message || 'Failed to load shop data.');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, []);

  const alertCount = useMemo(() => {
    const warningDays = shop?.expiryWarningDays ?? 15;
    let count = 0;
    for (const p of products) {
      const isLow = Number(p.stockQty) <= Number(p.lowStockLimit ?? 5);
      const exp = getExpiryStatus(p.expiryDate, warningDays);
      if (isLow || exp === 'expired' || exp === 'soon') {
        count += 1;
      }
    }
    return count;
  }, [products, shop?.expiryWarningDays]);

  const handleOpenScanner = useCallback((onScanned) => {
    scanCallbackRef.current = onScanned;
    setScannerOpen(true);
  }, []);

  const handleScanResult = useCallback((code) => {
    if (scanCallbackRef.current) {
      scanCallbackRef.current(code);
    }
  }, []);

  async function handleToggleLanguage() {
    const nextLang = lang === 'en' ? 'hi' : 'en';
    const updated = await saveShopSettings({ ...shop, language: nextLang });
    setShop(updated);
    setPendingSyncCount(getPendingSyncCount());
  }

  async function handleSaveProduct(productData) {
    const { products: updatedList } = await saveProduct(productData, shop.id);
    setProducts(updatedList);
    setPendingSyncCount(getPendingSyncCount());
  }

  async function handleDeleteProduct(productId) {
    const updatedList = await deleteProduct(productId, shop.id);
    setProducts(updatedList);
    setPendingSyncCount(getPendingSyncCount());
  }

  async function handleAddCustomer(customerData) {
    const { record, customers: updatedList } = await saveCustomer(
      customerData,
      shop.id
    );
    setCustomers(updatedList);
    setPendingSyncCount(getPendingSyncCount());
    return record;
  }

  async function handleSaveBill(billData) {
    const result = await saveBillAndReduceStock({
      billData,
      shopId: shop.id,
    });
    setBills(result.bills);
    setProducts(result.products);
    setCustomers(result.customers);
    if (result.khataTransactions) {
      setKhataTransactions(result.khataTransactions);
    }
    setPendingSyncCount(result.pendingSyncCount);
    return result;
  }

  async function handleRecordRepayment(payload) {
    const res = await recordCustomerRepayment({ ...payload, shopId: shop.id });
    setCustomers(res.customers);
    setKhataTransactions(res.khataTransactions);
    setPendingSyncCount(getPendingSyncCount());
  }

  async function handleRecordManualUdhaar(payload) {
    const res = await recordManualUdhaar({ ...payload, shopId: shop.id });
    setCustomers(res.customers);
    setKhataTransactions(res.khataTransactions);
    setPendingSyncCount(getPendingSyncCount());
  }

  async function handleSaveSettings(nextSettings) {
    const saved = await saveShopSettings(nextSettings);
    setShop(saved);
    setPendingSyncCount(getPendingSyncCount());
  }

  function handleResetSampleProducts() {
    const sample = resetSampleProducts();
    setProducts(sample);
  }

  function handleExportExcel() {
    try {
      return downloadExcelBackup({
        products,
        bills,
        customers,
        khataTransactions,
        shopName: shop?.shopName,
      });
    } catch {
      throw new Error(labels.errorExportExcel);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Sticky Mobile Top Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-base font-extrabold text-slate-900">
              {shop?.shopName || labels.appTitle}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              {isOnline ? (
                <span className="inline-flex items-center gap-1 text-green-700">
                  <Wifi className="h-3 w-3" />
                  {labels.online}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <WifiOff className="h-3 w-3" />
                  {labels.offline}
                </span>
              )}

              {pendingSyncCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  {labels.pendingSyncCount.replace('{n}', String(pendingSyncCount))}
                </span>
              )}

              {isOnline && pendingSyncCount > 0 && (
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={() => runSync(true)}
                  className="inline-flex items-center gap-1 rounded bg-green-700 px-1.5 py-0.5 text-[10px] font-bold text-white disabled:opacity-60"
                >
                  <RefreshCw className={`h-2.5 w-2.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? labels.syncing : labels.syncNow}
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleLanguage}
            className="flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-800 active:bg-slate-100"
          >
            <Languages className="h-4 w-4 text-green-700" />
            <span>{lang === 'en' ? 'हिंदी' : 'English'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-md px-4 pt-4">
        {syncNotice && (
          <div className="mb-3 rounded-xl bg-green-700 p-2.5 text-center text-xs font-bold text-white">
            {syncNotice}
          </div>
        )}

        {globalError && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{globalError}</span>
            </div>
            <button
              type="button"
              onClick={() => setGlobalError('')}
              aria-label={labels.close}
              className="rounded p-1 text-red-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm font-semibold text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-green-700" />
            <span>{labels.loadingShop}</span>
          </div>
        ) : (
          <>
            {activeTab === 'bill' && (
              <BillingPage
                products={products}
                customers={customers}
                shop={shop}
                labels={labels}
                lang={lang}
                onOpenScanner={handleOpenScanner}
                onSaveBill={handleSaveBill}
                onAddCustomer={handleAddCustomer}
                onGoToStock={() => setActiveTab('products')}
              />
            )}

            {activeTab === 'products' && (
              <ProductsPage
                products={products}
                shop={shop}
                labels={labels}
                lang={lang}
                onSaveProduct={handleSaveProduct}
                onDeleteProduct={handleDeleteProduct}
                onOpenScanner={handleOpenScanner}
              />
            )}

            {activeTab === 'customers' && (
              <CustomersPage
                customers={customers}
                khataTransactions={khataTransactions}
                bills={bills}
                shop={shop}
                labels={labels}
                lang={lang}
                onAddCustomer={handleAddCustomer}
                onRecordRepayment={handleRecordRepayment}
                onRecordManualUdhaar={handleRecordManualUdhaar}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsPage
                bills={bills}
                products={products}
                labels={labels}
                lang={lang}
                onGoToStock={() => setActiveTab('products')}
                onExportExcel={handleExportExcel}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsPage
                shop={shop}
                labels={labels}
                lang={lang}
                onSaveSettings={handleSaveSettings}
                onResetSampleProducts={handleResetSampleProducts}
                onExportExcel={handleExportExcel}
              />
            )}
          </>
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        labels={labels}
        alertCount={alertCount}
      />

      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleScanResult}
        labels={labels}
      />
    </div>
  );
}
