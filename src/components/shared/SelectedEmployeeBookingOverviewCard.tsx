import React from 'react';
import { Award, BookOpen, Building2, CheckCircle2, DollarSign, Target, TrendingUp, X } from 'lucide-react';
import { Lead } from '../../types';
import { SelectedEmployeeAccountantOverview, getBrokerageReceivedYesNo, getInvoiceProjectName } from '../../utils/accountantBookingUtils';
import { resolveBookingApprovedAt, resolveBookingSubmittedAt } from '../../utils/bookingDatesUtils';
import { formatDate, formatINR, formatINRCompact, formatLeadId, getBookingRevenue } from '../../utils/formatUtils';
import { parseAgreementValue } from '../../leadRouting';

interface SelectedEmployeeBookingOverviewCardProps {
  overview: SelectedEmployeeAccountantOverview;
  onClearEmployee?: () => void;
  onSelectBooking?: (lead: Lead) => void;
}

export const SelectedEmployeeBookingOverviewCard: React.FC<SelectedEmployeeBookingOverviewCardProps> = ({
  overview,
  onClearEmployee,
  onSelectBooking,
}) => {
  const pct = Math.max(0, overview.achievementPercentage);
  const barWidth = Math.min(100, pct);

  return (
    <div className="bg-white rounded-2xl border-2 border-emerald-300/80 shadow-sm overflow-hidden animate-in fade-in duration-200 font-sans">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center font-black shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-white truncate">
                {overview.employeeName} — Employee Booking &amp; Target Performance
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-white/10 border border-white/20 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                {overview.branch}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {overview.role || 'Sales Staff'} · Showing completed bookings, revenue, agreement value, and target achievement.
            </p>
          </div>
        </div>
        {onClearEmployee && (
          <button
            type="button"
            onClick={onClearEmployee}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            All Employees
          </button>
        )}
      </div>

      {/* 4 Core Financial & Target KPI Tiles */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* 1. Total Booking Count */}
          <div className="p-3.5 rounded-2xl bg-cyan-50/70 border border-cyan-200 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-cyan-800">
              <span>Total Bookings Completed</span>
              <BookOpen className="w-3.5 h-3.5 text-cyan-600" />
            </div>
            <p className="text-2xl font-black text-slate-900 font-mono">
              {overview.totalBookingCount}
              <span className="text-xs font-bold text-slate-500 ml-1.5">
                {overview.totalBookingCount === 1 ? 'Booking' : 'Bookings'}
              </span>
            </p>
            <p className="text-[10.5px] font-semibold text-slate-600">
              {overview.unitTargetAssigned > 0
                ? `Unit Target: ${overview.totalBookingCount} / ${overview.unitTargetAssigned} (${overview.unitAchievementPercentage}%)`
                : `Brokerage: ${overview.brokerageYesCount} Yes · ${overview.brokerageNoCount} No`}
              {overview.cancelledBookingCount > 0 ? ` · ${overview.cancelledBookingCount} Cancelled` : ''}
            </p>
          </div>

          {/* 2. Total Revenue Generated */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-indigo-800">
              <span>Total Revenue Generated</span>
              <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <p className="text-2xl font-black text-indigo-800 font-mono truncate" title={formatINR(overview.totalRevenue)}>
              {formatINRCompact(overview.totalRevenue)}
            </p>
            <p className="text-[10.5px] font-mono font-bold text-slate-600 truncate">
              {formatINR(overview.totalRevenue)}
            </p>
          </div>

          {/* 3. Total Agreement Value */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-800">
              <span>Total Agreement Value</span>
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <p className="text-2xl font-black text-emerald-700 font-mono truncate" title={formatINR(overview.totalAgreementValue)}>
              {formatINRCompact(overview.totalAgreementValue)}
            </p>
            <p className="text-[10.5px] font-mono font-bold text-slate-600 truncate">
              {formatINR(overview.totalAgreementValue)}
            </p>
          </div>

          {/* 4. Target Assigned vs Target Achieved */}
          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-amber-900">
              <span>Target Assigned vs Achieved</span>
              <Target className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-2xl font-black text-amber-800 font-mono">
                {overview.targetAssigned > 0 ? `${pct}%` : 'No Target'}
              </span>
              <span className="text-[10.5px] font-mono font-bold text-slate-700 truncate">
                {formatINRCompact(overview.targetAchieved)} / {overview.targetAssigned > 0 ? formatINRCompact(overview.targetAssigned) : '—'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-amber-200/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-600' : pct >= 50 ? 'bg-[#00AFD1]' : 'bg-amber-500'}`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
            <p className="text-[10px] font-mono text-slate-600 truncate">
              Assigned: <strong>{overview.targetAssigned > 0 ? formatINR(overview.targetAssigned) : 'Not Set'}</strong> · Achieved: <strong>{formatINR(overview.targetAchieved)}</strong>
            </p>
          </div>
        </div>

        {/* All Completed Bookings Table for Selected Employee */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              All Bookings Completed by {overview.employeeName} ({overview.completedBookings.length})
            </span>
            {overview.cancelledBookingCount > 0 && (
              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-lg border border-rose-200">
                {overview.cancelledBookingCount} Cancelled (Excluded from Revenue &amp; Target)
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                  <th className="px-3.5 py-2.5">Customer &amp; Lead ID</th>
                  <th className="px-3.5 py-2.5">Project &amp; Unit</th>
                  <th className="px-3.5 py-2.5">Submitted / Approved Dates</th>
                  <th className="px-3.5 py-2.5 text-right">Agreement Value</th>
                  <th className="px-3.5 py-2.5 text-right">Revenue</th>
                  <th className="px-3.5 py-2.5 text-center">Brokerage Recd</th>
                  <th className="px-3.5 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.completedBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-400 font-medium">
                      No completed bookings recorded for {overview.employeeName} yet.
                    </td>
                  </tr>
                ) : (
                  overview.completedBookings.map(bk => {
                    const agVal =
                      parseAgreementValue(
                        bk.bookingAgreementValue ?? (bk as any).agreementValue ?? bk.bookingValue ?? bk.budget ?? 0
                      ) || 0;
                    const revVal = getBookingRevenue(bk) || 0;
                    const subAt = resolveBookingSubmittedAt(bk);
                    const appAt = resolveBookingApprovedAt(bk);
                    const brokYesNo = getBrokerageReceivedYesNo(bk);
                    const isApproved = bk.bookingApprovalStatus === 'Approved';

                    return (
                      <tr
                        key={bk.id}
                        onClick={() => onSelectBooking?.(bk)}
                        className={`transition-colors ${onSelectBooking ? 'cursor-pointer hover:bg-emerald-50/40' : 'hover:bg-slate-50'}`}
                      >
                        <td className="px-3.5 py-2.5">
                          <span className="font-bold text-slate-900 block">{bk.bookingCustomerName || bk.name}</span>
                          <span className="text-[10px] font-mono text-slate-400">{formatLeadId(bk)}</span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-semibold text-slate-800 block">{getInvoiceProjectName(bk) || 'Growmore Project'}</span>
                          <span className="text-[10px] text-[#00AFD1] font-bold">Unit {bk.bookingUnitNo || bk.unitNumber || '—'}</span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[10.5px] whitespace-nowrap">
                          <div>
                            <span className="text-slate-400 font-sans font-bold uppercase text-[9px] mr-1">Sub:</span>
                            <span>{subAt ? formatDate(subAt) : (bk.createdDate || '—')}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 font-sans font-bold uppercase text-[9px] mr-1">Appr:</span>
                            <span className={appAt ? 'text-emerald-700 font-bold' : 'text-amber-700 font-semibold'}>
                              {appAt ? formatDate(appAt) : 'Pending'}
                            </span>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {agVal > 0 ? formatINR(agVal) : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {revVal > 0 ? formatINR(revVal) : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${brokYesNo === 'Yes' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {brokYesNo}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-center whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {isApproved && <CheckCircle2 className="w-3 h-3" />}
                            {isApproved ? 'Approved' : (bk.bookingApprovalStatus || 'Pending')}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
