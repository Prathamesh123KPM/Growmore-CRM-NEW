import React from 'react';
import { ChevronRight, Download, Filter, Plus, RefreshCw, ArrowLeft } from 'lucide-react';
import { goBackInCRM, getPreviousNavigationUrl, getViewDisplayName } from '../../utils/navigationHistory';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  category?: string;
  breadcrumbs: BreadcrumbItem[];
  badge?: {
    text: string;
    variant?: 'cyan' | 'emerald' | 'amber' | 'rose' | 'purple' | 'indigo';
  };
  actions?: React.ReactNode;
  icon?: React.ReactNode;
  showBackToDashboard?: boolean;
  showBackToLeads?: boolean;
  className?: string;
}

const BADGE_STYLES: Record<string, string> = {
  cyan:    'bg-[#00AFD1]/10 text-[#00AFD1] border-[#00AFD1]/20',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber:   'bg-amber-50 text-amber-700 border-amber-200',
  rose:    'bg-rose-50 text-rose-700 border-rose-200',
  purple:  'bg-purple-50 text-purple-700 border-purple-200',
  indigo:  'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export default function PageHeader({
  title,
  subtitle,
  category,
  breadcrumbs,
  badge,
  actions,
  icon,
  showBackToDashboard = true,
  showBackToLeads,
  className = '',
}: PageHeaderProps) {
  // Auto-detect if this page belongs to the Leads module
  const isLeadsChild = showBackToLeads ?? (
    breadcrumbs.some(b => b.label.toLowerCase() === 'leads') &&
    title.toLowerCase() !== 'all leads' &&
    title.toLowerCase() !== 'leads'
  );

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-xs px-4 py-4 sm:px-6 sm:py-5 mb-5 animate-in fade-in duration-200 font-sans ${className}`}>
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-2 font-medium overflow-x-auto whitespace-nowrap no-scrollbar">
        {breadcrumbs.map((b, i) => {
          const isLast = i === breadcrumbs.length - 1;
          const isLeads = b.label.toLowerCase() === 'leads';
          const isSiteVisits = b.label.toLowerCase() === 'site visits';
          const isFollowups = b.label.toLowerCase() === 'follow-ups' || b.label.toLowerCase() === 'followups';
          return (
            <React.Fragment key={i}>
              {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
              {isLast ? (
                <span className="text-slate-900 font-bold">{b.label}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const target = b.href || (
                      isLeads ? '?view=leads' :
                      isSiteVisits ? '?view=conversations/site-visits' :
                      isFollowups ? '?view=conversations/followups' :
                      '?view=dashboard'
                    );
                    window.history.pushState({}, '', target);
                    window.dispatchEvent(new Event('popstate'));
                  }}
                  className="hover:text-[#00AFD1] cursor-pointer transition-colors flex items-center gap-0.5 underline-offset-2 hover:underline"
                  title={`Navigate to ${b.label}`}
                >
                  {b.label}
                </button>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Title & Actions Row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          {icon && (
            <div className="w-10 h-10 rounded-xl bg-[#00AFD1]/10 border border-[#00AFD1]/20 flex items-center justify-center text-[#00AFD1] shrink-0 shadow-xs">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight break-words">{title}</h1>
              {badge && (
                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md border uppercase font-mono tracking-wider ${BADGE_STYLES[badge.variant ?? 'cyan']}`}>
                  {badge.text}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:max-w-[50%] justify-start sm:justify-end">
          {showBackToDashboard && (
            <button
              type="button"
              onClick={() => {
                goBackInCRM();
              }}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 group"
              title="Go back to last page"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span>Back</span>
            </button>
          )}
          {actions}
        </div>
      </div>
    </div>
  );
}
