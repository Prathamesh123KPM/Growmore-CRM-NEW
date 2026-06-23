import { useState } from "react";
import { LayoutDashboard, RefreshCw } from "lucide-react";

export default function CustomDashboardPage() {
  const [lastRefreshed, setLastRefreshed] = useState("Jun 10, 2026 01:45 PM");

  const handleRefresh = () => {
    const now = new Date();
    const formatted = now.toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric"
    }) + " " + now.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
    setLastRefreshed(formatted);
  };

  return (
    <div className="min-h-screen bg-slate-50/55 pt-20 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Custom Dashboard Header */}
        <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-650 border border-indigo-100">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-800 tracking-tight">Custom Dashboard</h1>
              <p className="text-[10px] text-slate-400 font-bold">
                Last Refreshed at - {lastRefreshed}
              </p>
            </div>
          </div>
          <button 
            onClick={handleRefresh}
            className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-slate-500 hover:text-slate-700 transition-all cursor-pointer"
            title="Refresh widgets"
          >
            <RefreshCw className="w-4 h-4 animate-hover-spin" />
          </button>
        </div>

        {/* 1. MTD Visits by Sales Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-extrabold text-slate-800 text-sm">MTD Visits by Sales</h2>
            <p className="text-[10px] text-slate-400 font-bold mt-1">
              Created At: Jun 09, 2026 (12:00 AM) to Jun 09, 2026 (11:59 PM)
            </p>
          </div>
          <div className="p-5">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-1/2 border-r border-slate-200">Conducted On</th>
                    <th className="py-3 px-4 w-1/2">Number of Site visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 text-xs font-bold text-slate-700">
                  <tr className="hover:bg-slate-50/30">
                    <td className="py-3 px-4 text-slate-400 border-r border-slate-200">Not Available</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-36 bg-indigo-500 h-2.5 rounded-sm"></div>
                        <span className="font-black text-slate-850">2</span>
                      </div>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/30">
                    <td className="py-3 px-4 text-slate-400 border-r border-slate-200">Not Available</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-18 bg-purple-300 h-2.5 rounded-sm"></div>
                        <span className="font-black text-slate-850">1</span>
                      </div>
                    </td>
                  </tr>
                  <tr className="bg-slate-50/40 font-black border-t border-slate-200">
                    <td className="py-3.5 px-4 text-slate-800 border-r border-slate-200">Total</td>
                    <td className="py-3.5 px-4 text-slate-800">3</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 2. MTD Visits by Project Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-extrabold text-slate-800 text-sm">MTD Visits by Project</h2>
            <p className="text-[10px] text-slate-400 font-bold mt-1">
              Created At: Jun 09, 2026 (12:00 AM) to Jun 09, 2026 (11:59 PM)
            </p>
          </div>
          <div className="p-5">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-1/2 border-r border-slate-200">Site Visit Status</th>
                    <th className="py-3 px-4 w-1/2">Number of Site visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 text-xs font-bold text-slate-700">
                  <tr className="hover:bg-slate-50/30">
                    <td className="py-3 px-4 border-r border-slate-200">Pending</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-18 bg-rose-500 h-2.5 rounded-sm"></div>
                        <span className="font-black text-slate-850">1</span>
                      </div>
                    </td>
                  </tr>
                  <tr className="hover:bg-slate-50/30">
                    <td className="py-3 px-4 border-r border-slate-200">Scheduled</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-18 bg-teal-500 h-2.5 rounded-sm"></div>
                        <span className="font-black text-slate-850">1</span>
                      </div>
                    </td>
                  </tr>
                  <tr className="bg-slate-50/40 font-black border-t border-slate-200">
                    <td className="py-3.5 px-4 text-slate-800 border-r border-slate-200">Total</td>
                    <td className="py-3.5 px-4 text-slate-800">2</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* 3. Lead Stage Stats Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="font-extrabold text-slate-800 text-sm">Lead Stage Stats</h2>
            <p className="text-[10px] text-slate-400 font-bold mt-1">
              Campaign Responses: Jun 09, 2026 (12:00 AM) to Jun 09, 2026 (11:59 PM)
            </p>
          </div>
          <div className="p-5">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100/70 border-b border-slate-200 text-[11px] font-black text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 w-1/2 border-r border-slate-200">Interested Project</th>
                    <th className="py-3 px-4 w-1/2">Number of Leads</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-150 text-xs font-bold text-slate-700">
                  <tr className="hover:bg-slate-50/30">
                    <td className="py-3 px-4 text-slate-400 border-r border-slate-200">Not Available</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-48 bg-sky-500 h-2.5 rounded-sm"></div>
                        <span className="font-black text-slate-850">20</span>
                      </div>
                    </td>
                  </tr>
                  <tr className="bg-slate-50/40 font-black border-t border-slate-200">
                    <td className="py-3.5 px-4 text-slate-800 border-r border-slate-200">Total</td>
                    <td className="py-3.5 px-4 text-slate-800">20</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
