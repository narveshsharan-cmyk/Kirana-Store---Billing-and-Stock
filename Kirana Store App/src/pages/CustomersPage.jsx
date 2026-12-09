import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  FileText,
  IndianRupee,
  MessageCircle,
  Plus,
  Receipt,
  Search,
  UserPlus,
  X,
  Loader2,
} from 'lucide-react';
import { round2 } from '../lib/gst.js';
import {
  buildWhatsAppUrl,
  formatWhatsAppBillText,
  formatWhatsAppReminderText,
  shareOrDownloadBillPdf,
} from '../lib/billShare.js';

export default function CustomersPage({
  customers,
  khataTransactions,
  bills,
  shop,
  labels,
  lang,
  onAddCustomer,
  onRecordRepayment,
  onRecordManualUdhaar,
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');

  // Add Customer Modal
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [modalError, setModalError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Repayment / Manual Udhaar Modal
  const [txModal, setTxModal] = useState({
    open: false,
    mode: 'repayment', // 'repayment' | 'udhaar'
    customer: null,
    amount: '',
    paymentMode: 'cash',
    note: '',
  });

  const totalUdhaar = useMemo(
    () =>
      round2(
        customers.reduce((sum, c) => sum + (Number(c.currentBalance) || 0), 0)
      ),
    [customers]
  );

  const sortedCustomers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return [...customers]
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.phone && c.phone.includes(q))
      )
      .sort((a, b) => Number(b.currentBalance) - Number(a.currentBalance));
  }, [customers, searchText]);

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const activeLedger = useMemo(() => {
    if (!activeCustomer) return [];
    return khataTransactions.filter((t) => t.customerId === activeCustomer.id);
  }, [khataTransactions, activeCustomer]);

  async function handleCreateCustomer(e) {
    e.preventDefault();
    setModalError('');
    if (!custName.trim()) return;
    setIsSaving(true);
    try {
      const saved = await onAddCustomer({
        name: custName.trim(),
        phone: custPhone.trim(),
        currentBalance: 0,
      });
      setCustName('');
      setCustPhone('');
      setAddCustOpen(false);
      setSelectedCustomerId(saved.id);
    } catch (err) {
      setModalError(err?.message || labels.errorGeneric);
    } finally {
      setIsSaving(false);
    }
  }

  function openTransactionModal(mode, customer) {
    setModalError('');
    setTxModal({
      open: true,
      mode,
      customer,
      amount: mode === 'repayment' ? String(customer.currentBalance || '') : '',
      paymentMode: 'cash',
      note: '',
    });
  }

  async function handleTransactionSubmit(e) {
    e.preventDefault();
    setModalError('');
    const amt = Number(txModal.amount) || 0;
    if (!txModal.customer || amt <= 0) {
      setModalError(labels.errorInvalidAmount);
      return;
    }

    setIsSaving(true);
    try {
      if (txModal.mode === 'repayment') {
        await onRecordRepayment({
          customerId: txModal.customer.id,
          amount: amt,
          paymentMode: txModal.paymentMode,
          note: txModal.note,
        });
      } else {
        await onRecordManualUdhaar({
          customerId: txModal.customer.id,
          amount: amt,
          note: txModal.note,
        });
      }

      setTxModal({
        open: false,
        mode: 'repayment',
        customer: null,
        amount: '',
        paymentMode: 'cash',
        note: '',
      });
    } catch (err) {
      setModalError(err?.message || labels.errorGeneric);
    } finally {
      setIsSaving(false);
    }
  }

  function handleSendReminder(customer) {
    const text = formatWhatsAppReminderText(customer, shop, lang);
    const url = buildWhatsAppUrl(text, customer.phone);
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-4 pb-24">
      {/* If a customer is selected, show their full Khata Ledger */}
      {activeCustomer ? (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setSelectedCustomerId('')}
            className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700"
          >
            {labels.backToKhata}
          </button>

          {/* Customer Balance Summary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {activeCustomer.name}
                </h1>
                {activeCustomer.phone && (
                  <p className="text-sm text-slate-500">{activeCustomer.phone}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-500">
                  {labels.totalUdhaarOwed}
                </p>
                <p
                  className={`text-2xl font-extrabold ${
                    activeCustomer.currentBalance > 0
                      ? 'text-red-700'
                      : 'text-green-700'
                  }`}
                >
                  ₹{round2(activeCustomer.currentBalance).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openTransactionModal('repayment', activeCustomer)}
                className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-green-700 px-3 text-sm font-bold text-white active:bg-green-800"
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span>{labels.receivePayment}</span>
              </button>
              <button
                type="button"
                onClick={() => openTransactionModal('udhaar', activeCustomer)}
                className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-sm font-bold text-amber-900"
              >
                <Plus className="h-4 w-4" />
                <span>{labels.addUdhaarEntry.replace(/^\+\s*/, '')}</span>
              </button>
            </div>

            {activeCustomer.currentBalance > 0 && (
              <button
                type="button"
                onClick={() => handleSendReminder(activeCustomer)}
                className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-green-600 bg-green-50 text-sm font-bold text-green-800"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{labels.sendReminderWhatsApp}</span>
              </button>
            )}
          </div>

          {/* Ledger Entries */}
          <div className="space-y-2">
            <h2 className="text-base font-bold text-slate-900">
              {labels.customerLedgerTitle}
            </h2>

            {activeLedger.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                {labels.noLedgerEntries}
              </div>
            ) : (
              activeLedger.map((entry) => {
                const isRepayment = entry.type === 'repayment';
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isRepayment
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {isRepayment ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {isRepayment
                            ? labels.repaymentReceived
                            : labels.udhaarGiven}
                          {entry.billNumber ? ` (${entry.billNumber})` : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(entry.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {entry.paymentMode
                            ? ` • ${entry.paymentMode.toUpperCase()}`
                            : ''}
                        </p>
                        {entry.note && (
                          <p className="mt-0.5 text-xs italic text-slate-600">
                            {entry.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <p
                      className={`text-base font-extrabold ${
                        isRepayment ? 'text-green-700' : 'text-red-700'
                      }`}
                    >
                      {isRepayment ? '-' : '+'}₹{round2(entry.amount).toFixed(2)}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Header + Add Customer */}
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">{labels.khataTitle}</h1>
            <button
              type="button"
              onClick={() => setAddCustOpen(true)}
              className="flex min-h-11 items-center gap-1.5 rounded-xl bg-green-700 px-3.5 text-sm font-bold text-white"
            >
              <UserPlus className="h-4 w-4" />
              <span>{labels.addCustomerBtn.replace(/^\+\s*/, '')}</span>
            </button>
          </div>

          {/* Total Udhaar Banner */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              {labels.totalUdhaarOwed}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-950">
              ₹{totalUdhaar.toFixed(2)}
            </p>
          </div>

          {/* Search Customers */}
          {customers.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={labels.searchCustomersPlaceholder}
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-base focus:border-green-600 focus:outline-none"
              />
            </div>
          )}

          {/* Customers List */}
          {sortedCustomers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
              {labels.noCustomers}
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedCustomers.map((cust) => (
                <div
                  key={cust.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerId(cust.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {cust.name}
                        </h3>
                        {cust.phone && (
                          <p className="text-xs text-slate-500">{cust.phone}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-base font-extrabold ${
                            cust.currentBalance > 0
                              ? 'text-red-700'
                              : 'text-green-700'
                          }`}
                        >
                          {cust.currentBalance > 0
                            ? `₹${round2(cust.currentBalance).toFixed(2)}`
                            : labels.settled}
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>
                    </button>
                  </div>

                  <div className="mt-2.5 flex gap-2 border-t border-slate-100 pt-2">
                    {cust.currentBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => openTransactionModal('repayment', cust)}
                        className="min-h-10 flex-1 rounded-xl bg-green-700 px-3 text-xs font-bold text-white"
                      >
                        {labels.receivePayment}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openTransactionModal('udhaar', cust)}
                      className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-800"
                    >
                      {labels.addUdhaarEntry}
                    </button>
                    {cust.currentBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSendReminder(cust)}
                        aria-label={labels.sendReminderWhatsApp}
                        className="flex min-h-10 items-center justify-center rounded-xl bg-green-50 px-3 text-green-800"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent Bills Section */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-slate-700" />
              <h2 className="text-lg font-bold text-slate-900">
                {labels.recentBillsTitle}
              </h2>
            </div>

            {bills.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">
                {labels.noBillsYet}
              </div>
            ) : (
              <div className="space-y-2.5">
                {bills.slice(0, 15).map((bill) => (
                  <div
                    key={bill.id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {bill.billNumber} •{' '}
                          <span className="uppercase text-green-700">
                            {bill.paymentMode}
                          </span>
                          {bill.syncStatus === 'pending' && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              Local
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {new Date(bill.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {bill.customerName ? ` • ${bill.customerName}` : ''}
                        </p>
                      </div>
                      <p className="text-base font-extrabold text-slate-900">
                        ₹{round2(bill.grandTotal).toFixed(2)}
                      </p>
                    </div>

                    <div className="mt-2.5 flex gap-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          const text = formatWhatsAppBillText(bill, shop, lang);
                          window.open(
                            buildWhatsAppUrl(text),
                            '_blank',
                            'noopener,noreferrer'
                          );
                        }}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-green-50 text-xs font-bold text-green-800"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => shareOrDownloadBillPdf(bill, shop, lang)}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-800"
                      >
                        <FileText className="h-4 w-4" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Customer Modal */}
      {addCustOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {labels.addCustomerBtn.replace(/^\+\s*/, '')}
              </h2>
              <button
                type="button"
                onClick={() => setAddCustOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              {modalError && (
                <div className="rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">
                  {modalError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {labels.customerName} *
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {labels.customerPhone}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-green-700 text-base font-bold text-white disabled:opacity-60"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSaving ? labels.savingLabel : labels.save}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Repayment / Manual Udhaar Modal */}
      {txModal.open && txModal.customer && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-4 shadow-2xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-green-700" />
                <h2 className="text-lg font-bold">
                  {txModal.mode === 'repayment'
                    ? labels.receivePayment
                    : labels.addUdhaarEntry.replace(/^\+\s*/, '')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTxModal({ ...txModal, open: false })}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-sm font-semibold text-slate-700">
              {txModal.customer.name}
            </p>

            {modalError && (
              <div className="mb-3 rounded-xl bg-red-50 p-2.5 text-xs font-semibold text-red-700">
                {modalError}
              </div>
            )}

            <form onSubmit={handleTransactionSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {txModal.mode === 'repayment'
                    ? labels.amountReceived
                    : labels.udhaarAmount}
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  inputMode="decimal"
                  value={txModal.amount}
                  onChange={(e) =>
                    setTxModal({ ...txModal, amount: e.target.value })
                  }
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base font-bold"
                />
              </div>

              {txModal.mode === 'repayment' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {labels.paymentMethod}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {['cash', 'upi'].map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() =>
                          setTxModal({ ...txModal, paymentMode: pm })
                        }
                        className={`min-h-11 rounded-xl border text-sm font-bold ${
                          txModal.paymentMode === pm
                            ? 'border-green-700 bg-green-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {pm === 'cash' ? labels.payCash : labels.payUpi}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {labels.paymentNote}
                </label>
                <input
                  type="text"
                  value={txModal.note}
                  onChange={(e) =>
                    setTxModal({ ...txModal, note: e.target.value })
                  }
                  placeholder={labels.paymentNotePlaceholder}
                  className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-green-700 text-base font-bold text-white disabled:opacity-60"
              >
                {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{isSaving ? labels.savingLabel : labels.save}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
