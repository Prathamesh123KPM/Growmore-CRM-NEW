import { getCloudLeads } from '../../services/cloudLeadState';
import { syncLeadToFirebase } from '../../firebaseSync';
import {
  markBookingNotificationReadRemote,
  syncBookingNotificationForLead,
} from '../../services/bookingApprovalNotificationService';
import { syncLeadToAcceptedBookingsLedger } from '../../services/acceptedBookingsService';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  BookOpen, Users, FileText, DollarSign, Plus, Filter, Search, Calendar,
  ShieldCheck, CheckCircle2, XCircle, Clock, ArrowLeft, BarChart3,
  Eye, Phone, Mail, MapPin, Building2, Home, CheckCircle, FileCheck,
  Landmark, Tag, UserCheck, AlertTriangle, Printer, Sparkles, ExternalLink,
  Edit, Check, RefreshCw, Send, AlertCircle, MessageCircle, Info, Download, UserPlus
} from 'lucide-react';
import PageHeader from '../../components/pages/PageHeader';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { useLiveStaff } from '../../data';
import { getStoredMasterProjects } from '../../projectsData';
import { getStoredActiveCampaigns } from '../../services/metaApiService';
import { getAllLeadSourceOptions, getStoredLeadSources, subscribeToLeadSources } from '../../services/leadSourcesService';
import { exportDataToCSV } from '../../utils/exportUtils';
import { buildTelHref, getCallAnchorTouchProps, handleCallLinkClick } from '../../utils/callUtils';
import {
  isAccountantUser,
  isCancelledBookingRecord,
  getBrokerageReceivedYesNo,
  applyBrokerageReceivedUpdate,
  matchesAccountantBranchFilter,
  buildAccountantBranchOptions
} from '../../utils/accountantBookingUtils';
import { Lead, Staff } from '../../types';
import { isBookedLead, isBookingPendingApproval, isBookingConfirmed, parseAgreementValue, formatLeadSourceDisplay, getUserScopedLeads } from '../../leadRouting';
import {
  canUserAccessBookingRecord,
  canUserEditBookingForm,
  canUserViewAllBranchBookings,
  getUserBookingBranch,
  isBookingBranchHeadUser,
  scopeBookingRecordsForUser,
} from '../../utils/bookingAccessUtils';
import { goBackInCRM, getPreviousNavigationUrl, getViewDisplayName } from '../../utils/navigationHistory';
import {
  isBookingUnique,
  normalizeLeadId,
  normalizeUnit,
  extractUnitFromText,
  generateBookingIdempotencyKey,
  checkAndStoreIdempotencyKey,
  runLocalStorageBookingCleanup
} from '../../utils/bookingCleanupUtils';
import { isDemoModeAllowed } from '../../utils/envUtils';
import { formatINR, formatINRCompact, formatDate, formatDateOnly, formatLeadId, formatBookingId, getLeadAdminTooltip, getBookingAdminTooltip, getBookingRevenue, parseRupees } from '../../utils/formatUtils';
import {
  applyCanonicalBookingDetailAliases,
  applyCanonicalTokenAmountFields,
  extractBookingCarpetArea,
  extractBookingOtherCharges,
  extractBookingTokenAmount,
  extractBookingTokenNumeric,
  formatBookingTokenDisplay,
  parseTokenAmountValue,
  validateBookingMandatoryFields,
} from '../../utils/bookingValidationUtils';
import {
  buildBookingStageFields,
  isBookingOfferStage,
  matchesBookingStageFilter,
  resolveLeadBookingStage,
} from '../../utils/bookingStageUtils';
import {
  extractAllInclusiveValueDisplay,
  resolveOfficialAgreementValue,
} from '../../utils/bookingAgreementUtils';
import {
  buildBookingSubmissionMetadata,
  buildBookingApprovalMetadata,
  resolveBookingSubmittedAt,
  resolveBookingApprovedAt
} from '../../utils/bookingDatesUtils';
import { isQaTestLead, isQaTestBooking } from '../../utils/qaTestDataCleanup';

export interface BookingItem {
  id: string;
  displayId?: string;
  leadId: string;
  rawLead?: Lead;
  unitNumber?: string;
  projectName?: string;
  bookingName: string;
  applicantName: string;
  projectUnit: string;
  stage: string;
  source: string;
  bookedBySales: string;
  bookedOn: string;
  bookingSubmittedAt?: string;
  bookingApprovedAt?: string;
  agreementValue?: string;
  amountNumber?: number;
  bookingRevenue?: number;
  revenueNumber?: number;
  bookingTokenAmount?: string | number;
  tokenAmount?: number;
  idempotencyKey?: string;
}

export function resolveBookingLead(b: BookingItem | any, leads: Lead[]): Lead | undefined {
  if (!b) return undefined;
  if (b.rawLead) return b.rawLead as Lead;
  const cleanLeadRef = String(b.leadId || '').replace(/^#/, '').trim();
  const cleanIdRef = String(b.id || '').replace(/^BK-/, '').trim();
  return leads.find(
    l =>
      l.id === b.leadId ||
      l.id === cleanLeadRef ||
      l.id === cleanIdRef ||
      formatLeadId(l) === cleanLeadRef ||
      formatLeadId(l) === b.leadId ||
      formatBookingId(l) === b.displayId ||
      formatBookingId(l) === b.id
  );
}

export function computeBookingsTotalRevenue(bookingsList: BookingItem[], leads: Lead[]): number {
  return bookingsList.reduce((acc, b) => {
    const matchedLead = resolveBookingLead(b, leads);
    const rev = Math.max(getBookingRevenue(matchedLead), getBookingRevenue(b), Number(b?.revenueNumber) || 0);
    return acc + rev;
  }, 0);
}

/**
 * Safely extracts the numeric agreement value from a lead, handling cases where
 * lead.budget is a number, string, range, or missing without throwing TypeErrors.
 */
export function safeGetAgreementValue(lead?: Lead | null): number {
  if (!lead) return 0;
  return resolveOfficialAgreementValue(lead);
}

// 👑 Full Booking Review & Confirmation Modal
function FullBookingModal({
  lead,
  currentUser,
  onClose,
  onConfirm,
  onCancel,
  onSaveEdit
}: {
  lead: Lead;
  currentUser: Staff;
  onClose: () => void;
  onConfirm: (lead: Lead) => void;
  onCancel: (lead: Lead) => void;
  onSaveEdit: (lead: Lead) => void;
}) {
  const liveStaff = useLiveStaff();
  const canEditBooking = canUserEditBookingForm(currentUser, lead, liveStaff);
  const [isEditing, setIsEditing] = useState(false);

  // Editable Form State
  const [editName, setEditName] = useState(lead.bookingCustomerName || lead.name || '');
  const [editPhone, setEditPhone] = useState(lead.bookingCustomerPhone || lead.phone || '');
  const [editEmail, setEditEmail] = useState(lead.bookingCustomerEmail || lead.email || '');
  const [editAddress, setEditAddress] = useState(lead.address || '');
  const [editProject, setEditProject] = useState(lead.bookingProjectName || lead.projectInterested || '');
  const [editUnitNumber, setEditUnitNumber] = useState(lead.bookingUnitNo || lead.unitNumber || '');
  const [editBuildingName, setEditBuildingName] = useState(lead.buildingName || '');
  const [editFloorNumber, setEditFloorNumber] = useState(lead.floorNumber || '');
  const [editUnitType, setEditUnitType] = useState(lead.unitType || '');
  const [editCarpetArea, setEditCarpetArea] = useState(extractBookingCarpetArea(lead));
  const [editOtherCharges, setEditOtherCharges] = useState(extractBookingOtherCharges(lead));
  const [editBookingStage, setEditBookingStage] = useState(resolveLeadBookingStage(lead));
  const [editValidationErrors, setEditValidationErrors] = useState<{ carpetArea?: string; otherCharges?: string; tokenAmount?: string }>({});
  const initialValNum = safeGetAgreementValue(lead);
  const [editAgreementValue, setEditAgreementValue] = useState(initialValNum > 0 ? String(initialValNum) : '');
  const initialRevNum = getBookingRevenue(lead);
  const [editRevenue, setEditRevenue] = useState(initialRevNum > 0 ? String(initialRevNum) : '');
  const [editTokenAmount, setEditTokenAmount] = useState(extractBookingTokenAmount(lead));
  const [editBasicCost, setEditBasicCost] = useState(lead.basicPropertyCost || '');
  const [editAllInclusive, setEditAllInclusive] = useState(extractAllInclusiveValueDisplay(lead));
  const [editLoanStatus, setEditLoanStatus] = useState(lead.loanStatus || '');
  const [editBankName, setEditBankName] = useState(lead.bankName || '');
  const [editLoanAmount, setEditLoanAmount] = useState(lead.loanAmount || '');
  const [editNotes, setEditNotes] = useState(lead.notes || '');

  React.useEffect(() => {
    if (isEditing) return;
    const rev = getBookingRevenue(lead);
    const agVal = safeGetAgreementValue(lead);
    setEditRevenue(rev > 0 ? String(rev) : '');
    setEditAgreementValue(agVal > 0 ? String(agVal) : '');
    setEditTokenAmount(extractBookingTokenAmount(lead));
    setEditBasicCost(lead.basicPropertyCost || '');
    setEditAllInclusive(extractAllInclusiveValueDisplay(lead));
    setEditCarpetArea(extractBookingCarpetArea(lead));
    setEditOtherCharges(extractBookingOtherCharges(lead));
    setEditBookingStage(resolveLeadBookingStage(lead));
  }, [lead, isEditing]);

  const isApproved = lead.bookingApprovalStatus === 'Approved';
  const isCancelled = lead.bookingApprovalStatus === 'Cancelled' || (lead.status as string) === 'Booking Cancelled';
  const isPending = !isApproved && !isCancelled;

  const submittedByName = (() => {
    const reqBy = lead.bookingApprovalRequestedBy?.trim();
    if (reqBy && reqBy !== 'Staff Member' && reqBy !== 'Staff' && reqBy !== 'Unassigned') return reqBy;
    const assigned = lead.assignedTo?.trim();
    if (assigned && assigned !== 'Staff Member' && assigned !== 'Staff' && assigned !== 'Unassigned') return assigned;
    return currentUser?.name || 'Sandeep Sharma';
  })();

  const cleanPhone = (lead.phone || '').replace(/[^0-9]/g, '');
  const submittedAtRaw = resolveBookingSubmittedAt(lead);
  const approvedAtRaw = resolveBookingApprovedAt(lead);
  const bookedDateFormatted = submittedAtRaw
    ? formatDate(submittedAtRaw)
    : (lead.createdDate || 'Recent');
  const approvedDateFormatted = approvedAtRaw
    ? formatDate(approvedAtRaw)
    : (isPending ? 'Pending Admin Approval' : isCancelled ? 'Not Approved' : 'Confirmed');

  const handleSaveEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBooking) {
      setIsEditing(false);
      alert('Access Restricted: Only Admin and Branch Head can edit booking details.');
      return;
    }
    const mandatoryCheck = validateBookingMandatoryFields({
      carpetArea: editCarpetArea,
      otherCharges: editOtherCharges,
    });
    const hadStoredToken = Boolean(extractBookingTokenAmount(lead));
    const tokenTrimmed = String(editTokenAmount ?? '').trim();
    const tokenCheck =
      tokenTrimmed !== '' || hadStoredToken
        ? parseTokenAmountValue(tokenTrimmed, { required: true })
        : parseTokenAmountValue(undefined, { required: false });
    if (!mandatoryCheck.valid || !tokenCheck.valid) {
      setEditValidationErrors({
        ...mandatoryCheck.errors,
        ...(tokenCheck.error ? { tokenAmount: tokenCheck.error } : {}),
      });
      return;
    }
    setEditValidationErrors({});
    const parsedRev = parseRupees(editRevenue);
    const revValue = parsedRev > 0 ? parsedRev : undefined;
    const stageFields = buildBookingStageFields(editBookingStage);
    const baseUpdated: Lead = {
      ...lead,
      name: editName.trim(),
      bookingCustomerName: editName.trim(),
      phone: editPhone.trim(),
      bookingCustomerPhone: editPhone.trim(),
      email: editEmail.trim(),
      bookingCustomerEmail: editEmail.trim(),
      address: editAddress.trim(),
      projectInterested: editProject,
      bookingProjectName: editProject,
      unitNumber: editUnitNumber.trim(),
      bookingUnitNo: editUnitNumber.trim(),
      buildingName: editBuildingName.trim(),
      floorNumber: editFloorNumber.trim(),
      unitType: editUnitType,
      bookingStage: stageFields.bookingStage,
      bookingStatus: stageFields.bookingStatus,
      bookingConfirmationStage: stageFields.bookingConfirmationStage,
      bookingOfferCategory: stageFields.bookingOfferCategory,
      bookingAgreementValue: parseAgreementValue(editAgreementValue) || (editAgreementValue ? String(editAgreementValue).trim() : undefined),
      agreementValue: parseAgreementValue(editAgreementValue) || (editAgreementValue ? String(editAgreementValue).trim() : undefined),
      agreementValueSource: 'explicit_agreement_value',
      bookingValue: parseAgreementValue(editAgreementValue) > 0 ? formatINR(parseAgreementValue(editAgreementValue)) : (editAgreementValue ? String(editAgreementValue).trim() : undefined),
      bookingRevenue: revValue,
      revenue: revValue,
      revenueAmount: revValue,
      bookingBrokerageEarned: revValue,
      brokerageAmount: revValue !== undefined ? String(revValue) : undefined,
      ...(tokenCheck.numericValue !== null
        ? applyCanonicalTokenAmountFields({}, tokenCheck.numericValue)
        : {}),
      basicPropertyCost: editBasicCost.trim(),
      allInclusivePackage: editAllInclusive.trim(),
      allInclusiveValue: editAllInclusive.trim() || undefined,
      loanStatus: editLoanStatus as any,
      bankName: editBankName.trim(),
      loanAmount: editLoanAmount.trim(),
      notes: editNotes.trim()
    };
    onSaveEdit(applyCanonicalBookingDetailAliases(baseUpdated, mandatoryCheck.carpetArea, mandatoryCheck.otherCharges));
    setIsEditing(false);
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 font-sans">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* ── MODAL HEADER ── */}
        <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 p-5 text-white flex items-center justify-between shrink-0 border-b border-purple-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-400/30 flex items-center justify-center text-amber-300 shadow-inner shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-white">Full Property Booking Dossier</h3>
                <span 
                  className="px-2 py-0.5 rounded-md bg-white/10 text-white/90 text-[10px] font-mono font-bold"
                  title={getBookingAdminTooltip(lead)}
                >
                  {formatBookingId(lead)} ({formatLeadId(lead)})
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                  isApproved
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : isCancelled
                    ? 'bg-slate-700 text-slate-300 border border-slate-600'
                    : 'bg-amber-400/20 text-amber-300 border border-amber-400/40 animate-pulse'
                }`}>
                  {isApproved ? '✅ Confirmed Deal' : isCancelled ? '🚫 Cancelled' : '⏳ Pending Admin Permission'}
                </span>
                {isBookingOfferStage(resolveLeadBookingStage(lead)) && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/30 text-indigo-100 border border-indigo-400/40">
                    🎯 {resolveLeadBookingStage(lead)}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5 font-medium">
                Customer: <strong className="text-white">{lead.bookingCustomerName || lead.name}</strong> · Project: <strong className="text-white">{lead.bookingProjectName || lead.projectInterested}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="hidden sm:flex p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition-colors cursor-pointer text-xs items-center gap-1 font-bold"
              title="Print Booking Sheet"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
            >
              ✕
            </button>
          </div>
        </div>

        {/* ── STATUS ALERT CALLOUT ── */}
        <div className="px-6 pt-4 pb-1">
          {isPending && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-900 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full bg-amber-500 animate-ping shrink-0" />
                <div className="text-xs">
                  <strong className="font-extrabold text-amber-950">Action Required by Sandeep Sharma:</strong> Booking submitted by <strong className="font-extrabold text-slate-900">{submittedByName}</strong>. Please review all terms below, then confirm deal.
                </div>
              </div>
              <button
                onClick={() => onConfirm(lead)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs shadow-md shadow-emerald-700/30 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95 shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" /> ✅ Confirm Booking Now
              </button>
            </div>
          )}

          {isApproved && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-emerald-900 text-xs shadow-xs">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <strong className="font-black text-emerald-950">Booking Verified & Confirmed!</strong> This property deal has been officially approved by {lead.bookingApprovedBy || 'Sandeep Sharma'} Admin.
                </div>
              </div>
              {approvedAtRaw && (
                <span className="text-[11px] font-mono font-bold text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-emerald-200 shrink-0">
                  Approved: {approvedDateFormatted}
                </span>
              )}
            </div>
          )}

          {isCancelled && (
            <div className="p-3 rounded-2xl bg-slate-100 border border-slate-300 flex items-center gap-2.5 text-slate-800 text-xs shadow-xs">
              <XCircle className="w-4 h-4 text-slate-500 shrink-0" />
              <div>
                <strong className="font-black text-slate-900">Booking Cancelled:</strong> {lead.cancellationReason || 'Cancelled by Admin'}
                {lead.refundStatus && <span className="text-slate-500 ml-2">(Refund: {lead.refundStatus})</span>}
              </div>
            </div>
          )}
        </div>

        {/* ── TOP KPI SUMMARY TILES ── */}
        <div className="px-6 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Agreement Value (Cost)</span>
            <p className="text-xl font-black text-emerald-700 font-mono mt-0.5">
              {(() => {
                const num = safeGetAgreementValue(lead);
                return num > 0 ? formatINR(num) : '—';
              })()}
            </p>
            {extractAllInclusiveValueDisplay(lead) && (
              <span className="text-[9.5px] font-semibold text-slate-500 block truncate mt-0.5" title="Reference only — not included in revenue">
                All-Incl. (Ref): {extractAllInclusiveValueDisplay(lead)}
              </span>
            )}
          </div>
          <div className="bg-purple-50/70 p-3.5 rounded-2xl border border-purple-200/80">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-black uppercase text-purple-600 tracking-wider block">Booking Revenue</span>
              {!isEditing && canEditBooking && (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="text-[9.5px] font-black text-purple-700 hover:text-purple-900 underline cursor-pointer"
                >
                  {getBookingRevenue(lead) > 0 ? 'Edit' : '+ Add'}
                </button>
              )}
            </div>
            <p className="text-xl font-black text-purple-800 font-mono mt-0.5">
              {(() => {
                const rev = getBookingRevenue(lead);
                return rev > 0 ? formatINR(rev) : '—';
              })()}
            </p>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Token Paid</span>
            <p className="text-xl font-black text-slate-900 font-mono mt-0.5 flex items-center gap-1.5">
              {formatBookingTokenDisplay(lead)}
              {extractBookingTokenAmount(lead) && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 uppercase">Received</span>
              )}
            </p>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Unit & Config</span>
            <p className="text-sm font-black text-slate-800 mt-1 truncate" title={`${lead.unitType || ''} ${lead.bookingUnitNo || lead.unitNumber ? `#${lead.bookingUnitNo || lead.unitNumber}` : ''}`.trim() || '—'}>
              {(`${lead.unitType || ''} ${lead.bookingUnitNo || lead.unitNumber ? `#${lead.bookingUnitNo || lead.unitNumber}` : ''}`.trim()) || '—'}
            </p>
            <span className="text-[10px] text-slate-500 block truncate">{lead.bookingProjectName || lead.projectInterested || '—'}</span>
          </div>
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-1">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Submitted & Approved</span>
            <p className="text-xs font-black text-slate-800 truncate">{submittedByName}</p>
            <span className="text-[10px] text-slate-500 block font-mono">Sub: {bookedDateFormatted}</span>
            <span className={`text-[10px] block font-mono font-bold ${approvedAtRaw ? 'text-emerald-700' : 'text-amber-700'}`}>
              Appr: {approvedDateFormatted}
            </span>
          </div>
        </div>

        {/* ── SCROLLABLE MODAL BODY ── */}
        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-4 text-xs">
          
          {isEditing ? (
            /* Inline Edit Form */
            <form onSubmit={handleSaveEditSubmit} noValidate className="space-y-4 bg-slate-50 p-5 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Edit className="w-4 h-4 text-purple-600" /> Edit Booking Data & Terms
                </h4>
                <span className="text-[11px] text-slate-400">Update fields and save changes</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Applicant Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Contact Phone *</label>
                  <input
                    type="text"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-mono text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Email Address</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Project *</label>
                  <input
                    type="text"
                    required
                    value={editProject}
                    onChange={(e) => setEditProject(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Unit / Flat No *</label>
                  <input
                    type="text"
                    required
                    value={editUnitNumber}
                    onChange={(e) => setEditUnitNumber(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Tower / Wing</label>
                  <input
                    type="text"
                    value={editBuildingName}
                    onChange={(e) => setEditBuildingName(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Unit Type</label>
                  <select
                    value={editUnitType}
                    onChange={(e) => setEditUnitType(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="1RK">1RK</option>
                    <option value="1BHK">1BHK</option>
                    <option value="2BHK">2BHK</option>
                    <option value="3BHK">3BHK</option>
                    <option value="Commercial Shop">Commercial Shop</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Carpet Area (sq.ft.) *</label>
                  <input
                    type="text"
                    required
                    value={editCarpetArea}
                    onChange={(e) => {
                      setEditCarpetArea(e.target.value);
                      if (editValidationErrors.carpetArea) setEditValidationErrors(prev => ({ ...prev, carpetArea: undefined }));
                    }}
                    placeholder="e.g. 650 sq.ft."
                    className={`w-full p-2.5 bg-white border rounded-xl font-bold text-slate-900 focus:outline-none ${
                      editValidationErrors.carpetArea ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-purple-600'
                    }`}
                  />
                  {editValidationErrors.carpetArea && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{editValidationErrors.carpetArea}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Other Things / Other Charges *</label>
                  <input
                    type="text"
                    required
                    value={editOtherCharges}
                    onChange={(e) => {
                      setEditOtherCharges(e.target.value);
                      if (editValidationErrors.otherCharges) setEditValidationErrors(prev => ({ ...prev, otherCharges: undefined }));
                    }}
                    placeholder="e.g. Parking ₹1,50,000, Floor Rise, Society Charges"
                    className={`w-full p-2.5 bg-white border rounded-xl font-bold text-slate-900 focus:outline-none ${
                      editValidationErrors.otherCharges ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-purple-600'
                    }`}
                  />
                  {editValidationErrors.otherCharges && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{editValidationErrors.otherCharges}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Agreement Value (Property Cost) *</label>
                  <input
                    type="text"
                    required
                    value={editAgreementValue}
                    onChange={(e) => setEditAgreementValue(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-mono font-bold text-emerald-700 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">All-Inclusive Value (Ref)</label>
                  <input
                    type="text"
                    placeholder="e.g. ₹ 46,00,000"
                    value={editAllInclusive}
                    onChange={(e) => setEditAllInclusive(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-mono text-slate-700 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-purple-700 uppercase mb-1 flex items-center justify-between">
                    <span>Revenue (₹)</span>
                    {parseRupees(editRevenue) > 0 && (
                      <span className="font-mono text-[9.5px] text-purple-600 normal-case">
                        {formatINR(parseRupees(editRevenue))}
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 50000 or 1.5 L"
                    value={editRevenue}
                    onChange={(e) => setEditRevenue(e.target.value)}
                    className="w-full p-2.5 bg-white border border-purple-200 rounded-xl font-mono font-bold text-purple-800 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Token Paid *</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 100000 or 50000.50"
                    required
                    value={editTokenAmount}
                    onChange={(e) => {
                      setEditTokenAmount(e.target.value);
                      if (editValidationErrors.tokenAmount) {
                        setEditValidationErrors(prev => ({ ...prev, tokenAmount: undefined }));
                      }
                    }}
                    className={`w-full p-2.5 bg-white border rounded-xl font-mono text-slate-900 focus:outline-none ${
                      editValidationErrors.tokenAmount ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-purple-600'
                    }`}
                  />
                  {editValidationErrors.tokenAmount && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{editValidationErrors.tokenAmount}</p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Booking Stage *</label>
                  <select
                    value={editBookingStage}
                    onChange={(e) => setEditBookingStage(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="Confirmed">🟢 Confirmed</option>
                    <option value="Tentative Confirm">🟡 Tentative Confirm</option>
                    <option value="Token Paid">🔵 Token Paid</option>
                    <option value="Growmore Offer">✨ Growmore Offer</option>
                    <option value="Developer Offer">🏢 Developer Offer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Loan Status</label>
                  <select
                    value={editLoanStatus}
                    onChange={(e) => setEditLoanStatus(e.target.value as any)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-purple-600 cursor-pointer"
                  >
                    <option value="Self Funded">Self Funded</option>
                    <option value="Applied">Loan Applied</option>
                    <option value="Sanctioned">Loan Sanctioned</option>
                    <option value="Disbursed">Loan Disbursed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Booking Notes / Remarks</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 font-black text-white shadow-md cursor-pointer"
                >
                  Save Updates
                </button>
              </div>
            </form>
          ) : (
            /* Comprehensive Read-Only Dossier View */
            <div className="space-y-4">
              
              {/* Section 1 & 2: Grid Layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* 👤 Applicant Profile Card */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-purple-600" /> 1. Buyer & Applicant Profile
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      KYC Verified
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Full Legal Name</span>
                      <strong className="text-sm text-slate-900 font-extrabold">{lead.bookingCustomerName || lead.name}</strong>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase block">Phone Number</span>
                        <span className="font-mono font-bold text-slate-800 text-xs block">{lead.phone}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildTelHref(lead.phone)}
                          {...getCallAnchorTouchProps()}
                          onClick={(e) => handleCallLinkClick(e, lead.phone)}
                          className="crm-call-action p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center justify-center"
                          title="Call Customer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${lead.bookingCustomerName || lead.name}, regarding your property booking at ${lead.projectInterested || 'Growmore'}...`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 rounded-xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 transition-colors flex items-center gap-1 font-bold text-[11px]"
                          title="Open WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp
                        </a>
                      </div>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Email Address</span>
                      <span className="text-slate-700 font-medium">{lead.bookingCustomerEmail || lead.email || '—'}</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Residential Address</span>
                      <span className="text-slate-600 font-medium">{lead.address || '—'}</span>
                    </div>
                  </div>
                </div>

                {/* 🏢 Property & Unit Allotment Card */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-teal-600" /> 2. Unit Allotment & Specs
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 font-bold text-[10px]">
                      Unit Reserved
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Project</span>
                      <strong className="text-xs text-slate-900 font-extrabold">{lead.bookingProjectName || lead.projectInterested || '—'}</strong>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Unit / Flat No</span>
                      <strong className="text-xs text-indigo-700 font-black font-mono">
                        {lead.bookingUnitNo || lead.unitNumber ? `Flat #${lead.bookingUnitNo || lead.unitNumber}` : '—'}
                      </strong>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Tower / Building</span>
                      <span className="text-slate-700 font-medium">{lead.buildingName || '—'}</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Floor Number</span>
                      <span className="text-slate-700 font-medium">{lead.floorNumber || '—'}</span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Configuration</span>
                      <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 font-extrabold text-[11px] inline-block">
                        {lead.unitType || '—'}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Carpet Area</span>
                      <span className="text-slate-700 font-medium font-mono">{extractBookingCarpetArea(lead) ? `${extractBookingCarpetArea(lead)} sq.ft.` : '—'}</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Section 3 & 4: Commercial & Loan Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* 💰 Financial Terms & Payment */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> 3. Financial & Payment Terms
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                      Agreement Verified
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200">
                      <span className="font-bold text-emerald-900">Agreement Value (Official Property Cost):</span>
                      <strong className="text-base font-black text-emerald-800 font-mono">
                        {(() => {
                          const num = safeGetAgreementValue(lead);
                          return num > 0 ? formatINR(num) : '—';
                        })()}
                      </strong>
                    </div>

                    <div className="flex justify-between items-center bg-purple-50/70 p-2.5 rounded-xl border border-purple-200">
                      <span className="font-bold text-purple-900">Booking Revenue:</span>
                      <div className="flex items-center gap-2">
                        <strong className="text-base font-black text-purple-800 font-mono">
                          {(() => {
                            const rev = getBookingRevenue(lead);
                            return rev > 0 ? formatINR(rev) : '—';
                          })()}
                        </strong>
                        {canEditBooking && (
                          <button
                            type="button"
                            onClick={() => setIsEditing(true)}
                            className="px-2 py-0.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer transition-colors"
                          >
                            {getBookingRevenue(lead) > 0 ? 'Edit' : '+ Add Revenue'}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-between items-center text-xs px-1">
                      <span className="text-slate-500 font-medium">Token Received:</span>
                      <span className="font-mono font-bold text-slate-900">{formatBookingTokenDisplay(lead)}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs px-1">
                      <span className="text-slate-500 font-medium">Basic Cost of Unit:</span>
                      <span className="font-mono text-slate-700">{lead.basicPropertyCost || '—'}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs px-1">
                      <span className="text-slate-500 font-medium">All-Inclusive Value (Reference Only):</span>
                      <span className="text-slate-700 font-semibold font-mono">{extractAllInclusiveValueDisplay(lead) || '—'}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs px-1">
                      <span className="text-slate-500 font-medium">Booking Stage / Offer:</span>
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 font-extrabold text-[11px]">
                        {resolveLeadBookingStage(lead)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-xs px-1">
                      <span className="text-slate-500 font-medium">Other Things / Charges:</span>
                      <span className="text-slate-800 font-bold">{extractBookingOtherCharges(lead) || '—'}</span>
                    </div>

                    {lead.offerApplied && (
                      <div className="flex justify-between items-center text-xs px-1">
                        <span className="text-amber-700 font-medium">Special Offer Applied:</span>
                        <span className="text-amber-800 font-bold">{lead.offerApplied}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 🏦 Home Loan & Sourcing Team */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-blue-600" /> 4. Home Loan & Team Attribution
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px]">
                      {lead.loanStatus || '—'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Financing Method:</span>
                      <span className="font-bold text-slate-800">{lead.loanStatus || '—'}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Bank / Financial Institution:</span>
                      <span className="font-semibold text-slate-800">{lead.bankName || '—'}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Sanctioned Loan Amount:</span>
                      <span className="font-mono font-bold text-blue-700">{lead.loanAmount ? formatINR(lead.loanAmount) : '—'}</span>
                    </div>

                    <div className="border-t border-slate-100 pt-2 flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Submitted By Employee:</span>
                      <strong className="text-slate-900 font-extrabold">{submittedByName}</strong>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Booking Submitted Date:</span>
                      <span className="text-slate-800 font-mono font-bold">{bookedDateFormatted}</span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Booking Approved Date:</span>
                      <span className={`font-mono font-bold ${approvedAtRaw ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {approvedDateFormatted}
                      </span>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 font-medium">Source Attribution:</span>
                      <span className="text-slate-600 font-medium">{lead.source || '—'}</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Section 5: Notes & Special Conditions */}
              {lead.notes && (
                <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-1.5">
                  <span className="text-[10px] font-black uppercase text-amber-800 tracking-wider flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-amber-600" /> Booking Notes & Customer Conditions
                  </span>
                  <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">{lead.notes}</p>
                </div>
              )}

              {/* Section 6: Audit History Logs */}
              {lead.changeLogs && lead.changeLogs.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500" /> Audit Log & System History
                  </span>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {lead.changeLogs.map(log => (
                      <div key={log.id} className="text-[11px] p-2 rounded-xl bg-white border border-slate-200/70 flex items-start justify-between gap-2">
                        <div>
                          <strong className="font-bold text-slate-800 block">{log.action}</strong>
                          <span className="text-slate-500 text-[10.5px]">{log.details}</span>
                        </div>
                        <span className="text-[9.5px] text-slate-400 font-mono shrink-0">{log.timestamp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

        </div>

        {/* ── MODAL FOOTER ACTIONS ── */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[11px]">Submitted: {bookedDateFormatted}</span>
            <span>•</span>
            <span className={`font-mono text-[11px] font-bold ${approvedAtRaw ? 'text-emerald-700' : 'text-amber-700'}`}>
              Approved: {approvedDateFormatted}
            </span>
            <span>•</span>
            <span className="font-medium text-slate-700">By: {submittedByName}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {!isEditing && canEditBooking && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors flex items-center gap-1"
              >
                <Edit className="w-3.5 h-3.5" /> Edit Details
              </button>
            )}

            {canEditBooking && !isApproved && !isCancelled && (
              <button
                type="button"
                onClick={() => onCancel(lead)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs cursor-pointer transition-colors"
              >
                Cancel / Reject
              </button>
            )}

            {canEditBooking && isApproved && (
              <button
                type="button"
                onClick={() => onCancel(lead)}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-extrabold text-xs cursor-pointer transition-colors"
              >
                Cancel Booking
              </button>
            )}

            {canEditBooking && !isApproved && (
              <button
                type="button"
                onClick={() => onConfirm(lead)}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-lg shadow-emerald-700/30 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-[1.02] active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4 text-white" /> ✅ Confirm & Approve Deal
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
            >
              Close
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}

// 👑 Dedicated Admin Bookings & Approval Page for Sandeep Sharma
export function AdminBookingsPage({
  leads,
  onUpdateLead,
  currentUser,
  initialReviewLeadId,
  onClearInitialReviewLeadId
}: {
  leads: Lead[];
  onUpdateLead: (lead: Lead) => void;
  currentUser: Staff;
  initialReviewLeadId?: string;
  onClearInitialReviewLeadId?: () => void;
}) {
  const liveStaff = useLiveStaff();
  const canManageBookings = canUserEditBookingForm(currentUser, undefined, liveStaff);
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Approved' | 'Rejected' | 'Cancelled'>('Pending');
  const hasUserSelectedFilterRef = useRef(false);
  const [search, setSearch] = useState('');

  // Selected Booking for Full Dossier Review
  const [selectedLeadForReview, setSelectedLeadForReview] = useState<Lead | null>(null);
  const lastAutoOpenedIdRef = useRef<string | null>(null);

  // New Booking Creation Modal State
  const [isNewBookingModalOpen, setIsNewBookingModalOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [newApplicantName, setNewApplicantName] = useState('');
  const [newApplicantPhone, setNewApplicantPhone] = useState('');
  const [newProject, setNewProject] = useState('Decent Skyrise');
  const [newUnitNumber, setNewUnitNumber] = useState('');
  const [newConfig, setNewConfig] = useState('2BHK');
  const [newCarpetArea, setNewCarpetArea] = useState('');
  const [newOtherCharges, setNewOtherCharges] = useState('');
  const [newBookingFieldErrors, setNewBookingFieldErrors] = useState<{ carpetArea?: string; otherCharges?: string; tokenAmount?: string }>({});
  const [newBookingStage, setNewBookingStage] = useState('Confirmed');
  const [newAgreementValue, setNewAgreementValue] = useState('4500000');
  const [newAllInclusive, setNewAllInclusive] = useState('');
  const [newTokenPaid, setNewTokenPaid] = useState('100000');
  const [newSalesExecutive, setNewSalesExecutive] = useState('Nilesh Bhagat');
  const [newNotes, setNewNotes] = useState('');
  const [isSavingNewBooking, setIsSavingNewBooking] = useState(false);
  const [newBookingIdempotencyKey, setNewBookingIdempotencyKey] = useState('');

  // Toast Notification State
  const [confirmationToast, setConfirmationToast] = useState<string | null>(null);

  // Cancellation Modal State
  const [cancellingLead, setCancellingLead] = useState<Lead | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('Customer Financial Issues / Loan Rejection');
  const [customCancellationReason, setCustomCancellationReason] = useState<string>('');
  const [cancellationNotes, setCancellationNotes] = useState<string>('');
  const [refundStatus, setRefundStatus] = useState<'Full Refund' | 'Partial Refund / Token Deducted' | 'No Refund' | 'Pending'>('Full Refund');

  // Standard Cancellation Reason Presets
  const CANCELLATION_REASONS = [
    'Customer Financial Issues / Loan Rejection',
    'Customer Changed Mind / Selected Alternate Property',
    'Delay in Project Progress / Possession Date',
    'Personal / Family Emergency',
    'Disagreement on Pricing / Agreement Terms',
    'Other Reason'
  ];

  // Status classification helpers
  const isLeadCancelled = (l: Lead) => {
    if (!l) return false;
    const approval = String(l.bookingApprovalStatus || '').toLowerCase();
    const st = String(l.status || '').toLowerCase();
    return approval === 'cancelled' || approval === 'rejected' || st === 'booking cancelled' || st.includes('cancelled') || st.includes('rejected');
  };
  const isLeadPending = (l: Lead) => {
    if (!l || isLeadCancelled(l)) return false;
    return isBookingPendingApproval(l);
  };
  const isLeadConfirmed = (l: Lead) => !isLeadCancelled(l) && isBookingConfirmed(l);

  // Extract all booked leads or leads with booking details
  const bookedLeads = useMemo(() => {
    return (leads || []).filter(l => {
      if (!l) return false;
      const stLower = String(l.status || '').toLowerCase().trim();
      const stageLower = String((l as any).stage || '').toLowerCase().trim();
      return (
        l.status === 'Booked' ||
        l.status === 'Deal Closed' ||
        (l.status as string) === 'Booking Done' ||
        stLower === 'booking' ||
        stLower === 'bookings' ||
        stLower === 'booking done' ||
        stLower === 'confirmed' ||
        stLower === 'tentative confirm' ||
        stLower === 'token paid' ||
        stageLower === 'booking' ||
        stageLower === 'bookings' ||
        stageLower === 'booking done' ||
        (l.status as string) === 'Won' ||
        (l.status as string) === 'Booking Cancelled' ||
        l.bookingApprovalStatus === 'Cancelled' ||
        l.bookingApprovalStatus === 'Approved' ||
        l.bookingApprovalStatus === 'Pending Approval' ||
        !!l.bookingValue ||
        !!l.bookingAgreementValue ||
        !!(l as any).agreementValue ||
        !!l.bookingCustomerName ||
        !!l.bookingApprovalStatus ||
        isBookedLead(l)
      );
    });
  }, [leads]);

  useEffect(() => {
    const targetId = (initialReviewLeadId || '').trim();
    if (!targetId) {
      lastAutoOpenedIdRef.current = null;
      return;
    }
    if (lastAutoOpenedIdRef.current === targetId) return;

    const matchedLead =
      bookedLeads.find(l => l.id === targetId || (l as any).leadId === targetId) ||
      (leads || []).find(l => l.id === targetId || (l as any).leadId === targetId);

    if (matchedLead) {
      lastAutoOpenedIdRef.current = targetId;
      if (isLeadCancelled(matchedLead)) {
        setFilter('Cancelled');
      } else if (isLeadPending(matchedLead)) {
        setFilter('Pending');
      } else if (isLeadConfirmed(matchedLead)) {
        setFilter('Approved');
      } else {
        setFilter('All');
      }
      setSelectedLeadForReview(matchedLead);
    }
  }, [initialReviewLeadId, bookedLeads, leads]);

  const pendingCount = bookedLeads.filter(isLeadPending).length;
  const approvedCount = bookedLeads.filter(isLeadConfirmed).length;
  const rejectedCount = bookedLeads.filter(l => String(l.bookingApprovalStatus || '').toLowerCase() === 'rejected').length;
  const cancelledCount = bookedLeads.filter(isLeadCancelled).length;

  useEffect(() => {
    if (!hasUserSelectedFilterRef.current && filter === 'Pending' && pendingCount === 0 && bookedLeads.length > 0) {
      setFilter('All');
    }
  }, [filter, pendingCount, bookedLeads.length]);

  const filteredLeads = useMemo(() => {
    return (bookedLeads || []).filter(l => {
      if (!l) return false;
      const q = String(search || '').toLowerCase().trim();
      const custName = String(l.bookingCustomerName || l.name || '').toLowerCase();
      const phone = String(l.phone || '').toLowerCase();
      const project = String(l.bookingProjectName || l.projectInterested || '').toLowerCase();
      const assigned = String(l.bookingApprovalRequestedBy || l.assignedTo || '').toLowerCase();

      const matchesSearch = !q || custName.includes(q) || phone.includes(q) || project.includes(q) || assigned.includes(q);

      let matchesFilter = true;
      if (filter === 'Pending') {
        matchesFilter = isLeadPending(l);
      } else if (filter === 'Approved') {
        matchesFilter = isLeadConfirmed(l);
      } else if (filter === 'Rejected') {
        matchesFilter = String(l.bookingApprovalStatus || '').toLowerCase() === 'rejected';
      } else if (filter === 'Cancelled') {
        matchesFilter = isLeadCancelled(l);
      } else if (filter === 'All') {
        matchesFilter = true;
      }

      return matchesSearch && matchesFilter;
    });
  }, [bookedLeads, search, filter]);

  // Confirm Deal Handler
  const handleAcceptBooking = (lead: Lead) => {
    if (!canUserEditBookingForm(currentUser, lead, liveStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can modify or approve bookings.');
      return;
    }
    const approvalNowIso = new Date().toISOString();
    const nowStr = formatDate(approvalNowIso);
    const approvalPatch = buildBookingApprovalMetadata({
      existingLead: lead,
      approvedBy: currentUser.name,
      nowIso: approvalNowIso,
    });
    const updatedLead: Lead = {
      ...lead,
      status: 'Booked',
      stage: 'Booked',
      _cleanSlateVersion: '20261127_v8',
      ...approvalPatch,
      changeLogs: [{
        id: `log_approved_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Approved & Confirmed by Admin',
        details: `Booking for ${lead.bookingCustomerName || lead.name} (${lead.projectInterested || lead.bookingProjectName || 'Property'}) accepted & confirmed by ${currentUser.name} Admin on ${nowStr}.`
      }, ...(lead.changeLogs || [])]
    } as Lead;
    syncLeadToAcceptedBookingsLedger(updatedLead);
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    onUpdateLead(updatedLead);
    if (selectedLeadForReview && selectedLeadForReview.id === lead.id) {
      setSelectedLeadForReview(updatedLead);
    } else if (filter === 'Pending' && pendingCount <= 1) {
      // Automatically show the newly confirmed deal when the last pending item is approved
      setFilter('Approved');
    }
    setConfirmationToast(`🎉 Deal Confirmed! Booking for ${lead.bookingCustomerName || lead.name} approved on ${nowStr}.`);
    setTimeout(() => setConfirmationToast(null), 5000);
  };

  // Save inline edit from Full Booking Modal
  const handleSaveLeadEdit = (updatedLead: Lead) => {
    if (!canUserEditBookingForm(currentUser, updatedLead, liveStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit booking details.');
      return;
    }
    const nowStr = formatDate(new Date());
    const leadWithLog: Lead = {
      ...updatedLead,
      changeLogs: [{
        id: `log_edit_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Terms Updated by Admin',
        details: `Booking dossier modified by ${currentUser.name} Admin.`
      }, ...(updatedLead.changeLogs || [])]
    };
    onUpdateLead(leadWithLog);
    setSelectedLeadForReview(leadWithLog);
    setConfirmationToast(`✏️ Booking details updated successfully.`);
    setTimeout(() => setConfirmationToast(null), 4000);
  };

  const handleRejectBooking = (lead: Lead) => {
    if (!canUserEditBookingForm(currentUser, lead, liveStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can reject bookings.');
      return;
    }
    const nowStr = formatDate(new Date());
    const updatedLead: Lead = {
      ...lead,
      bookingApprovalStatus: 'Rejected',
      changeLogs: [{
        id: `log_rejected_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Permission Rejected by Admin',
        details: `Booking request for ${lead.bookingCustomerName || lead.name} was rejected by Sandeep Sharma Admin.`
      }, ...(lead.changeLogs || [])]
    };
    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([lead.id]);
    onUpdateLead(updatedLead);
    alert(`❌ Booking Rejected.\nBooking request for ${lead.bookingCustomerName || lead.name} has been rejected.`);
  };

  // Open Cancel Modal
  const handleOpenCancelModal = (lead: Lead) => {
    setCancellingLead(lead);
    setCancellationReason('Customer Financial Issues / Loan Rejection');
    setCustomCancellationReason('');
    setCancellationNotes('');
    setRefundStatus('Full Refund');
  };

  // Confirm Cancellation Submission
  const handleConfirmCancellation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingLead) return;
    if (!canUserEditBookingForm(currentUser, cancellingLead, liveStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can cancel bookings.');
      setCancellingLead(null);
      return;
    }

    const finalReason = cancellationReason === 'Other Reason'
      ? (customCancellationReason.trim() || 'Other Reason')
      : cancellationReason;

    const nowStr = formatDate(new Date());
    const logDetails = `Booking Cancelled by ${currentUser.name}. Reason: ${finalReason}. Refund Status: ${refundStatus}.${cancellationNotes.trim() ? ` Notes: ${cancellationNotes.trim()}` : ''}`;

    const updatedLead: Lead = {
      ...cancellingLead,
      status: 'Booking Cancelled' as any,
      bookingStatus: 'Booking Cancelled',
      bookingConfirmationStage: undefined,
      bookingApprovalStatus: 'Cancelled',
      cancellationReason: finalReason,
      cancellationNotes: cancellationNotes.trim(),
      cancelledAt: new Date().toISOString(),
      cancelledBy: currentUser.name,
      refundStatus: refundStatus,
      changeLogs: [{
        id: `log_cancelled_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Cancelled',
        details: logDetails
      }, ...(cancellingLead.changeLogs || [])]
    };

    syncBookingNotificationForLead(updatedLead);
    markBookingNotificationReadRemote([cancellingLead.id]);
    onUpdateLead(updatedLead);
    if (selectedLeadForReview && selectedLeadForReview.id === cancellingLead.id) {
      setSelectedLeadForReview(updatedLead);
    }
    setCancellingLead(null);
    setConfirmationToast(`Booking for ${cancellingLead.bookingCustomerName || cancellingLead.name} was cancelled.`);
    setTimeout(() => setConfirmationToast(null), 5000);
  };

  // Handler for New Booking Submission
  const handleNewBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageBookings) {
      alert('Access Restricted: Only Admin and Branch Head can submit or edit booking forms.');
      return;
    }
    if (isSavingNewBooking) return;

    // Find the existing lead - booking form MUST link to existing lead_id and NEVER create a new lead
    let targetLead = leads.find(l => l.id === selectedLeadId);
    if (!targetLead && newApplicantName.trim()) {
      const cleanPhone = newApplicantPhone.replace(/[^0-9]/g, '');
      targetLead = leads.find(l => 
        (l.name && l.name.toLowerCase().trim() === newApplicantName.toLowerCase().trim()) ||
        (cleanPhone && l.phone && l.phone.replace(/[^0-9]/g, '') === cleanPhone)
      );
    }

    if (!targetLead) {
      alert('Notice: The booking form must link to an existing lead_id and never create a new lead. Please select an existing CRM lead.');
      return;
    }

    const mandatoryCheck = validateBookingMandatoryFields({
      carpetArea: newCarpetArea,
      otherCharges: newOtherCharges,
    });
    const tokenCheck = parseTokenAmountValue(newTokenPaid, { required: true });
    if (!mandatoryCheck.valid || !tokenCheck.valid) {
      setNewBookingFieldErrors({
        ...mandatoryCheck.errors,
        ...(tokenCheck.error ? { tokenAmount: tokenCheck.error } : {}),
      });
      alert([mandatoryCheck.message, tokenCheck.error].filter(Boolean).join(' '));
      return;
    }
    setNewBookingFieldErrors({});

    if (
      !newApplicantName.trim() ||
      newApplicantPhone.replace(/\D/g, '').length < 7 ||
      !newProject.trim() ||
      !newUnitNumber.trim() ||
      parseAgreementValue(newAgreementValue) <= 0
    ) {
      alert('Please fill in all required booking fields (Linked Lead, Applicant Name, Contact Phone, Project, Unit/Flat No, Carpet Area, Other Charges, Token Paid, and Agreement Value) before submitting.');
      return;
    }

    setIsSavingNewBooking(true);

    try {
      // 1. Idempotency Check
      const idemKey = newBookingIdempotencyKey || generateBookingIdempotencyKey();
      if (checkAndStoreIdempotencyKey(idemKey)) {
        console.warn('Duplicate booking submission prevented by idempotency key:', idemKey);
        setIsNewBookingModalOpen(false);
        setIsSavingNewBooking(false);
        return;
      }

      // 2. Unique Constraint on (lead_id / applicant, unit) for active bookings
      const normUnit = normalizeUnit(newUnitNumber || '101');
      const duplicateActive = leads.some(l => {
        const isAct = l.bookingApprovalStatus !== 'Cancelled' && (l.status as string) !== 'Booking Cancelled';
        const matchesLead = l.id === targetLead!.id;
        const sameUnit = normalizeUnit(l.bookingUnitNo || l.unitNumber) === normUnit;
        return isAct && matchesLead && sameUnit;
      });

      if (duplicateActive) {
        alert(`Notice: Lead "${targetLead.name}" already has an active booking on Unit "${newUnitNumber || '101'}".`);
        setIsSavingNewBooking(false);
        return;
      }

      // 3. Exact entered amount preservation (no hardcoded fallback like 25 L)
      const rawAgreement = newAgreementValue.trim();
      const valNum = parseAgreementValue(rawAgreement);
      const valStr = rawAgreement 
        ? formatINR(rawAgreement) 
        : (valNum > 0 ? formatINRCompact(valNum) : '—');
      const nowStr = formatDate(new Date());

      const newStageFields = buildBookingStageFields(newBookingStage);
      const baseNewLead: Lead = {
        ...targetLead,
        bookingCustomerName: newApplicantName.trim() || targetLead.bookingCustomerName || targetLead.name,
        bookingCustomerPhone: newApplicantPhone.trim() || targetLead.bookingCustomerPhone || targetLead.phone,
        projectInterested: newProject || targetLead.projectInterested,
        bookingProjectName: newProject || targetLead.bookingProjectName,
        bookingUnitNo: newUnitNumber.trim() || targetLead.bookingUnitNo || targetLead.unitNumber || '',
        unitNumber: newUnitNumber.trim() || targetLead.unitNumber || '',
        unitType: newConfig || targetLead.unitType || '',
        bookingAgreementValue: valStr,
        agreementValue: valStr,
        agreementValueSource: 'explicit_agreement_value',
        bookingValue: valStr,
        allInclusivePackage: newAllInclusive.trim(),
        allInclusiveValue: newAllInclusive.trim() || undefined,
        ...applyCanonicalTokenAmountFields({}, tokenCheck.numericValue),
        bookingIdempotencyKey: idemKey,
        status: 'Booked',
        ...buildBookingSubmissionMetadata({
          existingLead: targetLead,
          submittedBy: newSalesExecutive || targetLead.assignedTo || currentUser.name,
        }),
        bookingStage: newStageFields.bookingStage,
        bookingStatus: newStageFields.bookingStatus,
        bookingConfirmationStage: newStageFields.bookingConfirmationStage,
        ...(newStageFields.bookingOfferCategory ? { bookingOfferCategory: newStageFields.bookingOfferCategory } : {}),
        notes: newNotes.trim() ? `${targetLead.notes ? `${targetLead.notes}\n` : ''}${newNotes.trim()}` : targetLead.notes,
        changeLogs: [{
          id: `log_new_${Date.now()}`,
          timestamp: nowStr,
          user: newSalesExecutive || currentUser.name,
          role: 'Sales Executive',
          action: 'Booking Submitted for Admin Approval',
          details: `Booking for ${targetLead.name} (${newProject} #${newUnitNumber || '101'}, Carpet: ${mandatoryCheck.carpetArea}, Other Charges: ${mandatoryCheck.otherCharges}) submitted by ${newSalesExecutive}. Linked to existing lead ${formatLeadId(targetLead)}.`
        }, ...(targetLead.changeLogs || [])]
      };
      const updatedLead = applyCanonicalBookingDetailAliases(baseNewLead, mandatoryCheck.carpetArea, mandatoryCheck.otherCharges);

      onUpdateLead(updatedLead);
      setIsNewBookingModalOpen(false);
      setSelectedLeadId('');
      setNewApplicantName('');
      setNewApplicantPhone('');
      setNewUnitNumber('');
      setNewCarpetArea('');
      setNewOtherCharges('');
      setNewAllInclusive('');
      setNewTokenPaid('100000');
      setNewBookingFieldErrors({});
      setNewNotes('');
      setFilter('Pending');
      // Open full review modal immediately!
      setSelectedLeadForReview(updatedLead);
      setConfirmationToast(`📥 Booking submitted for ${updatedLead.name}! Review full details and confirm.`);
      setTimeout(() => setConfirmationToast(null), 5000);
    } finally {
      setIsSavingNewBooking(false);
    }
  };

  // 1-Click Demo Incoming Booking Generator
  const handleSimulateIncomingBooking = () => {
    // Must link to an existing unbooked lead and never create a new lead
    const targetLead = leads.find(l => !isBookedLead(l) && l.bookingApprovalStatus !== 'Pending Approval' && l.bookingApprovalStatus !== 'Approved') || leads[0];
    if (!targetLead) {
      alert('Notice: No CRM leads found. Bookings must be linked to an existing lead.');
      return;
    }

    const sampleProjects = ['Decent Skyrise', 'Fair Township', 'Joyville virar', 'Agami Sapphire', 'Sky Vinay Unique'];
    const sampleExecutives = ['Nilesh Bhagat', 'Pooja Pandey', 'Shubham Pandey', 'Arvind Sharma', 'Nandani Yadav'];
    const sampleUnits = ['B-402', 'C-104', 'A-801', 'T2-503', 'D-202'];
    const sampleConfigs = ['2BHK', '1BHK', '3BHK'];
    const sampleValues = ['4200000', '4850000', '3600000', '5500000'];

    const idx = Math.floor(Math.random() * sampleProjects.length);
    const project = sampleProjects[idx];
    const exec = sampleExecutives[idx % sampleExecutives.length];
    const unit = sampleUnits[idx % sampleUnits.length];
    const conf = sampleConfigs[idx % sampleConfigs.length];
    const valNum = Number(sampleValues[idx % sampleValues.length]);
    const valStr = formatINRCompact(valNum);
    const nowStr = formatDate(new Date());

    const updatedLead: Lead = {
      ...targetLead,
      bookingCustomerName: targetLead.bookingCustomerName || targetLead.name,
      bookingCustomerPhone: targetLead.bookingCustomerPhone || targetLead.phone,
      bookingProjectName: project,
      projectInterested: project,
      unitNumber: unit,
      bookingUnitNo: unit,
      unitType: conf,
      carpetAreaSqft: '685 sq.ft.',
      carpetArea: '685 sq.ft.',
      otherCharges: 'Parking ₹ 1,50,000 + Club & Society Charges',
      otherThings: 'Parking ₹ 1,50,000 + Club & Society Charges',
      bookingAgreementValue: valStr,
      agreementValue: valStr,
      agreementValueSource: 'explicit_agreement_value',
      bookingValue: valStr,
      bookingTokenAmount: '₹1,00,000',
      tokenAmount: 100000,
      basicPropertyCost: formatINR(Math.round(valNum * 0.9)),
      allInclusivePackage: formatINR(Math.round(valNum * 1.12)),
      allInclusiveValue: formatINR(Math.round(valNum * 1.12)),
      loanStatus: 'Applied',
      bankName: 'HDFC Bank',
      loanAmount: formatINR(valNum * 0.8),
      status: 'Booked',
      ...buildBookingSubmissionMetadata({
        existingLead: targetLead,
        submittedBy: exec,
      }),
      notes: `Site visit completed. Customer paid ₹1,00,000 token advance. Awaiting admin permission to confirm deal.`,
      changeLogs: [{
        id: `log_new_${Date.now()}`,
        timestamp: nowStr,
        user: exec,
        role: 'Sales Executive',
        action: 'Booking Submitted for Admin Approval',
        details: `Booking for ${targetLead.name} (${project} #${unit}) submitted by ${exec}. Linked to existing lead ${formatLeadId(targetLead)}.`
      }, ...(targetLead.changeLogs || [])]
    };

    onUpdateLead(updatedLead);
    setFilter('Pending');
    setSelectedLeadForReview(updatedLead);
    setConfirmationToast(`🔔 New booking arrived from ${exec}! Open to review.`);
    setTimeout(() => setConfirmationToast(null), 5000);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      {/* ── HEADER BANNER ── */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white p-5 rounded-3xl shadow-lg border border-purple-800/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-black text-white">Admin Master Bookings & Permission Approvals</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase">
              Sandeep Sharma Admin View
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1 font-medium">
            Review full property bookings submitted by employees & staff. Open full booking dossier to verify terms, then confirm deals.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {canManageBookings && (
            <button
              type="button"
              onClick={() => {
                setNewBookingIdempotencyKey(generateBookingIdempotencyKey());
                setIsSavingNewBooking(false);
                setIsNewBookingModalOpen(true);
              }}
              className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-2xl font-black text-xs shadow-md shadow-purple-950/40 flex items-center gap-2 cursor-pointer transition-all shrink-0 hover:scale-[1.02] active:scale-95"
            >
              <Plus className="w-4 h-4 text-white" /> + Submit New Booking
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.history.pushState({}, '', '?view=reports/booking');
                window.dispatchEvent(new Event('popstate'));
              }
            }}
            className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-2xl font-black text-xs shadow-md shadow-emerald-900/30 flex items-center gap-2 cursor-pointer transition-all shrink-0 hover:scale-[1.02] active:scale-95"
          >
            <BarChart3 className="w-4 h-4 text-white" /> 📊 Booking Reports
          </button>
        </div>
      </div>

      {/* ── INCOMING BOOKING NOTIFICATION CALLOUT ── */}
      {pendingCount > 0 && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-400/10 to-amber-500/15 border-2 border-amber-400/50 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm animate-in fade-in duration-300">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3.5 w-3.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-600"></span>
            </span>
            <div>
              <h4 className="text-xs sm:text-sm font-black text-amber-950 flex items-center gap-1.5">
                🔔 {pendingCount} New Property Booking{pendingCount > 1 ? 's' : ''} Awaiting Admin Permission & Confirmation!
              </h4>
              <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                Submitted by sales team. Sandeep Sharma, click below to open the full booking, view all applicant details & financial terms, and confirm the deal.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setFilter('Pending');
              const firstPending = bookedLeads.find(l => l.bookingApprovalStatus === 'Pending Approval' || (!l.bookingApprovalStatus && l.status === 'Booked'));
              if (firstPending) setSelectedLeadForReview(firstPending);
            }}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5 shrink-0 hover:scale-[1.02] active:scale-95"
          >
            <Eye className="w-4 h-4" /> Open Full Booking & Review
          </button>
        </div>
      )}

      {/* ── SUMMARY KPI CARDS ── */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="glass-card p-4 rounded-2xl">
          <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total Bookings</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">{bookedLeads.length}</p>
        </div>
        <div className={`p-4 rounded-2xl border shadow-xs transition-all ${
          pendingCount > 0 ? 'bg-amber-100/70 border-amber-400 ring-2 ring-amber-400/40' : 'glass-card'
        }`}>
          <span className="text-[10px] font-extrabold uppercase text-amber-800 dark:text-amber-300 tracking-wider flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Pending Permission
          </span>
          <p className="text-2xl font-black text-amber-900 dark:text-amber-200 font-mono mt-0.5">{pendingCount}</p>
        </div>
        <div className="glass-card p-4 rounded-2xl border-emerald-400/30 bg-emerald-50/50 dark:bg-emerald-950/20">
          <span className="text-[10px] font-extrabold uppercase text-emerald-800 dark:text-emerald-300 tracking-wider flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Confirmed Deals
          </span>
          <p className="text-2xl font-black text-emerald-900 dark:text-emerald-200 font-mono mt-0.5">{approvedCount}</p>
        </div>
        <div className="glass-card p-4 rounded-2xl border-slate-300/60 dark:border-white/10 bg-slate-50/50 dark:bg-slate-800/30">
          <span className="text-[10px] font-extrabold uppercase text-slate-600 dark:text-slate-400 tracking-wider flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-slate-500" /> Cancelled Bookings
          </span>
          <p className="text-2xl font-black text-slate-800 dark:text-white font-mono mt-0.5">{cancelledCount}</p>
        </div>
      </div>

      {/* ── CONTROLS & SEARCH BAR ── */}
      <div className="glass-panel p-4 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {(['Pending', 'All', 'Approved', 'Cancelled'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => {
                hasUserSelectedFilterRef.current = true;
                setFilter(tab as any);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all shrink-0 ${
                filter === tab
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/10'
              }`}
            >
              {tab === 'Pending' ? `⏳ Pending (${pendingCount})` : tab === 'Approved' ? `✅ Confirmed (${approvedCount})` : tab === 'Cancelled' ? `🚫 Cancelled (${cancelledCount})` : `All (${bookedLeads.length})`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {isDemoModeAllowed() && (
            <button
              type="button"
              onClick={handleSimulateIncomingBooking}
              className="px-3 py-2 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
              title="Create a sample incoming booking to test full review and confirm flow"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-600" /> ⚡ Simulate Incoming Booking
            </button>
          )}
          <div className="relative flex-1 sm:w-64">
            <input
              type="text"
              placeholder="Search buyer, project, staff..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-3.5 pr-8 py-2 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs bg-white/70 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-purple-600 font-medium"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* ── ADMIN MASTER BOOKINGS TABLE ── */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="p-3">BOOKING ID</th>
                <th className="p-3">BUYER / APPLICANT</th>
                <th className="p-3">PROJECT & UNIT</th>
                <th className="p-3">AGREEMENT VALUE</th>
                <th className="p-3">SUBMITTED BY EMPLOYEE</th>
                <th className="p-3">BOOKING DATES</th>
                <th className="p-3">STATUS</th>
                <th className="p-3 text-center min-w-[220px]">ADMIN PERMISSION ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredLeads.length > 0 ? (
                filteredLeads.map((lead, idx) => {
                  try {
                    const submittedByName = (() => {
                      const reqBy = typeof lead.bookingApprovalRequestedBy === 'string' ? lead.bookingApprovalRequestedBy.trim() : '';
                      if (reqBy && reqBy !== 'Staff Member' && reqBy !== 'Staff' && reqBy !== 'Unassigned') return reqBy;
                      const assigned = typeof lead.assignedTo === 'string' ? lead.assignedTo.trim() : '';
                      if (assigned && assigned !== 'Staff Member' && assigned !== 'Staff' && assigned !== 'Unassigned') return assigned;
                      return currentUser?.name || 'Sandeep Sharma';
                    })();

                    const isLeadApproved = isLeadConfirmed(lead);
                    const isLeadCancelledStatus = isLeadCancelled(lead);
                    const isLeadPendingStatus = isLeadPending(lead);

                    return (
                      <tr
                        key={lead.id ? `${lead.id}-${idx}` : `admin_bk_${idx}`}
                        onClick={() => setSelectedLeadForReview(lead)}
                        className={`hover:bg-purple-50/40 transition-colors cursor-pointer ${
                          isLeadPendingStatus ? 'bg-amber-50/20' : ''
                        }`}
                      >
                        {/* Column 0: BOOKING ID & LEAD ID */}
                        <td className="p-3 whitespace-nowrap">
                          <span 
                            title={getBookingAdminTooltip(lead)}
                            className="font-mono text-[#6b52d1] font-bold text-[11px] bg-purple-50 px-2 py-1 rounded-md border border-purple-200/60 inline-block shadow-2xs"
                          >
                            {formatBookingId(lead)}
                          </span>
                          <span 
                            title={getLeadAdminTooltip(lead)}
                            className="block text-[10px] text-slate-400 font-mono mt-0.5"
                          >
                            {formatLeadId(lead)}
                          </span>
                        </td>

                        <td className="p-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="text-slate-900 block font-bold text-xs hover:text-purple-700 transition-colors">
                              {lead.bookingCustomerName || lead.name}
                            </strong>
                            {((lead as any).isTestLead || String(lead.email || '').toLowerCase() === 'crmtest@example.com' || String(lead.name || '').toLowerCase().includes('crm test lead')) && (
                              <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded bg-purple-600 text-white border border-purple-500">
                                🧪 TEST LEAD
                              </span>
                            )}
                            <span className="text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded font-bold">
                              👁️ Open
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 font-mono block">📞 {lead.phone}</span>
                        </td>

                        <td className="p-3">
                          <span className="font-bold text-slate-800 block">{lead.bookingProjectName || lead.projectInterested}</span>
                          <span className="text-[10px] text-slate-500 font-mono block">
                            {lead.unitType || 'Flat'} {lead.bookingUnitNo || lead.unitNumber ? `#${lead.bookingUnitNo || lead.unitNumber}` : ''} {lead.buildingName ? `(${lead.buildingName})` : ''}
                          </span>
                        </td>

                        <td className="p-3 font-extrabold text-emerald-700 font-mono">
                          <div>
                            {(() => {
                              const valNum = safeGetAgreementValue(lead);
                              return valNum > 0 ? formatINR(valNum) : '—';
                            })()}
                          </div>
                          {extractBookingTokenAmount(lead) && (
                            <span className="text-[10px] font-bold text-slate-500 block">
                              Token: {formatBookingTokenDisplay(lead)}
                            </span>
                          )}
                          {getBookingRevenue(lead) > 0 && (
                            <span className="text-[10px] font-extrabold text-purple-700 block">
                              Rev: {formatINR(getBookingRevenue(lead))}
                            </span>
                          )}
                        </td>

                        <td className="p-3">
                          <span className="font-semibold text-slate-800 block">{submittedByName}</span>
                          <span className="text-[10px] text-slate-400 font-mono block">
                            Lead {formatLeadId(lead)}
                          </span>
                        </td>

                        <td className="p-3 whitespace-nowrap">
                          {(() => {
                            const subAt = resolveBookingSubmittedAt(lead);
                            const appAt = resolveBookingApprovedAt(lead);
                            return (
                              <div className="space-y-1 text-[10.5px]">
                                <div>
                                  <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Submitted:</span>
                                  <span className="font-mono font-semibold text-slate-800">
                                    {subAt ? formatDate(subAt) : '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Approved:</span>
                                  {appAt ? (
                                    <span className="font-mono font-bold text-emerald-700">{formatDate(appAt)}</span>
                                  ) : (
                                    <span className="font-semibold text-amber-700">
                                      {isLeadPendingStatus ? 'Pending Approval' : '—'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </td>

                        <td className="p-3">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isLeadApproved ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                            isLeadCancelledStatus ? 'bg-slate-100 text-slate-800 border border-slate-300' :
                            'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse'
                          }`}>
                            {isLeadApproved ? '✅ Confirmed' : isLeadCancelledStatus ? '🚫 Cancelled' : '⏳ Pending Permission'}
                          </span>
                          {lead.cancellationReason && (
                            <span className="block text-[9.5px] font-semibold text-rose-600 mt-1 max-w-[150px] truncate" title={lead.cancellationReason}>
                              Reason: {lead.cancellationReason}
                            </span>
                          )}
                        </td>

                        <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              onClick={() => setSelectedLeadForReview(lead)}
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-extrabold text-[10.5px] rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1"
                              title="Open Full Booking Dossier & Review All Details"
                            >
                              <Eye className="w-3.5 h-3.5 text-indigo-600" /> Review Booking
                            </button>

                            {canManageBookings && !isLeadApproved && (
                              <button
                                onClick={() => handleAcceptBooking(lead)}
                                className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10.5px] rounded-xl shadow-xs cursor-pointer transition-all"
                                title="Accept & Confirm Deal"
                              >
                                ✅ Accept
                              </button>
                            )}

                            {canManageBookings && !isLeadCancelledStatus && (
                              <button
                                onClick={() => handleOpenCancelModal(lead)}
                                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-[10.5px] rounded-xl shadow-xs cursor-pointer transition-all"
                                title="Cancel Booking with Reason"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  } catch (rowErr) {
                    console.error('Error rendering booking row for lead:', lead, rowErr);
                    return null;
                  }
                })
              ) : (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-500 space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold mx-auto text-xl border border-amber-200">
                      ⏳
                    </div>
                    <div>
                      <p className="font-bold text-slate-800 text-sm">
                        {filter === 'Pending' ? 'No Pending Bookings Waiting for Approval' : 'No bookings found matching current filter.'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                        {filter === 'Pending'
                          ? isDemoModeAllowed()
                            ? 'All active property bookings have been approved & confirmed. You can view all confirmed deals or simulate an incoming booking to test the review and confirmation workflow.'
                            : 'All active property bookings have been approved & confirmed.'
                          : 'Try changing your search or filter parameters to view bookings.'}
                      </p>
                    </div>
                    {filter === 'Pending' && (
                      <div className="flex items-center justify-center gap-2 pt-2">
                        <button
                          onClick={() => {
                            hasUserSelectedFilterRef.current = true;
                            setFilter('All');
                          }}
                          className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl cursor-pointer transition-all flex items-center gap-1.5"
                        >
                          <BookOpen className="w-3.5 h-3.5" /> View All Bookings ({bookedLeads.length})
                        </button>
                        {canManageBookings && isDemoModeAllowed() && (
                          <button
                            onClick={handleSimulateIncomingBooking}
                            className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs rounded-xl cursor-pointer transition-all flex items-center gap-1.5 shadow-sm"
                          >
                            <Sparkles className="w-3.5 h-3.5" /> ⚡ Create Demo Incoming Booking
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── FULL BOOKING REVIEW & CONFIRMATION MODAL ── */}
      {selectedLeadForReview && (
        <FullBookingModal
          lead={selectedLeadForReview}
          currentUser={currentUser}
          onClose={() => {
            setSelectedLeadForReview(null);
            lastAutoOpenedIdRef.current = null;
            onClearInitialReviewLeadId?.();
          }}
          onConfirm={(leadToConfirm) => {
            handleAcceptBooking(leadToConfirm);
          }}
          onCancel={(leadToCancel) => {
            handleOpenCancelModal(leadToCancel);
          }}
          onSaveEdit={(leadToSave) => {
            handleSaveLeadEdit(leadToSave);
          }}
        />
      )}

      {/* ── SUBMIT NEW BOOKING MODAL ── */}
      {isNewBookingModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden font-sans">
            <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-4 sm:p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  Admin Master Registration
                </span>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-amber-400" /> Submit New Property Booking Request
                </h3>
              </div>
              <button
                onClick={() => setIsNewBookingModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleNewBookingSubmit} noValidate className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Link to Existing CRM Lead <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  label="Lead"
                  showAllOption={false}
                  placeholder="-- Search & Choose Existing Lead to Book (Required) --"
                  value={selectedLeadId}
                  onChange={(lid) => {
                    setSelectedLeadId(lid);
                    const found = leads.find(l => l.id === lid);
                    if (found) {
                      setNewApplicantName(found.bookingCustomerName || found.name || '');
                      setNewApplicantPhone(found.bookingCustomerPhone || found.phone || '');
                      if (found.projectInterested) setNewProject(found.projectInterested);
                      if (found.unitNumber || found.bookingUnitNo) setNewUnitNumber(found.unitNumber || found.bookingUnitNo || '');
                      if (found.propertyType) setNewConfig(found.propertyType as string);
                      const preCarpet = extractBookingCarpetArea(found);
                      const preOther = extractBookingOtherCharges(found);
                      const preToken = extractBookingTokenAmount(found);
                      if (preCarpet) setNewCarpetArea(preCarpet);
                      if (preOther) setNewOtherCharges(preOther);
                      if (preToken) setNewTokenPaid(preToken);
                    }
                  }}
                  options={leads.map(l => ({
                    id: l.id,
                    label: `${formatLeadId(l)} - ${l.name} (${l.phone || 'No phone'})`,
                    sub: l.projectInterested || 'No project'
                  }))}
                  className="w-full"
                  buttonClassName="w-full justify-between bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Applicant Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Anand Shinde"
                    value={newApplicantName}
                    onChange={(e) => setNewApplicantName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98200 12345"
                    value={newApplicantPhone}
                    onChange={(e) => setNewApplicantPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Project Name *</label>
                  <select
                    value={newProject}
                    onChange={(e) => setNewProject(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="Decent Skyrise">Decent Skyrise</option>
                    <option value="Fair Township">Fair Township</option>
                    <option value="Joyville virar">Joyville virar</option>
                    <option value="Agami Sapphire">Agami Sapphire</option>
                    <option value="Shripal Shanti">Shripal Shanti</option>
                    <option value="Sky Vinay Unique">Sky Vinay Unique</option>
                    <option value="AV Smart City">AV Smart City</option>
                    <option value="Thakur Galaxy">Thakur Galaxy</option>
                    <option value="Rajlaxmi Park">Rajlaxmi Park</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Unit / Flat No *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tower B - Flat 502"
                    value={newUnitNumber}
                    onChange={(e) => setNewUnitNumber(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Config *</label>
                  <select
                    value={newConfig}
                    onChange={(e) => setNewConfig(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="1RK">1RK</option>
                    <option value="1BHK">1BHK</option>
                    <option value="2BHK">2BHK</option>
                    <option value="3BHK">3BHK</option>
                    <option value="Commercial Shop">Commercial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Agreement Value (Property Cost) (₹) *</label>
                  <input
                    type="number"
                    required
                    value={newAgreementValue}
                    onChange={(e) => setNewAgreementValue(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">All-Inclusive Value (Ref)</label>
                  <input
                    type="text"
                    placeholder="Optional (not for revenue)"
                    value={newAllInclusive}
                    onChange={(e) => setNewAllInclusive(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-700 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Token Paid (₹) <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="e.g. 100000 or 50000.50"
                    required
                    value={newTokenPaid}
                    onChange={(e) => {
                      setNewTokenPaid(e.target.value);
                      if (newBookingFieldErrors.tokenAmount) {
                        setNewBookingFieldErrors(prev => ({ ...prev, tokenAmount: undefined }));
                      }
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-mono text-slate-900 focus:outline-none ${
                      newBookingFieldErrors.tokenAmount ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-indigo-500'
                    }`}
                  />
                  {newBookingFieldErrors.tokenAmount && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{newBookingFieldErrors.tokenAmount}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Carpet Area (sq.ft.) <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 650 sq.ft."
                    value={newCarpetArea}
                    onChange={(e) => {
                      setNewCarpetArea(e.target.value);
                      if (newBookingFieldErrors.carpetArea) setNewBookingFieldErrors(prev => ({ ...prev, carpetArea: undefined }));
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none ${
                      newBookingFieldErrors.carpetArea ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-indigo-500'
                    }`}
                  />
                  {newBookingFieldErrors.carpetArea && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{newBookingFieldErrors.carpetArea}</p>
                  )}
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Other Things / Other Charges <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Parking ₹1,50,000, Floor Rise, Society Charges (or ₹ 0 / Nil)"
                    value={newOtherCharges}
                    onChange={(e) => {
                      setNewOtherCharges(e.target.value);
                      if (newBookingFieldErrors.otherCharges) setNewBookingFieldErrors(prev => ({ ...prev, otherCharges: undefined }));
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none ${
                      newBookingFieldErrors.otherCharges ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-indigo-500'
                    }`}
                  />
                  {newBookingFieldErrors.otherCharges && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{newBookingFieldErrors.otherCharges}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Booking Stage *</label>
                  <select
                    value={newBookingStage}
                    onChange={(e) => setNewBookingStage(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="Confirmed">🟢 Confirmed</option>
                    <option value="Tentative Confirm">🟡 Tentative Confirm</option>
                    <option value="Token Paid">🔵 Token Paid</option>
                    <option value="Growmore Offer">✨ Growmore Offer</option>
                    <option value="Developer Offer">🏢 Developer Offer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Sales Executive Who Sourced Deal</label>
                  <select
                    value={newSalesExecutive}
                    onChange={(e) => setNewSalesExecutive(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 focus:outline-none focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="Nilesh Bhagat">Nilesh Bhagat</option>
                    <option value="Shubham Pandey">Shubham Pandey</option>
                    <option value="Pooja Pandey">Pooja Pandey</option>
                    <option value="Arvind Sharma">Arvind Sharma</option>
                    <option value="Nandani Yadav">Nandani Yadav</option>
                    <option value="Shashank Tiwari">Shashank Tiwari</option>
                    <option value="Sandeep Sharma">Sandeep Sharma</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">Remarks / Payment Conditions</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Token paid via cheque, loan pre-check in progress..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewBookingModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingNewBooking || !newApplicantName.trim()}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold rounded-xl shadow-md shadow-indigo-600/30 cursor-pointer transition-all flex items-center gap-1.5"
                >
                  {isSavingNewBooking ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Submitting Booking...
                    </>
                  ) : (
                    'Submit Booking for Approval'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CANCEL BOOKING REASON MODAL ── */}
      {cancellingLead && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-[10000] animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 font-sans">
            
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <div className="w-9 h-9 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black tracking-tight">Cancel Property Booking</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Customer: <strong className="text-slate-800">{cancellingLead.bookingCustomerName || cancellingLead.name}</strong> ({cancellingLead.bookingProjectName || cancellingLead.projectInterested})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setCancellingLead(null)}
                className="p-1 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmCancellation} className="space-y-4 text-xs">
              
              {/* Select Reason */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  SELECT CANCELLATION REASON *
                </label>
                <select
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-rose-500 cursor-pointer"
                >
                  {CANCELLATION_REASONS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Custom Reason Input if Other */}
              {cancellationReason === 'Other Reason' && (
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                    SPECIFY CUSTOM CANCELLATION REASON *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Enter explicit cancellation reason..."
                    value={customCancellationReason}
                    onChange={(e) => setCustomCancellationReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              {/* Refund Status */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  REFUND POLICY / TOKEN SETTLEMENT *
                </label>
                <select
                  value={refundStatus}
                  onChange={(e) => setRefundStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-rose-500 cursor-pointer"
                >
                  <option value="Full Refund">Full Refund (100% Token Refunded)</option>
                  <option value="Partial Refund / Token Deducted">Partial Refund / Administrative Charges Deducted</option>
                  <option value="No Refund">No Refund (Token Forfeited as per policy)</option>
                  <option value="Pending">Refund Under Accounts Verification</option>
                </select>
              </div>

              {/* Cancellation Notes */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  ADDITIONAL COMMENTS / REMARKS (OPTIONAL)
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide additional details regarding why this booking is being cancelled..."
                  value={cancellationNotes}
                  onChange={(e) => setCancellationNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-800 focus:outline-none focus:border-rose-500"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCancellingLead(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-md shadow-rose-600/20 cursor-pointer"
                >
                  Confirm Booking Cancellation
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ── TOAST NOTIFICATION ── */}
      {confirmationToast && (
        <div className="fixed bottom-6 right-6 z-[10000] p-4 bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs font-bold">{confirmationToast}</div>
          <button
            onClick={() => setConfirmationToast(null)}
            className="ml-2 p-1 text-slate-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

export function getCombinedBookings(customLeads?: Lead[]): BookingItem[] {
  const list: BookingItem[] = [];
  const seenIds = new Set<string>();
  const seenActiveUnits = new Set<string>();

  const leadsArray = customLeads !== undefined ? customLeads : getCloudLeads();

  if (Array.isArray(leadsArray)) {
    leadsArray.forEach(l => {
      if (!l || isQaTestLead(l)) return;
      const rawStatus = typeof l.status === 'string' ? l.status : (typeof (l as any).stage === 'string' ? (l as any).stage : '');
      const st = rawStatus.toLowerCase().trim();
      const hasValidBookingName = typeof l.bookingCustomerName === 'string' && l.bookingCustomerName.trim().length > 0;
      const hasValidBookingValue = (typeof l.bookingValue === 'string' || typeof l.bookingValue === 'number') && String(l.bookingValue).trim().length > 0;
      const hasValidAgreementValue = (typeof l.bookingAgreementValue === 'string' || typeof l.bookingAgreementValue === 'number') && String(l.bookingAgreementValue).trim().length > 0;
      const isBooked = isBookedLead(l) || st === 'booked' || st === 'deal closed' || st === 'won' || hasValidBookingValue || hasValidAgreementValue || hasValidBookingName;
      const appStatus = typeof l.bookingApprovalStatus === 'string' ? l.bookingApprovalStatus.toLowerCase().trim() : '';

      if (isBooked && appStatus !== 'cancelled' && appStatus !== 'rejected' && st !== 'booking cancelled') {
        const realLeadId = String(l.id || '');
        const normLead = normalizeLeadId(realLeadId);
        const rawUnitNo = typeof l.bookingUnitNo === 'string' ? l.bookingUnitNo : (typeof l.unitNumber === 'string' ? l.unitNumber : '');
        const normU = normalizeUnit(rawUnitNo || '101');
        const unitKey = normU ? `${normLead}___${normU}` : `${normLead}___default`;

        if (seenActiveUnits.has(unitKey)) {
          return; // Prevent duplicate row on (lead_id, unit)
        }
        seenActiveUnits.add(unitKey);
        seenIds.add(realLeadId);
        seenIds.add(`BK-${realLeadId}`);
        seenIds.add(normLead);

        const applicantName = (typeof l.bookingCustomerName === 'string' && l.bookingCustomerName.trim())
          ? l.bookingCustomerName.trim()
          : ((typeof l.name === 'string' && l.name.trim()) ? l.name.trim() : 'Customer');
        const project = (typeof l.bookingProjectName === 'string' && l.bookingProjectName.trim())
          ? l.bookingProjectName.trim()
          : ((typeof l.projectInterested === 'string' && l.projectInterested.trim()) ? l.projectInterested.trim() : 'Project');
        const unit = rawUnitNo ? `Flat #${rawUnitNo}` : (typeof l.unitType === 'string' && l.unitType ? `${l.unitType}` : 'Unit');
        const valNum = safeGetAgreementValue(l);
        const valStr = valNum > 0 ? formatINR(valNum) : '—';
        const revNum = getBookingRevenue(l);
        const isCancelled = appStatus === 'cancelled' || appStatus === 'rejected' || st === 'booking cancelled';
        const isPending = !isCancelled && (appStatus === 'pending approval' || appStatus === 'pending' || String((l as any).bookingConfirmationStage || '').toLowerCase() === 'tentative');
        const resolvedOfferOrMilestone = resolveLeadBookingStage(l);
        const stage = isCancelled
          ? 'Cancelled'
          : isBookingOfferStage(resolvedOfferOrMilestone)
          ? resolvedOfferOrMilestone
          : (isPending ? 'Pending Admin Approval' : resolvedOfferOrMilestone || 'Confirmed');
        const bookingDisplayId = formatBookingId(l);

        const submittedAtRaw = resolveBookingSubmittedAt(l);
        const approvedAtRaw = resolveBookingApprovedAt(l);
        list.push({
          id: `BK-${realLeadId}`,
          displayId: bookingDisplayId,
          leadId: realLeadId ? (realLeadId.startsWith('#') ? realLeadId : `#${realLeadId}`) : formatLeadId(l),
          rawLead: l,
          unitNumber: rawUnitNo || '101',
          projectName: project,
          bookingName: `${project} ${unit}`,
          applicantName,
          projectUnit: `${project} - ${unit}`,
          stage,
          source: formatLeadSourceDisplay(typeof l.source === 'string' ? l.source : 'Facebook'),
          bookedBySales: (typeof l.bookingApprovalRequestedBy === 'string' && l.bookingApprovalRequestedBy.trim()) ||
                         (typeof l.siteVisitConductedByName === 'string' && l.siteVisitConductedByName.trim()) ||
                         (typeof l.assignedTo === 'string' && l.assignedTo.trim()) || 'Sandeep Sharma',
          bookedOn: submittedAtRaw ? formatDate(submittedAtRaw) : ((typeof l.createdDate === 'string' && l.createdDate) ? l.createdDate : 'Recent'),
          bookingSubmittedAt: submittedAtRaw,
          bookingApprovedAt: approvedAtRaw,
          agreementValue: valStr,
          amountNumber: valNum,
          bookingRevenue: revNum > 0 ? revNum : undefined,
          revenueNumber: revNum,
          bookingTokenAmount: formatBookingTokenDisplay(l) !== '—' ? formatBookingTokenDisplay(l) : undefined,
          tokenAmount: extractBookingTokenAmount(l) ? extractBookingTokenNumeric(l) : undefined,
          idempotencyKey: typeof l.bookingIdempotencyKey === 'string' ? l.bookingIdempotencyKey : undefined
        });
      }
    });
  }

  // Legacy browser-only booking copies remain stored for recovery; active
  // bookings are derived from their persisted lead records on every device.

  return list;
}

export function BookingsPage({ currentUser, leads = [], onUpdateLead }: { currentUser?: Staff; leads?: Lead[]; onUpdateLead?: (updatedLead: Lead) => void }) {
  const liveStaff = useLiveStaff();
  const hasAllBranchBookingAccess = canUserViewAllBranchBookings(currentUser);
  const userAssignedBranch = useMemo(() => getUserBookingBranch(currentUser, liveStaff), [currentUser, liveStaff]);

  const [filter, setFilter] = useState('All Bookings');
  const [branchFilter, setBranchFilter] = useState(hasAllBranchBookingAccess ? 'All' : userAssignedBranch);

  React.useEffect(() => {
    if (!hasAllBranchBookingAccess && branchFilter !== userAssignedBranch) {
      setBranchFilter(userAssignedBranch);
    }
  }, [hasAllBranchBookingAccess, userAssignedBranch, branchFilter]);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [employeeFilter, setEmployeeFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [campaignFilter, setCampaignFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [savedBookings, setSavedBookings] = useState<BookingItem[]>([]);
  const [configuredSources, setConfiguredSources] = useState<string[]>(() => getStoredLeadSources());
  useEffect(() => subscribeToLeadSources(setConfiguredSources), []);
  const [isSavingAddBooking, setIsSavingAddBooking] = useState(false);
  const [cleanupToast, setCleanupToast] = useState<string | null>(null);
  const [selectedBookingForView, setSelectedBookingForView] = useState<{ booking: BookingItem; lead?: Lead } | null>(null);

  // Automatically clean duplicate or orphan bookings on mount
  React.useEffect(() => {
    runLocalStorageBookingCleanup();
  }, []);

  // Strictly scope bookings & selectable leads by current user's branch and role
  const scopedBookingLeads = useMemo(
    () => scopeBookingRecordsForUser(leads, currentUser, liveStaff),
    [leads, currentUser, liveStaff]
  );

  const scopedAssignableLeads = useMemo(
    () => (hasAllBranchBookingAccess ? leads : getUserScopedLeads(leads, currentUser, false)),
    [leads, currentUser, hasAllBranchBookingAccess]
  );

  const bookings = useMemo(() => {
    const fromLeads = getCombinedBookings(scopedBookingLeads);
    const combined = [...fromLeads];
    savedBookings.forEach(sb => {
      if (!sb || !canUserAccessBookingRecord(currentUser, sb, liveStaff)) return;
      const sbNormLead = normalizeLeadId(sb.leadId || sb.id);
      const sbNormUnit = normalizeUnit(sb.unitNumber || extractUnitFromText(sb.projectUnit || sb.bookingName) || '101');
      const sbActiveKey = `${sbNormLead}___${sbNormUnit}`;
      const isActive = !String(sb.stage || '').toLowerCase().includes('cancel');

      if (!combined.some(c => c && (c.id === sb.id || (isActive && `${normalizeLeadId(c.leadId)}___${normalizeUnit(c.unitNumber)}` === sbActiveKey)))) {
        combined.unshift(sb);
      }
    });
    return combined;
  }, [scopedBookingLeads, savedBookings, currentUser, liveStaff]);

  // Add Property Details Booking Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [applicantName, setApplicantName] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [projectName, setProjectName] = useState('Fia Aangan');
  const [unitNumber, setUnitNumber] = useState('');
  const [configuration, setConfiguration] = useState('');
  const [carpetAreaInput, setCarpetAreaInput] = useState('');
  const [otherChargesInput, setOtherChargesInput] = useState('');
  const [addBookingErrors, setAddBookingErrors] = useState<{ carpetArea?: string; otherCharges?: string; tokenAmount?: string }>({});
  const [dealValue, setDealValue] = useState('3500000');
  const [allInclusiveInput, setAllInclusiveInput] = useState('');
  const [bookingRevenueInput, setBookingRevenueInput] = useState('');
  const [tokenPaid, setTokenPaid] = useState('100000');
  const [bookedBySales, setBookedBySales] = useState(currentUser?.name || 'Sandeep Sharma');
  const [bookingStage, setBookingStage] = useState('Confirmed');
  const [inlineRevenueEdit, setInlineRevenueEdit] = useState('');
  const [isEditingPopupRevenue, setIsEditingPopupRevenue] = useState(false);

  const isSandeepSharmaAdmin = !currentUser || currentUser.id === 'emp_1' || currentUser.role === 'Super Admin' || String(currentUser.name || '').toLowerCase().includes('sandeep sharma');
  const isAccountant = isAccountantUser(currentUser);

  const handleAddPropertyBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUserEditBookingForm(currentUser, undefined, liveStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can create or edit booking forms.');
      return;
    }
    if (isSavingAddBooking) return;

    // Check / link to real CRM lead so booking is NEVER an orphan and NEVER creates an extra lead
    const cleanPhone = applicantPhone.replace(/[^0-9]/g, '');
    let targetLead = leads.find(l => l.id === selectedLeadId) ||
      leads.find(l => 
        (l.name && l.name.toLowerCase().trim() === applicantName.toLowerCase().trim()) ||
        (cleanPhone && l.phone && l.phone.replace(/[^0-9]/g, '') === cleanPhone)
      );

    if (!targetLead) {
      alert('Notice: The booking form must link to an existing lead_id and never create a new lead. Please select an existing CRM lead.');
      return;
    }

    const mandatoryCheck = validateBookingMandatoryFields({
      carpetArea: carpetAreaInput,
      otherCharges: otherChargesInput,
    });
    const tokenCheck = parseTokenAmountValue(tokenPaid, { required: true });
    if (!mandatoryCheck.valid || !tokenCheck.valid) {
      setAddBookingErrors({
        ...mandatoryCheck.errors,
        ...(tokenCheck.error ? { tokenAmount: tokenCheck.error } : {}),
      });
      alert([mandatoryCheck.message, tokenCheck.error].filter(Boolean).join(' '));
      return;
    }
    setAddBookingErrors({});

    if (
      !selectedLeadId ||
      !applicantName.trim() ||
      applicantPhone.replace(/\D/g, '').length < 7 ||
      !projectName.trim() ||
      !unitNumber.trim() ||
      !configuration.trim() ||
      parseAgreementValue(dealValue) <= 0
    ) {
      alert('Please fill in all required booking fields (Linked Lead, Applicant Name, Contact Phone, Project, Unit/Flat No, Config, Carpet Area, Other Charges, Total Deal Value, and Token Paid) before submitting.');
      return;
    }

    setIsSavingAddBooking(true);
    try {
      const idemKey = generateBookingIdempotencyKey();
      if (checkAndStoreIdempotencyKey(idemKey)) {
        setIsAddModalOpen(false);
        return;
      }

      const normUnit = normalizeUnit(unitNumber || '101');
      const duplicateActive = leads.some(l => {
        const isAct = l.bookingApprovalStatus !== 'Cancelled' && (l.status as string) !== 'Booking Cancelled';
        return isAct && l.id === targetLead!.id && normalizeUnit(l.bookingUnitNo || l.unitNumber) === normUnit;
      });
      if (duplicateActive) {
        alert(`Notice: Lead "${targetLead.name}" already has an active booking on Unit "${unitNumber || '101'}".`);
        return;
      }

      const rawDeal = dealValue.trim();
      const valNum = parseAgreementValue(rawDeal);
      const valStr = rawDeal 
        ? formatINR(rawDeal) 
        : (valNum > 0 ? formatINRCompact(valNum) : '—');
      const parsedAddRev = parseRupees(bookingRevenueInput);
      const revValue = parsedAddRev > 0 ? parsedAddRev : undefined;
      const nowStr = formatDate(new Date());

      const nowIso = new Date().toISOString();
      const submissionPatch = buildBookingSubmissionMetadata({
        existingLead: targetLead,
        submittedBy: bookedBySales || targetLead.assignedTo || currentUser?.name || 'Sandeep Sharma',
        nowIso,
      });
      const isDirectApproved = bookingStage !== 'Tentative Confirm';
      const approvalPatch = isDirectApproved
        ? buildBookingApprovalMetadata({
            existingLead: { ...targetLead, ...submissionPatch },
            approvedBy: currentUser?.name || 'Sandeep Sharma',
            nowIso,
          })
        : {};
      const stageFields = buildBookingStageFields(bookingStage);
      // Update existing lead with booking info and persist in-place (never creating an extra lead)
      const baseTargetLead: Lead = {
        ...targetLead,
        bookingCustomerName: applicantName.trim() || targetLead.bookingCustomerName || targetLead.name,
        bookingCustomerPhone: applicantPhone.trim() || targetLead.bookingCustomerPhone || targetLead.phone,
        projectInterested: projectName || targetLead.projectInterested,
        bookingProjectName: projectName || targetLead.bookingProjectName,
        bookingUnitNo: unitNumber.trim() || targetLead.bookingUnitNo || '101',
        unitNumber: unitNumber.trim() || targetLead.unitNumber || '101',
        bookingAgreementValue: valStr,
        agreementValue: valStr,
        agreementValueSource: 'explicit_agreement_value',
        bookingValue: valStr,
        allInclusivePackage: allInclusiveInput.trim(),
        allInclusiveValue: allInclusiveInput.trim() || undefined,
        bookingRevenue: revValue ?? getBookingRevenue(targetLead) ?? undefined,
        revenue: revValue ?? (targetLead as any).revenue,
        revenueAmount: revValue ?? (targetLead as any).revenueAmount,
        bookingBrokerageEarned: revValue ?? (targetLead as any).bookingBrokerageEarned,
        brokerageAmount: revValue !== undefined ? String(revValue) : targetLead.brokerageAmount,
        ...applyCanonicalTokenAmountFields({}, tokenCheck.numericValue),
        bookingIdempotencyKey: idemKey,
        status: 'Booked',
        ...submissionPatch,
        ...approvalPatch,
        bookingStage: stageFields.bookingStage,
        bookingStatus: stageFields.bookingStatus,
        bookingConfirmationStage: stageFields.bookingConfirmationStage,
        ...(stageFields.bookingOfferCategory ? { bookingOfferCategory: stageFields.bookingOfferCategory } : {}),
        cancellationReason: undefined,
        cancelledAt: undefined,
        cancellationNotes: undefined,
        bookedBySales: bookedBySales || targetLead.assignedTo || currentUser?.name || 'Sandeep Sharma'
      } as Lead;
      const updatedTargetLead = {
        ...applyCanonicalBookingDetailAliases(
          baseTargetLead,
          mandatoryCheck.carpetArea,
          mandatoryCheck.otherCharges
        ),
        _cleanSlateVersion: '20261127_v8',
      } as Lead;

      syncLeadToAcceptedBookingsLedger(updatedTargetLead);
      if (onUpdateLead) {
        onUpdateLead(updatedTargetLead);
      } else {
        await syncLeadToFirebase(updatedTargetLead);
      }

      const finalRev = getBookingRevenue(updatedTargetLead);
      const newBk: BookingItem = {
        id: formatBookingId(targetLead),
        leadId: formatLeadId(targetLead),
        rawLead: updatedTargetLead,
        unitNumber: unitNumber.trim() || '101',
        projectName,
        bookingName: `${projectName} Unit ${unitNumber || '101'}`.trim(),
        applicantName: applicantName.trim() || targetLead.name,
        projectUnit: `${projectName} - ${unitNumber || 'Unit 101'} (${configuration})`,
        stage: bookingStage,
        source: targetLead.source || 'Direct Walk-in',
        bookedBySales: bookedBySales || targetLead.assignedTo || currentUser?.name || 'Sandeep Sharma',
        bookedOn: nowStr,
        agreementValue: valStr,
        amountNumber: valNum,
        bookingRevenue: finalRev > 0 ? finalRev : undefined,
        revenueNumber: finalRev,
        bookingTokenAmount: tokenCheck.formatted,
        tokenAmount: tokenCheck.numericValue ?? undefined,
        idempotencyKey: idemKey
      };

      setSavedBookings(prev => [newBk, ...prev.filter(b => b.id !== newBk.id)]);
      try {
        const saved = localStorage.getItem('boss_crm_bookings_v2');
        const existingList: BookingItem[] = saved ? JSON.parse(saved) : [];
        const filtered = existingList.filter(b => b.id !== newBk.id && !(normalizeLeadId(b.leadId) === normalizeLeadId(targetLead!.id) && normalizeUnit(b.unitNumber) === normUnit));
        localStorage.setItem('boss_crm_bookings_v2', JSON.stringify([newBk, ...filtered]));
      } catch (err) {}

      setIsAddModalOpen(false);
      setSelectedLeadId('');
      setApplicantName('');
      setApplicantPhone('');
      setUnitNumber('');
      setCarpetAreaInput('');
      setOtherChargesInput('');
      setAllInclusiveInput('');
      setTokenPaid('100000');
      setAddBookingErrors({});
      setBookingRevenueInput('');
    } finally {
      setIsSavingAddBooking(false);
    }
  };

  const bookingFilterOptions = useMemo(() => {
    const projectsSet = new Set<string>(getStoredMasterProjects());
    const isBranchHead = isBookingBranchHeadUser(currentUser);
    const scopedStaffList = hasAllBranchBookingAccess
      ? liveStaff.filter(s => s.status !== 'Inactive')
      : isBranchHead
      ? liveStaff.filter(s => s.status !== 'Inactive' && getUserBookingBranch(s, liveStaff).toLowerCase() === userAssignedBranch.toLowerCase())
      : (currentUser ? [currentUser] : []);
    const employeesSet = new Set<string>(scopedStaffList.map(s => s.name).filter(Boolean));
    const sourcesSet = new Set<string>(getAllLeadSourceOptions(scopedBookingLeads, configuredSources));
    const campaignsSet = new Set<string>(getStoredActiveCampaigns().map(c => c.name).filter(Boolean));
    const typesSet = new Set<string>(['1 RK', '1 BHK', '2 BHK', '3 BHK', 'Bungalow', 'Row House', 'Commercial']);

    bookings.forEach(b => {
      if (!b) return;
      const ld: any = (b as any).rawLead || leads.find(l => l.id === b.leadId || formatLeadId(l) === b.leadId || formatBookingId(l) === b.id);
      const proj = (b.projectName || ld?.bookingProjectName || ld?.projectInterested || '').trim();
      if (proj) projectsSet.add(proj);
      const emp = (b.bookedBySales || ld?.bookedBySales || ld?.assignedTo || '').trim();
      if (emp && (hasAllBranchBookingAccess || isBranchHead)) employeesSet.add(emp);
      const src = (b.source || ld?.source || '').trim();
      if (src) sourcesSet.add(src);
      const camp = (ld?.campaign || '').trim();
      if (camp) campaignsSet.add(camp);
      const typ = (ld?.unitType || ld?.propertyType || '').trim();
      if (typ) typesSet.add(typ);
    });

    scopedBookingLeads.forEach(l => {
      if (l?.source) sourcesSet.add(l.source.trim());
      if (l?.campaign) campaignsSet.add(l.campaign.trim());
    });

    return {
      projects: Array.from(projectsSet).sort((a, b) => a.localeCompare(b)),
      employees: Array.from(employeesSet).sort((a, b) => a.localeCompare(b)),
      sources: Array.from(sourcesSet).sort((a, b) => a.localeCompare(b)),
      campaigns: Array.from(campaignsSet).sort((a, b) => a.localeCompare(b)),
      types: Array.from(typesSet)
    };
  }, [bookings, scopedBookingLeads, configuredSources]);

  const hasActiveExtraFilters =
    filter !== 'All Bookings' ||
    (hasAllBranchBookingAccess && branchFilter !== 'All') ||
    Boolean(search.trim()) ||
    projectFilter !== 'All' ||
    employeeFilter !== 'All' ||
    sourceFilter !== 'All' ||
    campaignFilter !== 'All' ||
    dateFilter !== 'All' ||
    typeFilter !== 'All';

  const handleClearBookingFilters = () => {
    setFilter('All Bookings');
    setBranchFilter(hasAllBranchBookingAccess ? 'All' : userAssignedBranch);
    setSearch('');
    setProjectFilter('All');
    setEmployeeFilter('All');
    setSourceFilter('All');
    setCampaignFilter('All');
    setDateFilter('All');
    setCustomStartDate('');
    setCustomEndDate('');
    setTypeFilter('All');
  };

  const bookingBranchOptions = useMemo(() => {
    const rawLeadsForBranches = bookings.map(b => (b as any).rawLead || ({ assignedTo: b.bookedBySales, projectInterested: b.projectName } as Lead));
    return buildAccountantBranchOptions(rawLeadsForBranches, liveStaff);
  }, [bookings, liveStaff]);

  const filteredBookings = useMemo(() => {
    return bookings.filter(b => {
      if (!b) return false;
      const ld: any = (b as any).rawLead || leads.find(l => l.id === b.leadId || formatLeadId(l) === b.leadId || formatBookingId(l) === b.id);

      if (hasAllBranchBookingAccess && branchFilter !== 'All') {
        const branchTargetLead: Partial<Lead> = ld || {
          assignedTo: b.bookedBySales,
          projectInterested: b.projectName,
        };
        if (!matchesAccountantBranchFilter(branchTargetLead, branchFilter, liveStaff)) return false;
      }

      const matchesFilter = matchesBookingStageFilter({ ...b, rawLead: ld }, filter);
      if (!matchesFilter) return false;

      if (projectFilter !== 'All') {
        const bProj = String(b.projectName || ld?.bookingProjectName || ld?.projectInterested || b.projectUnit || '').toLowerCase();
        if (!bProj.includes(projectFilter.toLowerCase())) return false;
      }

      if (employeeFilter !== 'All') {
        const bEmp = String(b.bookedBySales || ld?.bookedBySales || ld?.assignedTo || '').toLowerCase();
        if (bEmp !== employeeFilter.toLowerCase() && !bEmp.includes(employeeFilter.toLowerCase())) return false;
      }

      if (sourceFilter !== 'All') {
        const bSrc = String(b.source || ld?.source || '').toLowerCase();
        if (bSrc !== sourceFilter.toLowerCase() && !bSrc.includes(sourceFilter.toLowerCase())) return false;
      }

      if (campaignFilter !== 'All') {
        const bCamp = String(ld?.campaign || '').toLowerCase();
        if (bCamp !== campaignFilter.toLowerCase() && !bCamp.includes(campaignFilter.toLowerCase())) return false;
      }

      if (typeFilter !== 'All') {
        const bType = `${ld?.unitType || ''} ${ld?.propertyType || ''} ${b.projectUnit || ''}`.toLowerCase().replace(/\s+/g, '');
        const normFilter = typeFilter.toLowerCase().replace(/\s+/g, '');
        if (!bType.includes(normFilter)) return false;
      }

      if (dateFilter !== 'All') {
        const rawDate = ld?.bookedAt || ld?.createdAt || b.bookedOn;
        const parsedMs = rawDate ? Date.parse(String(rawDate)) : NaN;
        if (isNaN(parsedMs)) return false;
        const d = new Date(parsedMs);
        const now = new Date();
        const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const endToday = startToday + 86400000 - 1;
        if (dateFilter === 'Today' && (parsedMs < startToday || parsedMs > endToday)) return false;
        if (dateFilter === 'Yesterday' && (parsedMs < startToday - 86400000 || parsedMs >= startToday)) return false;
        if (dateFilter === 'ThisWeek' && parsedMs < startToday - 6 * 86400000) return false;
        if (dateFilter === 'ThisMonth' && (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (dateFilter === 'Custom') {
          if (customStartDate) {
            const sMs = new Date(`${customStartDate}T00:00:00`).getTime();
            if (parsedMs < sMs) return false;
          }
          if (customEndDate) {
            const eMs = new Date(`${customEndDate}T23:59:59`).getTime();
            if (parsedMs > eMs) return false;
          }
        }
      }

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(b.id || '').toLowerCase().includes(q) ||
        String(b.leadId || '').toLowerCase().includes(q) ||
        String(b.bookingName || '').toLowerCase().includes(q) ||
        String(b.applicantName || '').toLowerCase().includes(q) ||
        String(b.projectUnit || '').toLowerCase().includes(q) ||
        String(b.bookedBySales || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, leads, branchFilter, filter, search, projectFilter, employeeFilter, sourceFilter, campaignFilter, dateFilter, customStartDate, customEndDate, typeFilter, liveStaff]);

  const totalAgreementSum = useMemo(() => {
    return filteredBookings.reduce((acc, b) => acc + (b.amountNumber || parseAgreementValue(b.agreementValue)), 0);
  }, [filteredBookings]);

  const totalAgreementSumStr = useMemo(() => {
    return formatINRCompact(totalAgreementSum);
  }, [totalAgreementSum]);

  const totalRevenueSum = useMemo(() => {
    return computeBookingsTotalRevenue(filteredBookings, leads);
  }, [filteredBookings, leads]);

  const totalRevenueSumStr = useMemo(() => {
    return formatINRCompact(totalRevenueSum);
  }, [totalRevenueSum]);

  return (
    <div className="space-y-4 animate-in fade-in duration-200 font-sans">
      {/* 4-Step Tracker Navigation Banner */}
      <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-indigo-800 text-white p-4 rounded-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between shadow-md gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-black flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-300 shrink-0" /> All Unit Bookings & Financial Value Tracker
          </h3>
          <p className="text-xs text-emerald-100 mt-0.5 font-medium">
            Live overview of all property bookings with exact agreement amounts, sales representatives, and status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              goBackInCRM();
            }}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5 active:scale-95 group"
            title="Go back to last page"
          >
            <ArrowLeft className="w-4 h-4 text-white transition-transform group-hover:-translate-x-0.5" />
            <span>Back</span>
          </button>
          {isSandeepSharmaAdmin && (
            <button
              onClick={() => {
                window.history.pushState({}, '', '?view=bookings/admin-approvals');
                window.dispatchEvent(new Event('popstate'));
              }}
              className="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5"
            >
              👑 Admin Approvals
            </button>
          )}
          <button
            onClick={() => {
              window.history.pushState({}, '', '?view=bookings/details');
              window.dispatchEvent(new Event('popstate'));
            }}
            className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-800 font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5"
          >
            📋 Open 4-Step Tracker
          </button>
          {!isAccountant && (
            <button
              type="button"
              onClick={() => {
                const res = runLocalStorageBookingCleanup();
                setCleanupToast(`🧹 Cleanup complete: ${res.duplicatesRemoved} duplicates removed, ${res.orphansRemoved} orphans removed, ${res.fixedAmounts} amounts corrected.`);
                setTimeout(() => setCleanupToast(null), 5000);
                setSavedBookings([]);
              }}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all flex items-center gap-1.5"
              title="Deduplicate bookings, remove orphans, and fix amounts"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Clean Duplicates
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="glass-card p-4 rounded-2xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider">Total Bookings</span>
            <p className="text-2xl font-black text-slate-900 dark:text-white font-mono mt-0.5">{filteredBookings.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl border-emerald-400/30 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-emerald-800 dark:text-emerald-300 tracking-wider">Total Agreement Value</span>
            <p className="text-2xl font-black text-emerald-900 dark:text-emerald-200 font-mono mt-0.5">{totalAgreementSumStr}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 flex items-center justify-center font-bold">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card p-4 rounded-2xl border-teal-400/30 bg-teal-50/50 dark:bg-teal-950/20 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-extrabold uppercase text-teal-800 dark:text-teal-300 tracking-wider">Total Revenue</span>
            <p className="text-2xl font-black text-teal-900 dark:text-teal-200 font-mono mt-0.5">{totalRevenueSumStr}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Top Filter Bar */}
      <div className="glass-panel p-4 rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-slate-800/60 focus:outline-none focus:border-[#6b52d1] cursor-pointer min-w-[140px]"
            >
              <option value="All Bookings">All Bookings</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Tentative">Tentative</option>
              <option value="Growmore Offer">✨ Growmore Offer</option>
              <option value="Developer Offer">🏢 Developer Offer</option>
              <option value="Cancel">Cancel</option>
            </select>

            {hasActiveExtraFilters && (
              <button
                type="button"
                onClick={handleClearBookingFilters}
                className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs cursor-pointer transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 min-w-[200px] sm:w-64">
              <input
                type="text"
                placeholder="Search buyer, project, unit, sales..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-3.5 pr-8 py-2 border border-slate-200/80 dark:border-white/10 rounded-xl text-xs bg-white/70 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#6b52d1]"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            {canUserEditBookingForm(currentUser, undefined, liveStaff) && (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="px-4 py-2 bg-gradient-to-r from-[#6b52d1] to-[#8b5cf6] hover:from-[#5b42c1] hover:to-[#7c3aed] text-white font-extrabold text-xs rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> + Add Property Booking
              </button>
            )}
          </div>
        </div>

        {/* Multi-Faceted Filters: Branch, Project, Employee, Lead Source, Campaign, Date, Type */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60 dark:border-white/10">
          <select
            aria-label="Filter Bookings by Branch"
            value={hasAllBranchBookingAccess ? branchFilter : userAssignedBranch}
            disabled={!hasAllBranchBookingAccess}
            onChange={(e) => {
              if (!hasAllBranchBookingAccess) return;
              setBranchFilter(e.target.value);
              setEmployeeFilter('All');
            }}
            className={`px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-slate-800/60 focus:outline-none focus:border-[#6b52d1] ${!hasAllBranchBookingAccess ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'}`}
          >
            {hasAllBranchBookingAccess ? (
              <>
                <option value="All">🏢 All Branches ({bookings.length})</option>
                {bookingBranchOptions.map(br => (
                  <option key={br.name} value={br.name}>
                    📍 {br.name} Branch ({br.count})
                  </option>
                ))}
              </>
            ) : (
              <option value={userAssignedBranch}>📍 {userAssignedBranch} Branch ({bookings.length})</option>
            )}
          </select>
          <SearchableSelect
            label="Project"
            icon={Building2}
            value={projectFilter}
            onChange={(v) => setProjectFilter(v || 'All')}
            options={bookingFilterOptions.projects}
            allOptionLabel="All Projects"
            placeholder="All Projects"
          />
          <SearchableSelect
            label="Employee"
            icon={Users}
            value={employeeFilter}
            onChange={(v) => setEmployeeFilter(v || 'All')}
            options={bookingFilterOptions.employees}
            allOptionLabel="All Employees"
            placeholder="All Employees"
          />
          <SearchableSelect
            label="Source"
            icon={Tag}
            value={sourceFilter}
            onChange={(v) => setSourceFilter(v || 'All')}
            options={bookingFilterOptions.sources}
            allOptionLabel="All Lead Sources"
            placeholder="All Lead Sources"
          />
          <SearchableSelect
            label="Campaign"
            icon={Sparkles}
            value={campaignFilter}
            onChange={(v) => setCampaignFilter(v || 'All')}
            options={bookingFilterOptions.campaigns}
            allOptionLabel="All Campaigns"
            placeholder="All Campaigns"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-slate-800/60 focus:outline-none focus:border-[#6b52d1] cursor-pointer"
          >
            <option value="All">All Types</option>
            {bookingFilterOptions.types.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-100 bg-white/70 dark:bg-slate-800/60 focus:outline-none focus:border-[#6b52d1] cursor-pointer"
          >
            <option value="All">All Dates</option>
            <option value="Today">Today</option>
            <option value="Yesterday">Yesterday</option>
            <option value="ThisWeek">Last 7 Days</option>
            <option value="ThisMonth">This Month</option>
            <option value="Custom">Custom Range</option>
          </select>
          {dateFilter === 'Custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-800"
              />
            </div>
          )}
        </div>

        <p className="text-[11px] text-slate-400 font-medium">{filteredBookings.length} bookings displayed.</p>
      </div>

      {/* Master Bookings Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                <th className="p-3 w-8 text-center">
                  <input type="checkbox" className="rounded border-slate-300 text-[#6b52d1] focus:ring-[#6b52d1]" />
                </th>
                <th className="p-3">ID</th>
                <th className="p-3">LEAD ID</th>
                <th className="p-3">APPLICANT NAME</th>
                <th className="p-3">PROJECT & UNIT</th>
                <th className="p-3">AGREEMENT VALUE</th>
                <th className="p-3">REVENUE</th>
                <th className="p-3">STAGE</th>
                <th className="p-3">SOURCE</th>
                <th className="p-3">BOOKED BY SALES</th>
                <th className="p-3">SUBMITTED / APPROVED DATES</th>
                <th className="p-3 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {filteredBookings.length > 0 ? (
                filteredBookings.map((row, idx) => {
                  if (!row) return null;
                  try {
                    const rowStage = String(row.stage || '');
                    const isPending = rowStage.includes('Pending');
                    const applicantStr = typeof row.applicantName === 'string' ? row.applicantName : (row.applicantName && typeof row.applicantName === 'object' ? String((row.applicantName as any).name || 'Customer') : 'Customer');
                    const projectUnitStr = typeof row.projectUnit === 'string' ? row.projectUnit : '—';
                    const agreementValueStr = typeof row.agreementValue === 'string' ? row.agreementValue : (typeof row.agreementValue === 'number' ? formatINR(row.agreementValue) : '—');
                    const sourceStr = typeof row.source === 'string' ? row.source : 'Direct Walk-in';
                    const bookedBySalesStr = typeof row.bookedBySales === 'string' ? row.bookedBySales : 'Sandeep Sharma';
                    const bookedOnStr = typeof row.bookedOn === 'string' ? row.bookedOn : 'Recent';
                    const matchedLead = resolveBookingLead(row, leads);
                    const rowRevenue = Math.max(getBookingRevenue(matchedLead), getBookingRevenue(row), Number(row.revenueNumber) || 0);

                    return (
                      <tr
                        key={row.id || `bk-row-${idx}`}
                        onClick={() => {
                          setSelectedBookingForView({ booking: row, lead: matchedLead });
                          setInlineRevenueEdit(rowRevenue > 0 ? String(rowRevenue) : '');
                          setIsEditingPopupRevenue(false);
                        }}
                        className="hover:bg-indigo-50/50 transition-colors cursor-pointer"
                        title="Click to view booking details"
                      >
                        <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" className="rounded border-slate-300 text-[#6b52d1] focus:ring-[#6b52d1]" />
                        </td>
                        <td className="p-3 font-semibold text-slate-600 font-mono" title={getBookingAdminTooltip(row)}>{formatBookingId(row)}</td>
                        <td className="p-3 font-mono font-semibold text-[#6b52d1]" title={getLeadAdminTooltip((row as any).rawLead || row.leadId)}>{formatLeadId(row.leadId || row)}</td>
                        <td className="p-3 font-bold text-slate-900">{applicantStr}</td>
                        <td className="p-3 text-slate-700 font-medium">
                          <span>{projectUnitStr}</span>
                          {(extractBookingCarpetArea(matchedLead || row) || extractBookingOtherCharges(matchedLead || row)) && (
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              Carpet: <strong className="font-mono">{extractBookingCarpetArea(matchedLead || row) || '—'}</strong>
                              {' · '}Other: <strong>{extractBookingOtherCharges(matchedLead || row) || '—'}</strong>
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-extrabold text-emerald-700 font-mono">
                          <span>{agreementValueStr}</span>
                          {extractBookingTokenAmount(matchedLead || row) && (
                            <span className="block text-[10px] font-bold text-slate-500 mt-0.5">
                              Token: {formatBookingTokenDisplay(matchedLead || row)}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-extrabold text-purple-700 font-mono">
                          {rowRevenue > 0 ? formatINR(rowRevenue) : '—'}
                        </td>
                        <td className="p-3">
                          <span className={`inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                            rowStage === 'Confirmed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                            rowStage === 'Growmore Offer' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                            rowStage === 'Developer Offer' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                            rowStage === 'Agreement Executed' ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                            isPending ? 'bg-amber-100 text-amber-900 border border-amber-300 font-extrabold' :
                            'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {isPending && !isBookingOfferStage(rowStage) ? '⏳ PENDING APPROVAL' : (
                              isBookingOfferStage(rowStage) ? `🎯 ${rowStage}` : `✅ ${rowStage || 'Active'}`
                            )}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500 font-semibold">{sourceStr}</td>
                        <td className="p-3 font-medium text-slate-700">{bookedBySalesStr}</td>
                        <td className="p-3 text-slate-500 font-mono text-[10.5px] whitespace-nowrap">
                          {(() => {
                            const subAt = row.bookingSubmittedAt || resolveBookingSubmittedAt(matchedLead);
                            const appAt = row.bookingApprovedAt || resolveBookingApprovedAt(matchedLead);
                            return (
                              <div className="space-y-0.5">
                                <div>
                                  <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Sub:</span>
                                  <span>{subAt ? formatDate(subAt) : bookedOnStr}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Appr:</span>
                                  {appAt ? (
                                    <span className="text-emerald-700 font-bold">{formatDate(appAt)}</span>
                                  ) : (
                                    <span className="text-amber-700 font-semibold">{isPending ? 'Pending' : '—'}</span>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBookingForView({ booking: row, lead: matchedLead });
                              setInlineRevenueEdit(rowRevenue > 0 ? String(rowRevenue) : '');
                              setIsEditingPopupRevenue(false);
                            }}
                            title="View Booking Details"
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <span className="text-base font-bold leading-none">⋮</span>
                          </button>
                        </td>
                      </tr>
                    );
                  } catch (rowErr) {
                    console.error('[BookingsPage] Error rendering row:', rowErr, row);
                    return null;
                  }
                })
              ) : (
                <tr>
                  <td colSpan={12} className="p-12 text-center text-slate-400 text-xs font-semibold">
                    No property bookings found matching current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Add New Property Booking Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-md animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden font-sans">
            <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 p-4 sm:p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  Property Booking Registration
                </span>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5" /> Add Property Booking Details
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddPropertyBookingSubmit} noValidate className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto">
              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  Link to Existing CRM Lead <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  label="Lead"
                  showAllOption={false}
                  placeholder="-- Search & Choose Existing Lead to Link Booking (Required) --"
                  value={selectedLeadId}
                  onChange={(lid) => {
                    setSelectedLeadId(lid);
                    const found = leads.find(l => l.id === lid);
                    if (found) {
                      setApplicantName(found.bookingCustomerName || found.name || '');
                      setApplicantPhone(found.bookingCustomerPhone || found.phone || '');
                      if (found.projectInterested) setProjectName(found.projectInterested);
                      if (found.unitNumber || found.bookingUnitNo) setUnitNumber(found.unitNumber || found.bookingUnitNo || '');
                      if (found.propertyType) setConfiguration(found.propertyType as string);
                      const preCarpet = extractBookingCarpetArea(found);
                      const preOther = extractBookingOtherCharges(found);
                      const preToken = extractBookingTokenAmount(found);
                      if (preCarpet) setCarpetAreaInput(preCarpet);
                      if (preOther) setOtherChargesInput(preOther);
                      if (preToken) setTokenPaid(preToken);
                    }
                  }}
                  options={scopedAssignableLeads.map(l => ({
                    id: l.id,
                    label: `${formatLeadId(l)} - ${l.name} (${l.phone || 'No phone'})`,
                    sub: l.projectInterested || 'No project'
                  }))}
                  className="w-full"
                  buttonClassName="w-full justify-between bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold text-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Applicant / Customer Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Deshmukh"
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Contact Phone <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. +91 98200 12345"
                    value={applicantPhone}
                    onChange={(e) => setApplicantPhone(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Project Interested / Booked <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold text-slate-800 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="Decent Skyrise">Decent Skyrise</option>
                    <option value="Fair Township">Fair Township</option>
                    <option value="Joyville virar">Joyville virar</option>
                    <option value="Agami Sapphire">Agami Sapphire</option>
                    <option value="Shripal Shanti">Shripal Shanti</option>
                    <option value="Sky Vinay Unique">Sky Vinay Unique</option>
                    <option value="AV Smart City">AV Smart City</option>
                    <option value="Thakur Galaxy">Thakur Galaxy</option>
                    <option value="Rajlaxmi Park">Rajlaxmi Park</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Unit / Flat No & Tower <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tower B - Flat 402"
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-semibold text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Config <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 1 BHK, 2 BHK, Bungalow..."
                    value={configuration}
                    onChange={(e) => setConfiguration(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Agreement Value (Property Cost) (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="4500000"
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Token Paid (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="e.g. 100000 or 50000.50"
                    value={tokenPaid}
                    onChange={(e) => {
                      setTokenPaid(e.target.value);
                      if (addBookingErrors.tokenAmount) {
                        setAddBookingErrors(prev => ({ ...prev, tokenAmount: undefined }));
                      }
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-mono text-slate-900 focus:outline-none ${
                      addBookingErrors.tokenAmount ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {addBookingErrors.tokenAmount && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{addBookingErrors.tokenAmount}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Carpet Area (sq.ft.) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 650 sq.ft."
                    value={carpetAreaInput}
                    onChange={(e) => {
                      setCarpetAreaInput(e.target.value);
                      if (addBookingErrors.carpetArea) setAddBookingErrors(prev => ({ ...prev, carpetArea: undefined }));
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none ${
                      addBookingErrors.carpetArea ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {addBookingErrors.carpetArea && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{addBookingErrors.carpetArea}</p>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Other Things / Other Charges <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Parking ₹1,50,000, Floor Rise, Society Charges (or ₹ 0 / Nil)"
                    value={otherChargesInput}
                    onChange={(e) => {
                      setOtherChargesInput(e.target.value);
                      if (addBookingErrors.otherCharges) setAddBookingErrors(prev => ({ ...prev, otherCharges: undefined }));
                    }}
                    className={`w-full bg-slate-50 border rounded-xl p-2.5 font-bold text-slate-900 focus:outline-none ${
                      addBookingErrors.otherCharges ? 'border-rose-500 ring-1 ring-rose-500/40' : 'border-slate-200 focus:border-emerald-500'
                    }`}
                  />
                  {addBookingErrors.otherCharges && (
                    <p className="text-[10px] font-bold text-rose-600 mt-1">{addBookingErrors.otherCharges}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-bold mb-1">
                  All-Inclusive Value <span className="text-slate-400 text-[10px] font-normal lowercase">(reference only — not used for revenue)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. ₹ 40,00,000 (incl. Stamp Duty & Reg)"
                  value={allInclusiveInput}
                  onChange={(e) => setAllInclusiveInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-mono text-slate-700 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-purple-800 font-bold mb-1 flex items-center justify-between">
                  <span>Booking Revenue (₹) <span className="text-slate-400 text-[10px] font-normal lowercase">(optional)</span></span>
                  {parseRupees(bookingRevenueInput) > 0 && (
                    <span className="font-mono text-[10px] text-purple-600">{formatINR(parseRupees(bookingRevenueInput))}</span>
                  )}
                </label>
                <input
                  type="text"
                  placeholder="e.g. 50000 or 1.5 L"
                  value={bookingRevenueInput}
                  onChange={(e) => setBookingRevenueInput(e.target.value)}
                  className="w-full bg-purple-50/50 border border-purple-200 rounded-xl p-2.5 font-mono font-bold text-purple-900 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Booked By Sales Executive <span className="text-slate-400 text-[10px] font-normal lowercase">(optional)</span>
                  </label>
                  <SearchableSelect
                    label="Sales Executive"
                    icon={Users}
                    value={bookedBySales || 'All'}
                    onChange={(val) => setBookedBySales(val === 'All' ? '' : val)}
                    allOptionLabel="None / Unspecified"
                    placeholder="Select Sales Executive (Optional)..."
                    searchPlaceholder="Search employee name or branch..."
                    className="w-full"
                    buttonClassName="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold text-slate-800"
                    options={liveStaff
                      .filter(s => s.status !== 'Inactive')
                      .map(s => ({
                        id: s.name,
                        label: s.name,
                        sub: `${s.designation || s.role}${s.location ? ` • ${s.location}` : ''}`
                      }))}
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">
                    Booking Milestone Stage <span className="text-rose-500">*</span>
                  </label>
                  <select
                    required
                    value={bookingStage}
                    onChange={(e) => setBookingStage(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 font-bold text-slate-800 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="Confirmed">🟢 Confirmed</option>
                    <option value="Tentative Confirm">🟡 Tentative Confirm</option>
                    <option value="Token Paid">🔵 Token Paid</option>
                    <option value="Growmore Offer">✨ Growmore Offer</option>
                    <option value="Developer Offer">🏢 Developer Offer</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAddBooking || !applicantName.trim()}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold rounded-xl shadow-lg shadow-emerald-600/20 cursor-pointer transition-all flex items-center gap-1.5"
                >
                  {isSavingAddBooking ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Saving Booking...
                    </>
                  ) : (
                    'Confirm & Save Property Booking'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Booking Details Popup Modal */}
      {selectedBookingForView && (() => {
        const bk = selectedBookingForView.booking;
        const ld = resolveBookingLead(bk, leads) || selectedBookingForView.lead;
        const phoneStr = ld?.bookingCustomerPhone || ld?.phone || 'N/A';
        const emailStr = ld?.bookingCustomerEmail || ld?.email || 'N/A';
        const tokenStr = formatBookingTokenDisplay(ld || bk);
        const revNum = Math.max(getBookingRevenue(ld), getBookingRevenue(bk), Number(bk.revenueNumber) || 0);
        const revStr = revNum > 0 ? formatINR(revNum) : '—';
        const brokerageStr = ld?.brokerageAmount || ld?.brokerageReceivedAmount || revStr;
        const unitDetails = [
          bk.projectName || ld?.bookingProjectName || ld?.projectInterested,
          bk.unitNumber || ld?.bookingUnitNo || ld?.unitNumber ? `Unit ${bk.unitNumber || ld?.bookingUnitNo || ld?.unitNumber}` : null,
          ld?.buildingName ? `Tower ${ld.buildingName}` : null,
          ld?.floorNumber ? `Floor ${ld.floorNumber}` : null
        ].filter(Boolean).join(' • ');

        const canEditThisPopupBooking = canUserEditBookingForm(currentUser, ld || bk, liveStaff);

        const handleSaveInlinePopupRevenue = async () => {
          if (!canEditThisPopupBooking) return;
          const parsed = parseRupees(inlineRevenueEdit);
          const nextRev = parsed > 0 ? parsed : undefined;
          if (ld) {
            const updatedLead: Lead = {
              ...ld,
              bookingRevenue: nextRev,
              revenue: nextRev,
              revenueAmount: nextRev,
              bookingBrokerageEarned: nextRev,
              brokerageAmount: nextRev !== undefined ? String(nextRev) : undefined
            } as Lead;
            await syncLeadToFirebase(updatedLead);
            if (onUpdateLead) {
              onUpdateLead(updatedLead);
            }
            setSelectedBookingForView({
              booking: { ...bk, rawLead: updatedLead, bookingRevenue: nextRev, revenueNumber: nextRev || 0 },
              lead: updatedLead
            });
          } else {
            const nextBk: BookingItem = { ...bk, bookingRevenue: nextRev, revenueNumber: nextRev || 0 };
            setSavedBookings(prev => prev.map(item => (item.id === bk.id ? nextBk : item)));
            setSelectedBookingForView({ booking: nextBk, lead: undefined });
          }
          setIsEditingPopupRevenue(false);
          setCleanupToast(nextRev ? `Booking revenue updated to ${formatINR(nextRev)}.` : 'Booking revenue cleared.');
          setTimeout(() => setCleanupToast(null), 4000);
        };

        return (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in"
            onClick={() => setSelectedBookingForView(null)}
          >
            <div
              className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden font-sans"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-indigo-800 p-5 text-white flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                    {formatBookingId(bk)} · Lead #{formatLeadId(bk.leadId || ld || bk)}
                  </span>
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-300" />
                    {bk.applicantName || ld?.bookingCustomerName || ld?.name || 'Booking Details'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBookingForView(null)}
                  className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Applicant & Contact</span>
                    <p className="font-extrabold text-slate-900 mt-1">{bk.applicantName || ld?.bookingCustomerName || ld?.name}</p>
                    <p className="text-slate-600 font-mono mt-0.5">{phoneStr}</p>
                    <p className="text-slate-500 text-[11px] truncate">{emailStr}</p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Project & Unit</span>
                    <p className="font-extrabold text-slate-900 mt-1">{unitDetails || bk.projectUnit || '—'}</p>
                    <p className="text-slate-500 text-[11px] mt-0.5">Config: {ld?.unitType || ld?.propertyType || '—'}</p>
                    <p className="text-slate-500 text-[11px]">Carpet: <strong className="font-mono text-slate-700">{extractBookingCarpetArea(ld || bk) || '—'}</strong></p>
                    <p className="text-slate-500 text-[11px]">Other Charges: <strong className="text-slate-700">{extractBookingOtherCharges(ld || bk) || '—'}</strong></p>
                    <p className="text-slate-500 text-[11px]">Booking Stage: <strong className="text-indigo-700">{resolveLeadBookingStage(ld || bk)}</strong></p>
                    <p className="text-slate-500 text-[11px]">Status: <strong className="text-emerald-700">{bk.stage || 'Confirmed'}</strong></p>
                  </div>

                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-1.5">
                    <span className="block text-[10px] font-black text-emerald-800 uppercase tracking-wider">Financials</span>
                    <p className="font-black text-emerald-900 text-sm font-mono mt-1">Agreement Value (Cost): {bk.agreementValue || '—'}</p>
                    {extractAllInclusiveValueDisplay(ld || bk) && (
                      <p className="text-slate-600 text-[11px] font-medium">
                        All-Inclusive (Ref): <strong className="font-mono text-slate-700">{extractAllInclusiveValueDisplay(ld || bk)}</strong>
                      </p>
                    )}
                    <p className="text-emerald-800 font-semibold">Token Paid: {tokenStr}</p>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-emerald-200/70">
                      <p className="text-purple-800 font-extrabold font-mono">Revenue: {revStr}</p>
                      {!isEditingPopupRevenue && canEditThisPopupBooking && !isCancelledBookingRecord(ld || bk) && (
                        <button
                          type="button"
                          onClick={() => {
                            setInlineRevenueEdit(revNum > 0 ? String(revNum) : '');
                            setIsEditingPopupRevenue(true);
                          }}
                          className="px-2 py-0.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer transition-colors"
                        >
                          {revNum > 0 ? 'Edit Revenue' : '+ Add Revenue'}
                        </button>
                      )}
                    </div>
                    {isEditingPopupRevenue && canEditThisPopupBooking && !isCancelledBookingRecord(ld || bk) && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          placeholder="e.g. 50000 or 1.5 L"
                          value={inlineRevenueEdit}
                          onChange={(e) => setInlineRevenueEdit(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-purple-300 rounded-lg font-mono text-xs font-bold text-purple-900 focus:outline-none focus:border-purple-600"
                        />
                        <button
                          type="button"
                          onClick={handleSaveInlinePopupRevenue}
                          className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] cursor-pointer shrink-0"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingPopupRevenue(false)}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[10px] cursor-pointer shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                    {brokerageStr !== revStr && (
                      <p className="text-emerald-800 font-semibold">Brokerage: {brokerageStr}</p>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">Attribution & Timeline</span>
                    <p className="font-bold text-slate-800 mt-1">Sales Exec: {bk.bookedBySales || ld?.assignedTo || '—'}</p>
                    <p className="text-slate-600 mt-0.5">Source: {bk.source || ld?.source || 'Direct'}</p>
                    <p className="text-slate-600 font-mono text-[11px] mt-1">
                      Submitted Date: <span className="font-bold text-slate-800">{(bk.bookingSubmittedAt || resolveBookingSubmittedAt(ld)) ? formatDate(bk.bookingSubmittedAt || resolveBookingSubmittedAt(ld)) : (bk.bookedOn || '—')}</span>
                    </p>
                    <p className="text-slate-600 font-mono text-[11px] mt-0.5">
                      Approved Date: <span className={`font-bold ${(bk.bookingApprovedAt || resolveBookingApprovedAt(ld)) ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {(bk.bookingApprovedAt || resolveBookingApprovedAt(ld)) ? formatDate(bk.bookingApprovedAt || resolveBookingApprovedAt(ld)) : 'Pending Admin Approval'}
                      </span>
                    </p>
                  </div>
                </div>

                {(ld as any)?.bookingNotes && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                    <span className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Booking Notes</span>
                    <p className="text-slate-700 font-medium">{(ld as any).bookingNotes}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  {ld?.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBookingForView(null);
                        window.history.pushState({}, '', `?view=leads&leadId=${encodeURIComponent(ld.id)}`);
                        window.dispatchEvent(new Event('popstate'));
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-extrabold border border-indigo-200 cursor-pointer transition-colors"
                    >
                      Open Lead Profile
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBookingForView(null);
                      window.history.pushState({}, '', '?view=bookings/details');
                      window.dispatchEvent(new Event('popstate'));
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer transition-colors"
                  >
                    Open 4-Step Tracker
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBookingForView(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cleanup Toast */}
      {cleanupToast && (
        <div className="fixed bottom-6 right-6 z-[10000] p-4 bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in slide-in-from-bottom-5 duration-300">
          <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
          <div className="text-xs font-bold">{cleanupToast}</div>
          <button
            onClick={() => setCleanupToast(null)}
            className="ml-2 p-1 text-slate-400 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

interface AllotteeCustomer {
  id: string;
  name: string;
  phone: string;
  email: string;
  project: string;
  unit: string;
  agreementValue: number;
  paidAmount: number;
  bookingDate: string;
  kycStatus: 'Verified' | 'Pending Review';
  stageStatus: 'Agreement Executed' | 'Registration Done' | 'Loan Sanctioned' | 'Possession Handed';
  assignedRM: string;
}

const INITIAL_ALLOTTEES: AllotteeCustomer[] = [
  { id: 'alt-1', name: 'Ramesh Patel', phone: '+91 98201 12345', email: 'ramesh.patel@gmail.com', project: 'Boisar Township', unit: 'Tower A - 402 (2BHK)', agreementValue: 4200000, paidAmount: 3800000, bookingDate: '2026-05-12', kycStatus: 'Verified', stageStatus: 'Possession Handed', assignedRM: 'Pooja Patil' },
  { id: 'alt-2', name: 'Priya Shah', phone: '+91 97690 98765', email: 'priya.shah@outlook.com', project: 'Virar Skyrise', unit: 'Tower B - 1204 (3BHK)', agreementValue: 7800000, paidAmount: 6200000, bookingDate: '2026-06-04', kycStatus: 'Verified', stageStatus: 'Registration Done', assignedRM: 'Arvind Arvind' },
  { id: 'alt-3', name: 'Amit Sharma', phone: '+91 98330 45678', email: 'amit.sharma99@yahoo.com', project: 'Saphale Heights', unit: 'Wing C - 201 (1BHK)', agreementValue: 2800000, paidAmount: 1400000, bookingDate: '2026-06-20', kycStatus: 'Verified', stageStatus: 'Agreement Executed', assignedRM: 'Nandani Yadav' },
  { id: 'alt-4', name: 'Rajesh Deshmukh', phone: '+91 99200 33445', email: 'deshmukh.r@gmail.com', project: 'Palghar Residency', unit: 'Tower 1 - 506 (2BHK)', agreementValue: 3600000, paidAmount: 3200000, bookingDate: '2026-05-28', kycStatus: 'Verified', stageStatus: 'Loan Sanctioned', assignedRM: 'Sandeep Sharma' },
  { id: 'alt-5', name: 'Snehal Verma', phone: '+91 98199 88776', email: 'snehal.v@corpmail.in', project: 'Virar Skyrise', unit: 'Tower A - 802 (2BHK)', agreementValue: 5600000, paidAmount: 5100000, bookingDate: '2026-06-15', kycStatus: 'Verified', stageStatus: 'Registration Done', assignedRM: 'Sonal Virar' },
  { id: 'alt-6', name: 'Sunita Gupta', phone: '+91 98670 11223', email: 'sunita.g@rediffmail.com', project: 'Boisar Township', unit: 'Tower C - 103 (1BHK)', agreementValue: 2600000, paidAmount: 2600000, bookingDate: '2026-04-18', kycStatus: 'Verified', stageStatus: 'Possession Handed', assignedRM: 'Yogesh Boisar' },
];

export function CustomersPage({ currentUser }: { currentUser?: Staff } = {}) {
  const liveStaff = useLiveStaff();
  const [customers, setCustomers] = useState<AllotteeCustomer[]>(INITIAL_ALLOTTEES);
  const [search, setSearch] = useState('');
  const [selectedProject, setSelectedProject] = useState('All');
  const [selectedStage, setSelectedStage] = useState('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const resolvedUser = useMemo(() => {
    if (currentUser) return currentUser;
    if (typeof window !== 'undefined') {
      const uid = localStorage.getItem('boss_crm_user_id');
      return liveStaff.find(s => s.id === uid) || null;
    }
    return null;
  }, [currentUser, liveStaff]);

  const scopedCustomers = useMemo(() => {
    if (!resolvedUser) return customers;
    return scopeBookingRecordsForUser(customers, resolvedUser, liveStaff);
  }, [customers, resolvedUser, liveStaff]);

  // Form State
  const [newCust, setNewCust] = useState({
    name: '',
    phone: '',
    email: '',
    project: 'Boisar Township',
    unit: 'Tower A - 101',
    agreementValue: 3500000,
    paidAmount: 500000,
    assignedRM: 'Pooja Patil',
  });

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCust.name || !newCust.phone) {
      alert('Please fill in customer name and contact phone.');
      return;
    }

    const created: AllotteeCustomer = {
      id: `alt-${Date.now()}`,
      name: newCust.name,
      phone: newCust.phone,
      email: newCust.email || `${newCust.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      project: newCust.project,
      unit: newCust.unit,
      agreementValue: Number(newCust.agreementValue),
      paidAmount: Number(newCust.paidAmount),
      bookingDate: new Date().toISOString().split('T')[0],
      kycStatus: 'Verified',
      stageStatus: 'Agreement Executed',
      assignedRM: newCust.assignedRM,
    };

    setCustomers(prev => [created, ...prev]);
    setIsAddModalOpen(false);
    alert(`🎉 Successfully added customer allottee ${newCust.name} for unit ${newCust.unit}!`);
  };

  const handleExportCSV = () => {
    const headers = ['Allottee Name', 'Phone', 'Email', 'Project', 'Unit', 'Agreement Value', 'Collected Amount', 'Pending Dues', 'KYC Status', 'Stage', 'Assigned RM'];
    const rows = filteredCustomers.map(c => [
      c.name,
      c.phone,
      c.email,
      c.project,
      c.unit,
      formatINR(c.agreementValue),
      formatINR(c.paidAmount),
      formatINR(c.agreementValue - c.paidAmount),
      c.kycStatus,
      c.stageStatus,
      c.assignedRM,
    ]);
    exportDataToCSV('post_sales_allottee_registry', headers, rows);
    alert(`📥 Exported ${rows.length} confirmed allottee records to CSV successfully!`);
  };

  const filteredCustomers = useMemo(() => {
    return scopedCustomers.filter(c => {
      const matchProj = selectedProject === 'All' || c.project === selectedProject;
      const matchStage = selectedStage === 'All' || c.stageStatus === selectedStage;
      const q = search.toLowerCase();
      const matchSearch = !search ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.unit.toLowerCase().includes(q) ||
        c.assignedRM.toLowerCase().includes(q);
      return matchProj && matchStage && matchSearch;
    });
  }, [scopedCustomers, selectedProject, selectedStage, search]);

  const totalAgreement = scopedCustomers.reduce((s, c) => s + c.agreementValue, 0);
  const totalCollected = scopedCustomers.reduce((s, c) => s + c.paidAmount, 0);
  const totalPossession = scopedCustomers.filter(c => c.stageStatus === 'Possession Handed').length;

  return (
    <div className="space-y-5 animate-in fade-in duration-200 font-sans">
      <PageHeader
        title="Customer & Allottee Registry"
        subtitle="Manage confirmed allottees, KYC documents, payment milestone realization, and possession certificate handover"
        breadcrumbs={[{ label: 'Bookings', href: '?view=bookings' }, { label: 'Customers' }]}
        icon={<Users className="w-5 h-5 text-indigo-600" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
            >
              <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="whitespace-nowrap">Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">Add Allottee Customer</span>
            </button>
          </div>
        }
      />

      {/* Metric Telemetry KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Confirmed Allottees</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-800">{scopedCustomers.length}</span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">100% KYC</span>
          </div>
          <p className="text-[11px] text-slate-400">Allottee registry ledger active</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Deal Value</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-indigo-700">{formatINRCompact(totalAgreement)}</span>
            <span className="text-xs font-semibold text-slate-500">Agreements</span>
          </div>
          <p className="text-[11px] text-slate-400">Across 4 branch projects</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Realized Collection</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-700">{formatINRCompact(totalCollected)}</span>
            <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
              {Math.round((totalCollected / (totalAgreement || 1)) * 100)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400">Dues: {formatINRCompact(totalAgreement - totalCollected)}</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Possession Completed</span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-[#00AFD1]">{totalPossession} Units</span>
            <span className="text-xs font-semibold text-slate-500">Delivered</span>
          </div>
          <p className="text-[11px] text-slate-400">Keys & OC handed to allottees</p>
        </div>
      </div>

      {/* Main Table Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Filter and Search Toolbar */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Project & Stage Dropdowns */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 scrollbar-thin">
            <select
              value={selectedProject}
              onChange={e => setSelectedProject(e.target.value)}
              className="text-xs font-bold border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="All">All Projects</option>
              <option value="Boisar Township">Boisar Township</option>
              <option value="Virar Skyrise">Virar Skyrise</option>
              <option value="Saphale Heights">Saphale Heights</option>
              <option value="Palghar Residency">Palghar Residency</option>
            </select>

            <select
              value={selectedStage}
              onChange={e => setSelectedStage(e.target.value)}
              className="text-xs font-bold border border-slate-200 rounded-xl px-3 py-1.5 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="All">All Stages</option>
              <option value="Agreement Executed">Agreement Executed</option>
              <option value="Registration Done">Registration Done</option>
              <option value="Loan Sanctioned">Loan Sanctioned</option>
              <option value="Possession Handed">Possession Handed</option>
            </select>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search allottee, phone, unit number, RM..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Customer Table */}
        <div className="overflow-x-auto">
          {filteredCustomers.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-700">No allottees matched your filters</p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Try clearing search terms or selecting another project filter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setSearch(''); setSelectedProject('All'); setSelectedStage('All'); }}
                className="px-4 py-2 bg-indigo-50 text-indigo-700 font-bold text-xs rounded-xl hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10.5px] uppercase font-extrabold text-slate-400 tracking-wider">
                  <th className="p-3.5">Allottee Name & Contact</th>
                  <th className="p-3.5">Project & Unit</th>
                  <th className="p-3.5">Payment Realization</th>
                  <th className="p-3.5 text-center">Stage Status</th>
                  <th className="p-3.5">Assigned RM</th>
                  <th className="p-3.5">Booking Date</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                {filteredCustomers.map(c => {
                  const percent = Math.min(100, Math.round((c.paidAmount / (c.agreementValue || 1)) * 100));
                  const dues = c.agreementValue - c.paidAmount;

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>{c.phone}</span>
                          <span>·</span>
                          <span className="text-emerald-600 font-semibold bg-emerald-50 px-1 py-0.2 rounded text-[10px]">KYC Verified</span>
                        </div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <div className="font-bold text-slate-800">{c.unit}</div>
                        <div className="text-[11px] text-slate-500">{c.project}</div>
                      </td>

                      <td className="p-3.5 min-w-[160px]">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-bold text-slate-800">{formatINR(c.paidAmount)}</span>
                          <span className="text-slate-400 font-semibold">{percent}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${percent === 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Agreement: {formatINRCompact(c.agreementValue)} · {dues > 0 ? `Due: ${formatINRCompact(dues)}` : 'Fully Paid'}
                        </div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                          c.stageStatus === 'Possession Handed'
                            ? 'bg-[#00AFD1]/10 text-[#00AFD1] border border-[#00AFD1]/30'
                            : c.stageStatus === 'Registration Done'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : c.stageStatus === 'Loan Sanctioned'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {c.stageStatus}
                        </span>
                      </td>

                      <td className="p-3.5 whitespace-nowrap text-slate-600">
                        <div className="font-semibold">{c.assignedRM}</div>
                        <div className="text-[10px] text-slate-400">Post-Sales Executive</div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap text-[11px] text-slate-500">{formatDateOnly(c.bookingDate)}</td>

                      <td className="p-3.5 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => alert(`Customer Dossier for ${c.name}:\nUnit: ${c.unit} (${c.project})\nAgreement: ${formatINR(c.agreementValue)}\nPaid: ${formatINR(c.paidAmount)}\nStatus: ${c.stageStatus}`)}
                            className="px-2.5 py-1 text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                          >
                            Dossier
                          </button>
                          <button
                            type="button"
                            onClick={() => alert(`Issuing payment milestone demand notice for ${c.name} (${c.unit}). Sent via SMS & WhatsApp!`)}
                            className="px-2.5 py-1 text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-xs font-bold transition-all cursor-pointer"
                          >
                            Receipt
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add Allottee Customer Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150 font-sans">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Add New Customer Allottee</h3>
                  <p className="text-[11px] text-slate-500">Record confirmed booking allottee in master registry</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomer} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Customer Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Anand Mahindra"
                    value={newCust.name}
                    onChange={e => setNewCust({ ...newCust, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Contact Phone</label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98000 00000"
                    value={newCust.phone}
                    onChange={e => setNewCust({ ...newCust, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Project</label>
                  <select
                    value={newCust.project}
                    onChange={e => setNewCust({ ...newCust, project: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Boisar Township">Boisar Township</option>
                    <option value="Virar Skyrise">Virar Skyrise</option>
                    <option value="Saphale Heights">Saphale Heights</option>
                    <option value="Palghar Residency">Palghar Residency</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Unit Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Wing B - 504"
                    value={newCust.unit}
                    onChange={e => setNewCust({ ...newCust, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Agreement Value (₹)</label>
                  <input
                    type="number"
                    required
                    value={newCust.agreementValue}
                    onChange={e => setNewCust({ ...newCust, agreementValue: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Collected Amount (₹)</label>
                  <input
                    type="number"
                    required
                    value={newCust.paidAmount}
                    onChange={e => setNewCust({ ...newCust, paidAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assigned Relationship Manager</label>
                <select
                  value={newCust.assignedRM}
                  onChange={e => setNewCust({ ...newCust, assignedRM: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="Pooja Patil">Pooja Patil (Boisar)</option>
                  <option value="Arvind Arvind">Arvind Arvind (Virar)</option>
                  <option value="Nandani Yadav">Nandani Yadav (Saphale)</option>
                  <option value="Sandeep Sharma">Sandeep Sharma (Palghar HO)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Allottee Record</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
