import React from 'react';

/**
 * Lightweight, zero-dependency SVG bar chart for low-end Android phones.
 * Displays paired bars (Sales and Profit) for each time bucket.
 */
export default function SalesChart({ data = [], salesLabel = 'Sales', profitLabel = 'Profit' }) {
  const maxVal = Math.max(
    100,
    ...data.map((d) => Math.max(Number(d.sales) || 0, Number(d.profit) || 0))
  );

  return (
    <div>
      {/* Legend */}
      <div className="mb-3 flex items-center gap-4 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-green-600" />
          {salesLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-500" />
          {profitLabel}
        </span>
      </div>

      {/* Responsive Bar Chart */}
      <div className="flex h-40 items-end justify-between gap-2 border-b border-slate-200 pb-1 pt-5">
        {data.map((bucket) => {
          const salesPct = Math.round(((Number(bucket.sales) || 0) / maxVal) * 100);
          const profitPct = Math.round(
            (Math.max(0, Number(bucket.profit) || 0) / maxVal) * 100
          );

          return (
            <div
              key={bucket.key}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              {/* Value label above tallest bar when non-zero */}
              {bucket.sales > 0 && (
                <span className="mb-1 text-[9px] font-bold text-slate-600">
                  ₹{Math.round(bucket.sales)}
                </span>
              )}

              <div className="flex h-full w-full items-end justify-center gap-0.5">
                <div
                  title={`${salesLabel}: ₹${bucket.sales}`}
                  style={{ height: `${bucket.sales > 0 ? Math.max(6, salesPct) : 2}%` }}
                  className={`w-3 rounded-t-md transition-all ${
                    bucket.sales > 0 ? 'bg-green-600' : 'bg-slate-200'
                  }`}
                />
                <div
                  title={`${profitLabel}: ₹${bucket.profit}`}
                  style={{ height: `${bucket.profit > 0 ? Math.max(6, profitPct) : 2}%` }}
                  className={`w-3 rounded-t-md transition-all ${
                    bucket.profit > 0 ? 'bg-amber-500' : 'bg-slate-100'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* X-axis Labels */}
      <div className="mt-1.5 flex justify-between gap-2">
        {data.map((bucket) => (
          <span
            key={bucket.key}
            className="flex-1 truncate text-center text-[10px] font-medium text-slate-500"
          >
            {bucket.label}
          </span>
        ))}
      </div>
    </div>
  );
}
