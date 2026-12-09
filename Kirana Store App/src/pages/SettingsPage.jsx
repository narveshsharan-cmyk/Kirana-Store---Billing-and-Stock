import React, { useState } from 'react';
import { FileSpreadsheet, Loader2, RotateCcw, Save } from 'lucide-react';
import { isFirebaseConfigured } from '../lib/firebase.js';

export default function SettingsPage({
  shop,
  labels,
  lang,
  onSaveSettings,
  onResetSampleProducts,
  onExportExcel,
}) {
  const [form, setForm] = useState({
    shopName: shop?.shopName || '',
    ownerName: shop?.ownerName || '',
    phone: shop?.phone || '',
    upiId: shop?.upiId || '',
    language: lang || 'en',
    defaultGstMode: shop?.defaultGstMode || 'inclusive',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');
    setIsSaving(true);
    try {
      await onSaveSettings({ ...shop, ...form });
      setStatusMsg(labels.settingsSaved);
      setTimeout(() => setStatusMsg(''), 2500);
    } catch (err) {
      setErrorMsg(err?.message || labels.errorGeneric);
    } finally {
      setIsSaving(false);
    }
  }

  function handleExport() {
    setErrorMsg('');
    try {
      const res = onExportExcel();
      setStatusMsg(labels.exportExcelSuccess.replace('{file}', res.fileName));
      setTimeout(() => setStatusMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err?.message || labels.errorExportExcel);
    }
  }

  function handleReset() {
    onResetSampleProducts();
    setStatusMsg(labels.resetDemoDone);
    setTimeout(() => setStatusMsg(''), 2500);
  }

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-xl font-bold text-slate-900">{labels.settingsTitle}</h1>

      {/* Storage Status Banner */}
      <div
        className={`rounded-2xl border p-3.5 text-xs font-semibold ${
          isFirebaseConfigured
            ? 'border-green-200 bg-green-50 text-green-900'
            : 'border-slate-200 bg-white text-slate-700'
        }`}
      >
        <p className="font-bold">{labels.firebaseStatusTitle}</p>
        <p className="mt-0.5 font-normal">
          {isFirebaseConfigured ? labels.firebaseConfiguredMsg : labels.firebaseLocalMsg}
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-green-700 p-3 text-center text-sm font-bold text-white">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-red-50 p-3 text-center text-sm font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Excel Backup Card */}
      <div className="rounded-2xl border border-green-200 bg-green-50/70 p-4">
        <div className="flex items-start gap-2.5">
          <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {labels.backupExcelTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">{labels.backupExcelDesc}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-sm font-bold text-white active:bg-green-800"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>{labels.exportExcelBtn}</span>
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            {labels.shopName}
          </label>
          <input
            type="text"
            required
            value={form.shopName}
            onChange={(e) => setForm({ ...form, shopName: e.target.value })}
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            {labels.ownerName}
          </label>
          <input
            type="text"
            value={form.ownerName}
            onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            {labels.shopPhone}
          </label>
          <input
            type="tel"
            inputMode="numeric"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            {labels.upiId}
          </label>
          <input
            type="text"
            value={form.upiId}
            onChange={(e) => setForm({ ...form, upiId: e.target.value })}
            placeholder="e.g. ramesh@okicici"
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              {labels.language}
            </label>
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
            >
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              {labels.defaultGstMode}
            </label>
            <select
              value={form.defaultGstMode}
              onChange={(e) => setForm({ ...form, defaultGstMode: e.target.value })}
              className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="inclusive">{labels.gstInclusive}</option>
              <option value="exclusive">{labels.gstExclusive}</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-700 text-base font-bold text-white active:bg-green-800 disabled:opacity-60"
        >
          {isSaving ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Save className="h-5 w-5" />
          )}
          <span>{isSaving ? labels.savingLabel : labels.saveSettings}</span>
        </button>
      </form>

      <button
        type="button"
        onClick={handleReset}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 active:bg-slate-100"
      >
        <RotateCcw className="h-4 w-4" />
        <span>{labels.resetDemo}</span>
      </button>
    </div>
  );
}
