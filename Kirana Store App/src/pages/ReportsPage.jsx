import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  FileSpreadsheet,
  IndianRupee,
  TrendingUp,
} from 'lucide-react';
import {
  computeSalesReport,
  toLocalDateKey,
  toLocalMonthKey,
} from '../lib/reports.js';
import { formatQtyWithUnit, round2 } from '../lib/gst.js';
import { getUnitLabel } from '../i18n/labels.js';
import SalesChart from '../components/SalesChart.jsx';

export default function ReportsPage({
  bills,
  products,
  labels,
  lang,
  onGoToStock,
  onExportExcel,
}) {
  const [period, setPeriod] = useState('daily'); // 'daily' | 'monthly'
  const [dateKey, setDateKey] = useState(toLocalDateKey());
  const [monthKey, setMonthKey] = useState(toLocalMonthKey());
  const [exportMsg, setExportMsg] = useState('');

  const report = useMemo(
    () => computeSalesReport(bills, products, { period, dateKey, monthKey }),
    [bills, products, period, dateKey, monthKey]
  );

  function handleExport() {
    if (!onExportExcel) return;
    try {
      const res = onExportExcel();
      setExportMsg(labels.exportExcelSuccess.replace('{file}', res.fileName));
      setTimeout(() => setExportMsg(''), 3500);
    } catch (err) {
      setExportMsg(err?.message || labels.errorExportExcel);
    }
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-900">{labels.reportsTitle}</h1>
        {onExportExcel && (
          <button
            type="button"
            onClick={handleExport}
            className="flex min-h-10 items-center gap-1.5 rounded-xl border border-green-700 bg-green-50 px-3 text-xs font-bold text-green-800 active:bg-green-100"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Excel</span>
          </button>
        )}
      </div>

      {exportMsg && (
        <div className="rounded-xl bg-green-700 p-2.5 text-center text-xs font-bold text-white">
          {exportMsg}
        </div>
      )}

      {/* Daily / Monthly Toggle + Date/Month Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid flex-1 grid-cols-2 rounded-xl border border-slate-300 bg-white p-1">
          {[
            { id: 'daily', label: labels.dailyReport },
            { id: 'monthly', label: labels.monthlyReport },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`min-h-10 rounded-lg text-xs font-bold transition-colors ${
                period === tab.id
                  ? 'bg-green-700 text-white'
                  : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {period === 'daily' ? (
          <input
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          />
        ) : (
          <input
            type="month"
            value={monthKey}
            onChange={(e) => setMonthKey(e.target.value)}
            className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          />
        )}
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-green-200 bg-green-50 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-green-800">
            <IndianRupee className="h-4 w-4" />
            <span>{labels.totalSales}</span>
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-green-950">
            ₹{round2(report.totalSales).toFixed(2)}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-green-700">
            {report.billCount} {labels.totalBills}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
            <TrendingUp className="h-4 w-4" />
            <span>{labels.estimatedProfit}</span>
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-950">
            ₹{round2(report.totalProfit).toFixed(2)}
          </p>
        </div>
      </div>

      {/* Payment Mode Split */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
          {labels.paymentBreakdown}
        </p>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-50 p-2">
            <p className="text-[11px] font-semibold text-slate-500">
              {labels.payCash}
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900">
              ₹{report.cashTotal.toFixed(0)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2">
            <p className="text-[11px] font-semibold text-slate-500">
              {labels.payUpi}
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-900">
              ₹{report.upiTotal.toFixed(0)}
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-2">
            <p className="text-[11px] font-semibold text-amber-800">
              {labels.payUdhaar}
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-amber-950">
              ₹{report.udhaarTotal.toFixed(0)}
            </p>
          </div>
        </div>
      </div>

      {/* Sales & Profit Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-bold text-slate-900">
          {period === 'daily'
            ? labels.salesChartTitleDaily
            : labels.salesChartTitleMonthly}
        </h2>
        <SalesChart
          data={report.chartData}
          salesLabel={labels.salesLegend}
          profitLabel={labels.profitLegend}
        />
      </div>

      {/* Top-Selling Items */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <Award className="h-5 w-5 text-green-700" />
          <h2 className="text-base font-bold text-slate-900">
            {labels.topSellingTitle}
          </h2>
        </div>

        {report.topSellingItems.length === 0 ? (
          <p className="text-sm text-slate-500">{labels.noSalesInPeriod}</p>
        ) : (
          <div className="space-y-2.5">
            {report.topSellingItems.map((item, idx) => (
              <div
                key={item.productId}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {idx + 1}. {item.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {labels.qtySoldLabel}: {formatQtyWithUnit(item.qtySold, item.unit)}
                    {' • '}
                    {labels.profitLegend}: ₹{item.profit.toFixed(2)}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-green-700">
                  ₹{item.revenue.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Items Running Out */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              {labels.itemsRunningOutTitle}
            </h2>
          </div>
          {onGoToStock && report.runningOutItems.length > 0 && (
            <button
              type="button"
              onClick={onGoToStock}
              className="text-xs font-bold text-green-700"
            >
              {labels.viewAllInStock}
            </button>
          )}
        </div>

        {report.runningOutItems.length === 0 ? (
          <p className="text-sm text-green-700">{labels.allStockHealthy}</p>
        ) : (
          <div className="space-y-2">
            {report.runningOutItems.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm"
              >
                <span className="font-semibold text-slate-900">{p.name}</span>
                <span
                  className={`font-extrabold ${
                    p.stockQty <= 0 ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {p.stockQty <= 0
                    ? labels.outOfStock
                    : `${p.stockQty} ${getUnitLabel(p.unit, lang)}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
