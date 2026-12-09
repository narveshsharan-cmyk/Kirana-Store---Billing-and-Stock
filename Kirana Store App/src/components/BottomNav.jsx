import React from 'react';
import {
  ReceiptIndianRupee,
  Package,
  BookUser,
  BarChart3,
  Settings,
} from 'lucide-react';

export default function BottomNav({ activeTab, onChange, labels, alertCount = 0 }) {
  const tabs = [
    { id: 'bill', label: labels.navBill, icon: ReceiptIndianRupee },
    { id: 'products', label: labels.navProducts, icon: Package, badge: alertCount },
    { id: 'customers', label: labels.navCustomers, icon: BookUser },
    { id: 'reports', label: labels.navReports, icon: BarChart3 },
    { id: 'settings', label: labels.navSettings, icon: Settings },
  ];

  return (
    <nav
      aria-label="Primary Navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white shadow-lg"
    >
      <div className="mx-auto grid max-w-md grid-cols-5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'text-green-700 bg-green-50/70'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 1.9} />
                {tab.badge > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
