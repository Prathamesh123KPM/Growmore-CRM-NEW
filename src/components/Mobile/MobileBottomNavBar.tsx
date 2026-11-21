import React from 'react';
import {
  LayoutDashboard,
  Users,
  CalendarCheck,
  FileCheck2,
  Menu,
  Plus
} from 'lucide-react';

export interface MobileBottomNavBarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  onOpenMenu: () => void;
  onQuickAddLead?: () => void;
  pendingApprovalsCount?: number;
  newLeadsCount?: number;
  overdueFollowupsCount?: number;
}

export function MobileBottomNavBar({
  currentView,
  onNavigate,
  onOpenMenu,
  onQuickAddLead,
  pendingApprovalsCount = 0,
  newLeadsCount = 0,
  overdueFollowupsCount = 0
}: MobileBottomNavBarProps) {
  const isDashboard = currentView === 'dashboard' || currentView.startsWith('dashboard/');
  const isLeads = currentView.startsWith('leads') || currentView === 'unassigned' || currentView === 'prospect' || currentView === 'opportunity';
  const isAgenda = currentView.includes('followups') || currentView.includes('site-visits') || currentView.includes('calendar');
  const isBookings = currentView.startsWith('bookings') || currentView === 'booking' || currentView === 'closed';

  return (
    <>
      {/* ── Mobile Floating Action Button (FAB) for Quick "+ Lead" ── */}
      <div className="md:hidden fixed right-4 bottom-20 z-40">
        <button
          type="button"
          onClick={() => {
            if (onQuickAddLead) {
              onQuickAddLead();
            } else {
              onNavigate('leads');
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('crm:open-new-lead'));
              }, 100);
            }
          }}
          className="group relative flex items-center gap-1.5 px-4 py-3 rounded-full bg-gradient-to-r from-[#00AFD1] to-indigo-600 text-white font-extrabold text-xs shadow-xl shadow-cyan-500/30 hover:shadow-cyan-500/50 active:scale-95 transition-all cursor-pointer border border-white/20 touch-manipulation"
          title="Add New Lead (Quick Action)"
        >
          <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center shrink-0">
            <Plus className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="tracking-wide">+ New Lead</span>
        </button>
      </div>

      {/* ── Mobile Native Bottom Tab Bar ── */}
      <nav
        aria-label="Mobile Navigation Bar"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-900/90 dark:bg-slate-950/95 backdrop-blur-xl border-t border-slate-800/80 shadow-[0_-8px_20px_rgba(0,0,0,0.35)] select-none"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)' }}
      >
        <div className="flex items-center justify-around px-2 pt-1.5">
          {/* Tab 1: Dashboard */}
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer relative touch-manipulation active:scale-95 ${
              isDashboard ? 'text-[#00AFD1]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className={`p-1 rounded-lg transition-colors ${isDashboard ? 'bg-[#00AFD1]/15 text-[#00AFD1]' : ''}`}>
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold tracking-tight mt-0.5">Dashboard</span>
            {isDashboard && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#00AFD1] shadow-[0_0_6px_#00AFD1] mt-0.5" />
            )}
          </button>

          {/* Tab 2: Leads */}
          <button
            type="button"
            onClick={() => onNavigate('leads')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer relative touch-manipulation active:scale-95 ${
              isLeads ? 'text-[#00AFD1]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className={`relative p-1 rounded-lg transition-colors ${isLeads ? 'bg-[#00AFD1]/15 text-[#00AFD1]' : ''}`}>
              <Users className="w-5 h-5" />
              {newLeadsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-black text-white shadow-xs">
                  {newLeadsCount > 99 ? '99+' : newLeadsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight mt-0.5">Leads</span>
            {isLeads && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#00AFD1] shadow-[0_0_6px_#00AFD1] mt-0.5" />
            )}
          </button>

          {/* Tab 3: Agenda / Follow-ups */}
          <button
            type="button"
            onClick={() => onNavigate('conversations/followups')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer relative touch-manipulation active:scale-95 ${
              isAgenda ? 'text-[#00AFD1]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className={`relative p-1 rounded-lg transition-colors ${isAgenda ? 'bg-[#00AFD1]/15 text-[#00AFD1]' : ''}`}>
              <CalendarCheck className="w-5 h-5" />
              {overdueFollowupsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white shadow-xs">
                  {overdueFollowupsCount > 99 ? '99+' : overdueFollowupsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight mt-0.5">Agenda</span>
            {isAgenda && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#00AFD1] shadow-[0_0_6px_#00AFD1] mt-0.5" />
            )}
          </button>

          {/* Tab 4: Bookings */}
          <button
            type="button"
            onClick={() => onNavigate('bookings/all-bookings')}
            className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all cursor-pointer relative touch-manipulation active:scale-95 ${
              isBookings ? 'text-[#00AFD1]' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className={`relative p-1 rounded-lg transition-colors ${isBookings ? 'bg-[#00AFD1]/15 text-[#00AFD1]' : ''}`}>
              <FileCheck2 className="w-5 h-5" />
              {pendingApprovalsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-amber-500 text-[9px] font-black text-slate-950 shadow-xs animate-pulse">
                  {pendingApprovalsCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight mt-0.5">Bookings</span>
            {isBookings && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#00AFD1] shadow-[0_0_6px_#00AFD1] mt-0.5" />
            )}
          </button>

          {/* Tab 5: Menu Drawer */}
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex flex-col items-center justify-center py-1 px-2.5 rounded-xl text-slate-400 hover:text-slate-200 transition-all cursor-pointer relative touch-manipulation active:scale-95"
            title="Open Full Navigation Drawer"
          >
            <div className="p-1 rounded-lg">
              <Menu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-bold tracking-tight mt-0.5">Menu</span>
          </button>
        </div>
      </nav>
    </>
  );
}
