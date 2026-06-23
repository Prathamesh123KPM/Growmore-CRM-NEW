import { useState } from "react";
import { 
  Bell, 
  RotateCw, 
  ChevronDown, 
  Phone, 
  Filter, 
  Calendar, 
  CheckCircle2, 
  AlertCircle,
  Plus
} from "lucide-react";

interface AgendaItem {
  id: string;
  name: string;
  stage: string;
  action: string;
  status: "Pending" | "Completed";
  time: string;
  assignedTo: string;
  flag: string;
}

export default function TodaysAgenda() {
  const [lastRefreshed, setLastRefreshed] = useState("Jun 10, 2026 01:44 PM");
  const [selectedRep, setSelectedRep] = useState("All Sales Persons");
  const [activeTab, setActiveTab] = useState<"agenda" | "tasks">("agenda");
  const [subFilter, setSubFilter] = useState<"visits" | "followups">("visits");

  const [agendaList, setAgendaList] = useState<AgendaItem[]>([
    {
      id: "28854",
      name: "Santosh (Owner)",
      stage: "Prospect",
      action: "Call",
      status: "Pending",
      time: "Jun 10, 2026 04:19 AM",
      assignedTo: "Arvind Sharma",
      flag: "🇮🇳"
    },
    {
      id: "11039",
      name: "Jigna Nilesh Thakkar",
      stage: "Opportunity",
      action: "Call",
      status: "Pending",
      time: "Jun 10, 2026 09:57 AM",
      assignedTo: "Nitu Rajbhar",
      flag: "🇮🇳"
    },
    {
      id: "2171",
      name: "Sawant sahadev",
      stage: "Opportunity",
      action: "Call",
      status: "Pending",
      time: "Jun 10, 2026 10:00 AM",
      assignedTo: "Tanvi Jadhav",
      flag: "🇮🇳"
    },
    {
      id: "74630",
      name: "Kailas joshi",
      stage: "Prospect",
      action: "Call",
      status: "Pending",
      time: "Jun 10, 2026 11:30 AM",
      assignedTo: "Arvind Sharma",
      flag: "🇮🇳"
    }
  ]);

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
    <div className="min-h-screen bg-slate-55 pt-20 pb-12 px-4 sm:px-6 lg:px-8 font-sans flex justify-center">
      {/* Mobile Frame Container for Exact Screenshot Replica */}
      <div className="w-full max-w-md bg-white border border-slate-200 shadow-xl rounded-[2.5rem] overflow-hidden flex flex-col relative min-h-[780px]">
        
        {/* Top Phone Notch / Border Element */}
        <div className="h-6 bg-slate-900 w-full flex items-center justify-between px-6 text-[10px] text-white font-mono shrink-0">
          <span>1:47</span>
          <div className="w-20 h-4 bg-black rounded-b-xl mx-auto absolute left-1/2 -translate-x-1/2 top-0"></div>
          <div className="flex items-center gap-1.5">
            <span className="text-[8px]">VoLTE</span>
            <div className="w-3 h-2 border border-white/60 rounded-xs bg-white/80"></div>
          </div>
        </div>

        {/* Header Section */}
        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div>
            <h1 className="text-base font-black text-slate-800 tracking-tight flex items-center gap-1">
              Today's Agenda
            </h1>
            <p className="text-[10px] text-slate-400 font-semibold">
              Refreshed at - {lastRefreshed}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={handleRefresh}
              className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-500 hover:text-slate-700 transition-colors"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <div className="relative p-1.5 hover:bg-slate-50 rounded-lg text-slate-500 hover:text-slate-700 cursor-pointer">
              <Bell className="w-4 h-4" />
              <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white font-bold text-[8px] w-4 h-4 rounded-full flex items-center justify-center border border-white">
                5
              </span>
            </div>
          </div>
        </div>

        {/* Body scroll area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-20">
          
          {/* Sales Person Dropdown Select */}
          <div className="relative">
            <select
              value={selectedRep}
              onChange={(e) => setSelectedRep(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 appearance-none outline-none focus:border-indigo-550 cursor-pointer"
            >
              <option value="All Sales Persons">Sales Person</option>
              <option value="Arvind Sharma">Arvind Sharma</option>
              <option value="Nitu Rajbhar">Nitu Rajbhar</option>
              <option value="Tanvi Jadhav">Tanvi Jadhav</option>
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Subtabs Toggle: Today's Agenda vs Tasks */}
          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-1 rounded-xl border border-slate-100">
            <button
              onClick={() => setActiveTab("agenda")}
              className={`py-2 text-center text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "agenda"
                  ? "bg-white text-indigo-600 border border-slate-200/60 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Today's Agenda
            </button>
            <button
              onClick={() => setActiveTab("tasks")}
              className={`py-2 text-center text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeTab === "tasks"
                  ? "bg-white text-indigo-600 border border-slate-200/60 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Tasks
            </button>
          </div>

          {/* Counts Sub-Buttons (Site Visits / Followups) */}
          <div className="grid grid-cols-2 gap-3 items-center">
            <button
              onClick={() => setSubFilter("visits")}
              className={`py-2.5 px-3 rounded-xl border text-center text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                subFilter === "visits"
                  ? "bg-indigo-50/50 border-indigo-200 text-indigo-600 ring-2 ring-indigo-50"
                  : "bg-slate-50 border-slate-200 text-slate-500"
              }`}
            >
              Site Visits: 3
            </button>

            {/* Circular Sync Loader in Center */}
            <div className="absolute left-1/2 -translate-x-1/2 w-7 h-7 bg-white rounded-full border border-slate-200 flex items-center justify-center shadow-sm z-10">
              <RotateCw className="w-3.5 h-3.5 text-slate-400 animate-spin" />
            </div>

            <button
              onClick={() => setSubFilter("followups")}
              className={`py-2.5 px-3 rounded-xl border text-center text-[11px] font-extrabold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                subFilter === "followups"
                  ? "bg-indigo-50/50 border-indigo-200 text-indigo-600 ring-2 ring-indigo-50"
                  : "bg-slate-50 border-slate-200 text-slate-500"
              }`}
            >
              Followups: 499
            </button>
          </div>

          {/* Agenda List cards */}
          <div className="space-y-3 pt-2">
            {agendaList
              .filter(item => selectedRep === "All Sales Persons" || item.assignedTo === selectedRep)
              .map((item) => (
                <div 
                  key={item.id}
                  className="bg-red-50/70 border border-red-100 rounded-2xl p-4 relative shadow-xs flex flex-col justify-between"
                >
                  {/* Alarm / Notification Icon Top Right */}
                  <div className="absolute top-4 right-4 text-red-550 cursor-pointer">
                    <Bell className="w-3.5 h-3.5 fill-red-100" />
                  </div>

                  {/* Client name & Country Flag */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs">{item.flag}</span>
                      <h3 className="font-extrabold text-slate-800 text-xs sm:text-sm">
                        {item.name}
                      </h3>
                    </div>
                    
                    {/* ID, Stage, Action type */}
                    <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold">
                      <span>#{item.id}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                      <span>{item.stage}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                      <span className="flex items-center gap-1">
                        <Phone className="w-2.5 h-2.5 text-slate-400" />
                        {item.action}
                      </span>
                    </div>
                  </div>

                  {/* Status / Scheduled Time Footer info */}
                  <div className="mt-4 pt-3.5 border-t border-red-100/60 flex items-center justify-between text-[10px]">
                    <div className="space-y-0.5">
                      <span className="text-red-600 font-black uppercase tracking-wider block">
                        {item.status}
                      </span>
                      <span className="text-slate-400 font-semibold">
                        at {item.time}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-100/50 rounded-full border border-red-200/40 text-red-700 font-extrabold text-[9px]">
                        By {item.assignedTo}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
          </div>

        </div>

        {/* Floating Action Button (FAB) at Bottom Right */}
        <button className="absolute bottom-5 right-5 w-12 h-12 rounded-full bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center shadow-lg cursor-pointer transition-transform hover:scale-105 active:scale-95 shrink-0 z-30">
          <Filter className="w-5 h-5 fill-white" />
        </button>

        {/* Navigation Indicator Bar at absolute bottom */}
        <div className="h-4 bg-white w-full flex items-center justify-center shrink-0 border-t border-slate-50">
          <div className="w-32 h-1 bg-slate-300 rounded-full"></div>
        </div>

      </div>
    </div>
  );
}
