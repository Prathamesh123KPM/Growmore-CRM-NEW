import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Lead, Staff } from '../types';
import { getStoredMasterProjects } from '../projectsData';
import {
  BookOpen, Search, Filter, Calendar, Building2, User, Phone, CheckCircle2,
  Clock, DollarSign, FileCheck, Landmark, Percent, ChevronRight, ChevronDown, Edit3, X, Check,
  AlertCircle, Sparkles, RefreshCw, Download, ArrowUpRight, ShieldCheck, UserCheck, RotateCcw, ArrowLeft
} from 'lucide-react';
import { exportDataToCSV, canExportLeads } from '../utils/exportUtils';
import { goBackInCRM } from '../utils/navigationHistory';

import { isBookedLead, parseAgreementValue } from '../leadRouting';
import { formatINR, formatINRCompact, formatDate, formatDateOnly, formatLeadId, formatBookingId, getLeadAdminTooltip, getBookingAdminTooltip, getBookingRevenue, parseRupees } from '../utils/formatUtils';
import {
  buildBookingApprovalMetadata,
  resolveBookingSubmittedAt,
  resolveBookingApprovedAt,
  getBookingTimelineSummary
} from '../utils/bookingDatesUtils';
import {
  isAccountantUser,
  canEditBrokerageReceivedStatus,
  isCancelledBookingRecord,
  getBrokerageReceivedYesNo,
  applyBrokerageReceivedUpdate,
  findDuplicateInvoiceBooking,
  filterBookingInvoiceRecords,
  getInvoiceProjectName,
  normalizeInvoiceDateValue,
  normalizeInvoiceNumber,
  matchesAccountantBranchFilter,
  buildAccountantBranchOptions,
  resolveAccountantBookingBranch
} from '../utils/accountantBookingUtils';
import {
  canUserAccessBookingRecord,
  canUserEditBookingForm,
  canUserViewAllBranchBookings,
  getUserBookingBranch,
  isBookingBranchHeadUser,
  scopeBookingRecordsForUser,
} from '../utils/bookingAccessUtils';
import {
  isBookingOfferStage,
  matchesBookingStageFilter,
  resolveLeadBookingStage,
} from '../utils/bookingStageUtils';
import {
  extractBookingTokenAmount,
  formatBookingTokenDisplay,
} from '../utils/bookingValidationUtils';
import {
  computeRevenueFromAgreementValue,
  extractAllInclusiveValueDisplay,
  resolveOfficialAgreementValue,
} from '../utils/bookingAgreementUtils';
import {
  getAllLeadSourceOptions,
  getStoredLeadSources,
  matchesLeadSourceFilter,
  subscribeToLeadSources,
} from '../services/leadSourcesService';

interface BookingDetailsViewProps {
  leads: Lead[];
  allStaff: Staff[];
  currentUser: Staff;
  onUpdateLead: (updatedLead: Lead) => void;
  initialSelectedLeadId?: string;
  onClearInitialSelectedLeadId?: () => void;
}

export default function BookingDetailsView({
  leads,
  allStaff,
  currentUser,
  onUpdateLead,
  initialSelectedLeadId,
  onClearInitialSelectedLeadId
}: BookingDetailsViewProps) {
  const isOwnerSandeep = !currentUser || currentUser.role === 'Super Admin' || currentUser.id === 'emp_1' || (currentUser.name || '').toLowerCase().includes('sandeep sharma');
  const isAccountant = isAccountantUser(currentUser);
  const canEditBrokerageStatus = canEditBrokerageReceivedStatus(currentUser);
  const hasAllBranchBookingAccess = canUserViewAllBranchBookings(currentUser);
  const userAssignedBranch = useMemo(() => getUserBookingBranch(currentUser, allStaff), [currentUser, allStaff]);

  // Extract active booked leads + cancelled booking records strictly scoped to current user's branch & role
  const bookedLeads = useMemo(() => {
    const rawBooked = leads.filter(l => isBookedLead(l) || isCancelledBookingRecord(l));
    return scopeBookingRecordsForUser(rawBooked, currentUser, allStaff);
  }, [leads, currentUser, allStaff]);

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState(hasAllBranchBookingAccess ? 'All' : userAssignedBranch);
  const lastInitialLeadIdRef = useRef<string | null>(null);

  useEffect(() => {
    const targetId = (initialSelectedLeadId || '').trim();
    if (!targetId || lastInitialLeadIdRef.current === targetId) return;
    const matched = bookedLeads.find(l => l.id === targetId || (l as any).leadId === targetId);
    if (matched) {
      lastInitialLeadIdRef.current = targetId;
      const queryVal = matched.bookingCustomerName || matched.name || matched.phone || matched.id || '';
      if (queryVal) {
        setSearchTerm(queryVal);
      }
      if (hasAllBranchBookingAccess) {
        setBranchFilter('All');
      }
    }
  }, [initialSelectedLeadId, bookedLeads, leads, hasAllBranchBookingAccess]);

  useEffect(() => {
    if (!hasAllBranchBookingAccess) {
      if (branchFilter !== userAssignedBranch) {
        setBranchFilter(userAssignedBranch);
      }
    }
  }, [hasAllBranchBookingAccess, userAssignedBranch, branchFilter]);
  const [invoiceNumberFilter, setInvoiceNumberFilter] = useState('');
  const [invoiceDateFilter, setInvoiceDateFilter] = useState('');
  const [conductedFilter, setConductedFilter] = useState<'All' | 'Conducted' | 'Pending'>('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [staffFilter, setStaffFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [stepFilter, setStepFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [customYear, setCustomYear] = useState<number>(new Date().getFullYear());
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Searchable Dropdowns State
  const [configuredLeadSources, setConfiguredLeadSources] = useState<string[]>(() => getStoredLeadSources());
  useEffect(() => subscribeToLeadSources(setConfiguredLeadSources), []);

  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [projectSearchQuery, setProjectSearchQuery] = useState('');
  const projectDropdownRef = useRef<HTMLDivElement>(null);

  const [isStaffDropdownOpen, setIsStaffDropdownOpen] = useState(false);
  const [staffSearchQuery, setStaffSearchQuery] = useState('');
  const staffDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (projectDropdownRef.current && !projectDropdownRef.current.contains(event.target as Node)) {
        setIsProjectDropdownOpen(false);
      }
      if (staffDropdownRef.current && !staffDropdownRef.current.contains(event.target as Node)) {
        setIsStaffDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isAnyFilterActive = searchTerm.trim() !== '' ||
    (hasAllBranchBookingAccess && branchFilter !== 'All') ||
    invoiceNumberFilter.trim() !== '' ||
    invoiceDateFilter.trim() !== '' ||
    conductedFilter !== 'All' ||
    projectFilter !== 'All' ||
    staffFilter !== 'All' ||
    sourceFilter !== 'All' ||
    stepFilter !== 'All' ||
    dateFilter !== 'All';

  const handleClearFilters = () => {
    setSearchTerm('');
    setBranchFilter(hasAllBranchBookingAccess ? 'All' : userAssignedBranch);
    setInvoiceNumberFilter('');
    setInvoiceDateFilter('');
    setConductedFilter('All');
    setProjectFilter('All');
    setStaffFilter('All');
    setSourceFilter('All');
    setStepFilter('All');
    setDateFilter('All');
    setCustomYear(new Date().getFullYear());
    setCustomStartDate('');
    setCustomEndDate('');
    setProjectSearchQuery('');
    setStaffSearchQuery('');
    setIsProjectDropdownOpen(false);
    setIsStaffDropdownOpen(false);
    lastInitialLeadIdRef.current = null;
    onClearInitialSelectedLeadId?.();
  };

  // Milestone Update Modal State
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [updateAgreementStatus, setUpdateAgreementStatus] = useState<'Pending' | 'Drafted' | 'Registered' | 'Signed'>('Pending');
  const [updateAgreementDate, setUpdateAgreementDate] = useState('');
  const [updateAgreementNumber, setUpdateAgreementNumber] = useState('');
  const [updateLoanStatus, setUpdateLoanStatus] = useState<'Self Funded' | 'Applied' | 'Sanctioned' | 'Disbursed'>('Self Funded');
  const [updateBankName, setUpdateBankName] = useState('');
  const [updateLoanAmount, setUpdateLoanAmount] = useState('');
  const [updateBrokerageStatus, setUpdateBrokerageStatus] = useState<'Pending' | 'Invoice Raised' | 'Partially Received' | 'Fully Received'>('Pending');
  const [updateBrokerageReceivedYesNo, setUpdateBrokerageReceivedYesNo] = useState<'Yes' | 'No'>('No');
  const [updateBrokeragePercent, setUpdateBrokeragePercent] = useState('2');
  const [updateBrokerageAmount, setUpdateBrokerageAmount] = useState('');
  const [updateBrokerageReceivedAmount, setUpdateBrokerageReceivedAmount] = useState('');
  const [updateBrokerageReceivedDate, setUpdateBrokerageReceivedDate] = useState('');
  const [updateInvoiceNumber, setUpdateInvoiceNumber] = useState('');
  const [updateInvoiceDate, setUpdateInvoiceDate] = useState('');
  const [invoiceSaveError, setInvoiceSaveError] = useState<string | null>(null);
  const [updateCPName, setUpdateCPName] = useState('');
  const [updateNotes, setUpdateNotes] = useState('');
  // Cancel Booking Modal State
  const [cancellingLead, setCancellingLead] = useState<Lead | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('Customer Financial Issues / Loan Rejection');
  const [customCancellationReason, setCustomCancellationReason] = useState<string>('');
  const [cancellationNotes, setCancellationNotes] = useState<string>('');
  const [refundStatus, setRefundStatus] = useState<'Full Refund' | 'Partial Refund / Token Deducted' | 'No Refund' | 'Pending'>('Full Refund');

  const CANCELLATION_REASONS = [
    'Customer Financial Issues / Loan Rejection',
    'Customer Changed Mind / Selected Alternate Property',
    'Delay in Project Progress / Possession Date',
    'Personal / Family Emergency',
    'Disagreement on Pricing / Agreement Terms',
    'Other Reason'
  ];

  const handleOpenCancelModal = (lead: Lead) => {
    setCancellingLead(lead);
    setCancellationReason('Customer Financial Issues / Loan Rejection');
    setCustomCancellationReason('');
    setCancellationNotes('');
    setRefundStatus('Full Refund');
  };

  const handleConfirmCancellation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingLead) return;

    const finalReason = cancellationReason === 'Other Reason'
      ? (customCancellationReason.trim() || 'Other Reason')
      : cancellationReason;

    const nowStr = formatDate(new Date());
    const logDetails = `Booking Cancelled by ${currentUser.name}. Reason: ${finalReason}. Refund Status: ${refundStatus}.${cancellationNotes.trim() ? ` Notes: ${cancellationNotes.trim()}` : ''}`;

    const updatedLead: Lead = {
      ...cancellingLead,
      status: 'Booking Cancelled' as any,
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

    onUpdateLead(updatedLead);
    setCancellingLead(null);
    alert(`Booking for ${cancellingLead.bookingCustomerName || cancellingLead.name} has been cancelled.\nReason: ${finalReason}`);
  };

  // Open Update Milestone Modal
  const handleOpenUpdateModal = (lead: Lead) => {
    if (isAccountant && isCancelledBookingRecord(lead)) return;
    if (!isAccountant && !canUserEditBookingForm(currentUser, lead, allStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit booking details.');
      return;
    }
    setEditingLead(lead);
    setUpdateAgreementStatus(lead.agreementStatus || 'Pending');
    setUpdateAgreementDate(lead.agreementDate || '');
    setUpdateAgreementNumber(lead.agreementNumber || '');
    setUpdateLoanStatus(lead.loanStatus || 'Self Funded');
    setUpdateBankName(lead.bankName || '');
    setUpdateLoanAmount(lead.loanAmount || '');
    setUpdateBrokerageStatus(lead.brokerageStatus || 'Pending');
    setUpdateBrokerageReceivedYesNo(getBrokerageReceivedYesNo(lead));
    setUpdateBrokeragePercent(lead.brokeragePercent || '2');
    setUpdateBrokerageAmount(lead.brokerageAmount || '');
    setUpdateBrokerageReceivedAmount(lead.brokerageReceivedAmount || '');
    setUpdateBrokerageReceivedDate(lead.brokerageReceivedDate || '');
    setUpdateInvoiceNumber(lead.invoiceNumber || '');
    setUpdateInvoiceDate(lead.invoiceDate || '');
    setInvoiceSaveError(null);
    setUpdateCPName(lead.channelPartnerName || '');
    setUpdateNotes('');
  };

  // Save Milestone Updates
  const handleSaveMilestones = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLead) return;
    if (isCancelledBookingRecord(editingLead)) {
      setEditingLead(null);
      return;
    }

    if (!canUserEditBookingForm(currentUser, editingLead, allStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit booking details.');
      setEditingLead(null);
      return;
    }

    if (isAccountant) {
      if (!canEditBrokerageStatus) {
        setEditingLead(null);
        return;
      }
      const currentBrokerage = getBrokerageReceivedYesNo(editingLead);
      if (updateBrokerageReceivedYesNo !== currentBrokerage) {
        const updatedForAccountant = applyBrokerageReceivedUpdate(
          editingLead,
          updateBrokerageReceivedYesNo,
          currentUser
        );
        onUpdateLead(updatedForAccountant);
      }
      setEditingLead(null);
      return;
    }

    if (!canUserEditBookingForm(currentUser, editingLead, allStaff)) {
      alert('Access Restricted: Only Admin and Branch Head can edit booking details.');
      setEditingLead(null);
      return;
    }

    const cleanInvNo = normalizeInvoiceNumber(updateInvoiceNumber);
    const cleanInvDate = normalizeInvoiceDateValue(updateInvoiceDate);
    if (cleanInvNo) {
      const dup = findDuplicateInvoiceBooking(leads, cleanInvNo, editingLead.id);
      if (dup) {
        setInvoiceSaveError(
          `Invoice number "${cleanInvNo}" is already assigned to ${dup.bookingCustomerName || dup.name} (${getInvoiceProjectName(dup) || 'Unknown Project'}). Invoice numbers must be unique.`
        );
        return;
      }
    }

    const nowStr = formatDate(new Date());
    const logDetails = `Booking Milestone Updated. Loan: ${updateLoanStatus}${updateBankName ? ` (${updateBankName})` : ''}, Agreement: ${updateAgreementStatus}${updateAgreementNumber ? ` (Reg #${updateAgreementNumber})` : ''}, Brokerage: ${updateBrokerageStatus}${cleanInvNo ? ` (Inv #${cleanInvNo}${cleanInvDate ? ` on ${cleanInvDate}` : ''})` : ''}${updateBrokerageReceivedAmount ? ` (₹${updateBrokerageReceivedAmount} received)` : ''}`;

    const updated: Lead = {
      ...editingLead,
      agreementStatus: updateAgreementStatus,
      agreementDate: updateAgreementDate.trim(),
      agreementNumber: updateAgreementNumber.trim(),
      loanStatus: updateLoanStatus,
      bankName: updateBankName.trim(),
      loanAmount: updateLoanAmount.trim(),
      brokerageStatus: updateBrokerageStatus,
      // Brokerage Received (Yes/No) can only be modified by the Accountant role
      brokerageReceived: editingLead.brokerageReceived,
      brokeragePercent: updateBrokeragePercent.trim(),
      brokerageAmount: updateBrokerageAmount.trim(),
      brokerageReceivedAmount: updateBrokerageReceivedAmount.trim(),
      brokerageReceivedDate: editingLead.brokerageReceivedDate || '',
      invoiceNumber: cleanInvNo,
      invoiceDate: cleanInvDate,
      bookingProjectName: editingLead.bookingProjectName || getInvoiceProjectName(editingLead) || editingLead.projectInterested,
      channelPartnerName: updateCPName.trim() || editingLead.channelPartnerName,
      changeLogs: [{
        id: `log_milestone_${Date.now()}`,
        timestamp: nowStr,
        user: currentUser.name,
        role: currentUser.role,
        action: 'Booking Milestone Updated',
        details: `${logDetails}${updateNotes ? `. Notes: ${updateNotes}` : ''}`
      }, ...(editingLead.changeLogs || [])]
    };

    onUpdateLead(updated);
    setEditingLead(null);
  };

  const branchOptions = useMemo(() => {
    return buildAccountantBranchOptions(bookedLeads, allStaff);
  }, [bookedLeads, allStaff]);

  const branchScopedBookedLeads = useMemo(() => {
    if (!hasAllBranchBookingAccess || branchFilter === 'All') {
      return bookedLeads;
    }
    return bookedLeads.filter(lead => matchesAccountantBranchFilter(lead, branchFilter, allStaff));
  }, [bookedLeads, hasAllBranchBookingAccess, branchFilter, allStaff]);

  // Filter Booked Leads
  const filteredBookings = useMemo(() => {
    return branchScopedBookedLeads.filter(lead => {
      // Search Match
      const search = searchTerm.toLowerCase().trim();
      const matchesSearch = !search ||
        String(lead.bookingCustomerName || lead.name || '').toLowerCase().includes(search) ||
        String(lead.phone || '').toLowerCase().includes(search) ||
        String(lead.unitNumber || '').toLowerCase().includes(search) ||
        String(lead.buildingName || '').toLowerCase().includes(search) ||
        String(lead.projectInterested || '').toLowerCase().includes(search) ||
        String(lead.channelPartnerName || '').toLowerCase().includes(search) ||
        String(lead.bankName || '').toLowerCase().includes(search) ||
        String(lead.invoiceNumber || '').toLowerCase().includes(search);

      // Project Match
      const matchesProject = projectFilter === 'All' || lead.projectInterested === projectFilter;

      // Source Match
      const matchesSource = sourceFilter === 'All' || matchesLeadSourceFilter(lead, sourceFilter);

      // Staff Match
      const matchedStaff = allStaff.find(s =>
        (lead.assignedStaffId && s.id === lead.assignedStaffId) ||
        (lead.assignedTo && (s.name || '').toLowerCase() === (lead.assignedTo || '').toLowerCase())
      );
      const staffName = lead.assignedTo || matchedStaff?.name || '';
      const matchesStaff = staffFilter === 'All' || staffName.toLowerCase().includes(staffFilter.toLowerCase());

      // 4-Step Milestone Stage & Offer Category Filter
      let matchesStep = true;
      if (stepFilter === 'step1_booked') {
        matchesStep = true; // All booked leads are at step 1
      } else if (stepFilter === 'step2_loan_sanctioned') {
        matchesStep = lead.loanStatus === 'Sanctioned' || lead.loanStatus === 'Disbursed';
      } else if (stepFilter === 'step3_agreement_pending') {
        matchesStep = !lead.agreementStatus || lead.agreementStatus === 'Pending' || lead.agreementStatus === 'Drafted';
      } else if (stepFilter === 'step3_agreement_done') {
        matchesStep = lead.agreementStatus === 'Registered' || lead.agreementStatus === 'Signed';
      } else if (stepFilter === 'step4_brokerage_received') {
        matchesStep = lead.brokerageStatus === 'Partially Received' || lead.brokerageStatus === 'Fully Received';
      } else if (stepFilter === 'completed_all') {
        matchesStep = (lead.loanStatus === 'Disbursed' || lead.loanStatus === 'Sanctioned' || lead.loanStatus === 'Self Funded') &&
          (lead.agreementStatus === 'Registered' || lead.agreementStatus === 'Signed') &&
          (lead.brokerageStatus === 'Fully Received');
      } else if (stepFilter !== 'All') {
        matchesStep = matchesBookingStageFilter(lead, stepFilter);
      }

      // Conducted Filter Match
      let matchesConducted = true;
      if (conductedFilter === 'Conducted') {
        matchesConducted = lead.bookingConducted === true || lead.bookingStatus === 'Conducted' || Boolean(lead.bookingConductedAt) || Boolean(lead.bookedAt);
      } else if (conductedFilter === 'Pending') {
        matchesConducted = lead.bookingConducted === false || (lead.bookingStatus !== 'Conducted' && !lead.bookingConductedAt && !lead.bookedAt);
      }

      // Date Filter
      let matchesDate = true;
      if (dateFilter !== 'All') {
        const ts = lead.bookingConductedAt || lead.bookedAt || lead.createdDate;
        if (ts) {
          const d = new Date(ts);
          const now = new Date();
          if (dateFilter === 'Today') {
            matchesDate = d.toDateString() === now.toDateString();
          } else if (dateFilter === 'ThisMonth') {
            matchesDate = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
          } else if (dateFilter === 'LastMonth') {
            const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            matchesDate = d.getMonth() === lastMonth.getMonth() && d.getFullYear() === lastMonth.getFullYear();
          } else if (dateFilter === 'Quarterly' || dateFilter === 'Quaterly') {
            const currentQuarter = Math.floor(now.getMonth() / 3);
            const dateQuarter = Math.floor(d.getMonth() / 3);
            matchesDate = dateQuarter === currentQuarter && d.getFullYear() === now.getFullYear();
          } else if (dateFilter === 'Last6Months') {
            const sixMonthsAgo = new Date();
            sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
            matchesDate = d >= sixMonthsAgo && d <= now;
          } else if (dateFilter === 'ThisYear') {
            matchesDate = d.getFullYear() === now.getFullYear();
          } else if (dateFilter === 'CustomYear') {
            matchesDate = d.getFullYear() === customYear;
          } else if (dateFilter === 'CustomRange') {
            if (customStartDate) {
              const start = new Date(`${customStartDate}T00:00:00`);
              if (d < start) matchesDate = false;
            }
            if (matchesDate && customEndDate) {
              const end = new Date(`${customEndDate}T23:59:59.999`);
              if (d > end) matchesDate = false;
            }
          }
        } else if (dateFilter === 'CustomRange' && (customStartDate || customEndDate)) {
          matchesDate = false;
        }
      }

      return matchesSearch && matchesConducted && matchesProject && matchesStaff && matchesSource && matchesStep && matchesDate;
    });
  }, [branchScopedBookedLeads, searchTerm, conductedFilter, projectFilter, staffFilter, sourceFilter, stepFilter, dateFilter, customYear, customStartDate, customEndDate, allStaff]);

  const filteredBookingsWithInvoice = useMemo(() => {
    return filterBookingInvoiceRecords(filteredBookings, {
      invoiceNumber: invoiceNumberFilter,
      invoiceDate: invoiceDateFilter
    });
  }, [filteredBookings, invoiceNumberFilter, invoiceDateFilter]);

  // Overall Financial Stats Summary
  const stats = useMemo(() => {
    let totalAgreementVal = 0;
    let registeredCount = 0;
    let loanSanctionedCount = 0;
    let totalLoanSanctionedVal = 0;
    let brokerageReceivedCount = 0;
    let totalBrokerageCollectedVal = 0;
    let conductedCount = 0;

    branchScopedBookedLeads.forEach(l => {
      if (isCancelledBookingRecord(l)) return;
      if (l.bookingConducted === true || l.bookingStatus === 'Conducted' || Boolean(l.bookingConductedAt) || Boolean(l.bookedAt)) {
        conductedCount++;
      }
      // Agreement Value Parse
      const aVal = resolveOfficialAgreementValue(l);
      if (aVal > 0) totalAgreementVal += aVal;
      // Step 2: Loan
      if (l.loanStatus === 'Sanctioned' || l.loanStatus === 'Disbursed') {
        loanSanctionedCount++;
        if (l.loanAmount) {
          const lNum = parseFloat(String(l.loanAmount).replace(/[^0-9.]/g, ''));
          if (!isNaN(lNum)) totalLoanSanctionedVal += lNum;
        }
      }
      // Step 3: Agreement
      if (l.agreementStatus === 'Registered' || l.agreementStatus === 'Signed') {
        registeredCount++;
      }
      // Step 4: Brokerage
      if (l.brokerageStatus === 'Partially Received' || l.brokerageStatus === 'Fully Received') {
        brokerageReceivedCount++;
        if (l.brokerageReceivedAmount) {
          const bNum = parseFloat(String(l.brokerageReceivedAmount).replace(/[^0-9.]/g, ''));
          if (!isNaN(bNum)) totalBrokerageCollectedVal += bNum;
        }
      }
    });

    return {
      totalBookings: branchScopedBookedLeads.length,
      conductedCount,
      totalAgreementVal,
      registeredCount,
      loanSanctionedCount,
      totalLoanSanctionedVal,
      brokerageReceivedCount,
      totalBrokerageCollectedVal
    };
  }, [branchScopedBookedLeads]);

  // Export CSV Handler
  const handleExportCSV = () => {
    const headers = [
      'Customer Name', 'Phone', 'Email', 'Project Name', 'Unit Type', 'Unit No', 'Booking Stage', 'Carpet Area', 'Other Charges / Things',
      'Agreement Value (Property Cost)', 'All-Inclusive Value (Reference)', 'Token Amount', 'Booking Submitted Date', 'Submitted By', 'Booking Approved Date', 'Approved By', 'Approval Turnaround',
      'Loan Status', 'Bank Name', 'Loan Sanction Amount',
      'Agreement Status', 'Agreement Reg No', 'Brokerage Status',
      'Invoice Number', 'Invoice Date',
      'Channel Partner', 'Brokerage Received Amount', 'Assigned Executive'
    ];
    const rows = filteredBookingsWithInvoice.map(l => {
      const timeline = getBookingTimelineSummary(l);
      return [
        l.bookingCustomerName || l.name,
        l.phone,
        l.email || '',
        l.projectInterested,
        l.unitType || l.propertyType || '',
        l.unitNumber || '',
        resolveLeadBookingStage(l),
        l.carpetAreaSqft || (l as any).carpetArea || '',
        l.otherCharges || (l as any).otherThings || '',
        (() => {
          const num = resolveOfficialAgreementValue(l);
          return num > 0 ? formatINR(num) : '';
        })(),
        extractAllInclusiveValueDisplay(l) || '—',
        formatBookingTokenDisplay(l),
        timeline.submittedAt ? formatDate(timeline.submittedAt) : (l.createdDate ? formatDate(l.createdDate) : ''),
        l.bookingApprovalRequestedBy || l.assignedTo || 'Unassigned',
        timeline.approvedAt ? formatDate(timeline.approvedAt) : (l.bookingApprovalStatus || 'Pending Approval'),
        l.bookingApprovedBy || (timeline.approvedAt ? 'Sandeep Sharma' : '—'),
        timeline.turnaroundLabel,
        l.loanStatus || 'Self Funded',
        l.bankName || 'N/A',
        l.loanAmount ? formatINR(l.loanAmount) : 'N/A',
        l.agreementStatus || 'Pending',
        l.agreementNumber || 'N/A',
        l.brokerageStatus || 'Pending',
        l.invoiceNumber || 'Not Issued',
        l.invoiceDate || 'N/A',
        l.channelPartnerName || 'Direct',
        l.brokerageReceivedAmount ? formatINR(l.brokerageReceivedAmount) : 'N/A',
        l.assignedTo || 'Unassigned'
      ];
    });
    exportDataToCSV('booking_milestones_details_report', headers, rows);
  };

  return (
    <div className="space-y-6 font-sans text-slate-800 animate-in fade-in duration-200">

      {/* MINIMAL PAGE HEADER */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-600" />
          <h1 className="text-sm font-black text-slate-900">Bookings Details &amp; Lifecycle Tracker</h1>
        </div>
        {canExportLeads(currentUser) && (
          <button
            onClick={handleExportCSV}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Bookings CSV
          </button>
        )}
      </div>

      {/* FILTER & CONTROL BAR */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">

          {/* Search Box */}
          <div className="relative w-full sm:w-52">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
            <input
              type="text"
              placeholder="Search buyer, unit, invoice #, CP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs rounded-2xl bg-slate-50 border border-slate-200 pl-9 pr-3 py-2 text-slate-800 font-bold focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Invoice Number Filter */}
          <div className="relative w-full sm:w-40">
            <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 text-indigo-500 w-3.5 h-3.5" />
            <input
              type="text"
              placeholder="Invoice No..."
              aria-label="Filter by Invoice Number"
              value={invoiceNumberFilter}
              onChange={(e) => setInvoiceNumberFilter(e.target.value)}
              className="w-full text-xs rounded-2xl bg-slate-50 border border-slate-200 pl-9 pr-3 py-2 text-slate-800 font-mono font-bold focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Invoice Issue Date Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-2.5 py-1.5 w-full sm:w-auto">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="text-[10px] font-bold text-slate-500 uppercase whitespace-nowrap">Inv Date:</span>
            <input
              type="date"
              aria-label="Filter by Invoice Date"
              value={invoiceDateFilter}
              onChange={(e) => setInvoiceDateFilter(e.target.value)}
              className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            />
            {invoiceDateFilter && (
              <button
                type="button"
                onClick={() => setInvoiceDateFilter('')}
                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                title="Clear invoice date"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Branch Filter (All Branches enabled for Accountant & Admin; locked to own branch for Branch Heads & staff) */}
          <select
            aria-label="Filter Booking Details by Branch"
            value={hasAllBranchBookingAccess ? branchFilter : userAssignedBranch}
            disabled={!hasAllBranchBookingAccess}
            onChange={(e) => {
              if (!hasAllBranchBookingAccess) return;
              setBranchFilter(e.target.value);
              setStaffFilter('All');
            }}
            className={`w-full sm:w-auto text-xs border rounded-2xl p-2 font-extrabold focus:outline-none transition-all ${!hasAllBranchBookingAccess ? 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-700' : 'cursor-pointer'} ${branchFilter !== 'All' && hasAllBranchBookingAccess
                ? 'bg-indigo-50 border-indigo-400 text-indigo-950 ring-2 ring-indigo-500/20'
                : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
          >
            {hasAllBranchBookingAccess ? (
              <>
                <option value="All">🏢 All Branches ({bookedLeads.length})</option>
                {branchOptions.map(br => (
                  <option key={br.name} value={br.name}>
                    📍 {br.name} Branch ({br.count})
                  </option>
                ))}
              </>
            ) : (
              <option value={userAssignedBranch}>📍 {userAssignedBranch} Branch ({bookedLeads.length})</option>
            )}
          </select>

          {/* Conducted Filter */}
          <select
            value={conductedFilter}
            onChange={(e) => setConductedFilter(e.target.value as any)}
            className={`w-full sm:w-auto text-xs border rounded-2xl p-2 font-extrabold focus:outline-none cursor-pointer transition-all ${conductedFilter !== 'All'
                ? 'bg-emerald-50 border-emerald-400 text-emerald-950 ring-2 ring-emerald-500/20'
                : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
          >
            <option value="All">All Bookings ({branchScopedBookedLeads.length})</option>
            <option value="Conducted">✅ Conducted Bookings ({stats.conductedCount})</option>
            <option value="Pending">⏳ Pending Conducted</option>
          </select>

          {/* 4-Step Stage Filter */}
          <select
            value={stepFilter}
            onChange={(e) => setStepFilter(e.target.value)}
            className="w-full sm:w-auto text-xs bg-slate-50 border border-slate-200 text-slate-800 font-extrabold rounded-2xl p-2 focus:outline-none cursor-pointer"
          >
            <option value="All">All 4 Steps ({branchScopedBookedLeads.length})</option>
            <option value="step1_booked">1. Bookings Done</option>
            <option value="step2_loan_sanctioned">2. Home Loan Sanctioned</option>
            <option value="step3_agreement_done">3. Agreement Done</option>
            <option value="step4_brokerage_received">4. Brokerage Received</option>
            <option value="completed_all">🎉 Fully Completed (All 4 Steps Done)</option>
            <option value="Growmore Offer">✨ Growmore Offer</option>
            <option value="Developer Offer">🏢 Developer Offer</option>
          </select>

          {/* Searchable Project Filter Dropdown */}
          <div className="relative w-full sm:w-auto" ref={projectDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setIsProjectDropdownOpen(!isProjectDropdownOpen);
                setIsStaffDropdownOpen(false);
              }}
              className={`w-full sm:w-auto text-xs border rounded-2xl px-3 py-2 text-slate-800 font-extrabold focus:outline-none cursor-pointer flex items-center justify-between gap-2 shadow-2xs transition-all ${projectFilter !== 'All'
                  ? 'bg-emerald-50 border-emerald-400 text-emerald-950 ring-2 ring-emerald-500/20'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">{projectFilter === 'All' ? 'All Projects' : projectFilter}</span>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isProjectDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isProjectDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2 space-y-1.5 font-sans animate-in fade-in duration-150">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={projectSearchQuery}
                    onChange={(e) => setProjectSearchQuery(e.target.value)}
                    placeholder="Type to search project..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-semibold"
                  />
                </div>

                <div className="overflow-y-auto max-h-56 space-y-1 pr-1 divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setProjectFilter('All');
                      setIsProjectDropdownOpen(false);
                      setProjectSearchQuery('');
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer ${projectFilter === 'All' ? 'bg-emerald-50 text-emerald-900 font-black' : 'hover:bg-slate-50 text-slate-700 font-semibold'
                      }`}
                  >
                    <span>🏢 All Projects</span>
                    {projectFilter === 'All' && <Check className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />}
                  </button>

                  <div className="pt-1 space-y-0.5">
                    {getStoredMasterProjects()
                      .filter(p => !projectSearchQuery || p.toLowerCase().includes(projectSearchQuery.toLowerCase()))
                      .map(p => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => {
                            setProjectFilter(p);
                            setIsProjectDropdownOpen(false);
                            setProjectSearchQuery('');
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer ${projectFilter === p ? 'bg-emerald-50 text-emerald-900 font-black' : 'hover:bg-slate-50 text-slate-700 font-semibold'
                            }`}
                        >
                          <span className="truncate">{p}</span>
                          {projectFilter === p && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 stroke-[3]" />}
                        </button>
                      ))}
                    {getStoredMasterProjects().filter(p => !projectSearchQuery || p.toLowerCase().includes(projectSearchQuery.toLowerCase())).length === 0 && (
                      <p className="p-3 text-[11px] text-slate-400 font-medium text-center">No projects found</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Searchable Executive / Employee Filter Dropdown */}
          <div className="relative w-full sm:w-auto" ref={staffDropdownRef}>
            <button
              type="button"
              onClick={() => {
                setIsStaffDropdownOpen(!isStaffDropdownOpen);
                setIsProjectDropdownOpen(false);
              }}
              className={`w-full sm:w-auto text-xs border rounded-2xl px-3 py-2 text-slate-800 font-extrabold focus:outline-none cursor-pointer flex items-center justify-between gap-2 shadow-2xs transition-all ${staffFilter !== 'All'
                  ? 'bg-indigo-50 border-indigo-400 text-indigo-950 ring-2 ring-indigo-500/20'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <User className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span className="truncate">{staffFilter === 'All' ? 'All Executives' : staffFilter}</span>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isStaffDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {isStaffDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 p-2 space-y-1.5 font-sans animate-in fade-in duration-150">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    value={staffSearchQuery}
                    onChange={(e) => setStaffSearchQuery(e.target.value)}
                    placeholder="Type to search executive..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 font-semibold"
                  />
                </div>

                <div className="overflow-y-auto max-h-56 space-y-1 pr-1 divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setStaffFilter('All');
                      setIsStaffDropdownOpen(false);
                      setStaffSearchQuery('');
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer ${staffFilter === 'All' ? 'bg-indigo-50 text-indigo-900 font-black' : 'hover:bg-slate-50 text-slate-700 font-semibold'
                      }`}
                  >
                    <span>👥 All Executives</span>
                    {staffFilter === 'All' && <Check className="w-3.5 h-3.5 text-indigo-600 stroke-[3]" />}
                  </button>

                  <div className="pt-1 space-y-0.5">
                    {allStaff
                      .filter(s => {
                        if (hasAllBranchBookingAccess) return true;
                        if (isBookingBranchHeadUser(currentUser)) {
                          return getUserBookingBranch(s, allStaff).toLowerCase() === userAssignedBranch.toLowerCase();
                        }
                        return s.id === currentUser.id || (s.name || '').toLowerCase() === (currentUser.name || '').toLowerCase();
                      })
                      .filter(s =>
                        !staffSearchQuery ||
                        s.name.toLowerCase().includes(staffSearchQuery.toLowerCase()) ||
                        (s.role || '').toLowerCase().includes(staffSearchQuery.toLowerCase()) ||
                        (s.designation || '').toLowerCase().includes(staffSearchQuery.toLowerCase())
                      )
                      .map(s => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setStaffFilter(s.name);
                            setIsStaffDropdownOpen(false);
                            setStaffSearchQuery('');
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-xl text-xs flex items-center justify-between cursor-pointer ${staffFilter === s.name ? 'bg-indigo-50 text-indigo-900 font-black' : 'hover:bg-slate-50 text-slate-700 font-semibold'
                            }`}
                        >
                          <div className="truncate">
                            <p className="truncate font-bold text-slate-800">{s.name}</p>
                            <p className="text-[10px] text-slate-400 font-medium">{s.designation || s.role || 'Sales Executive'}</p>
                          </div>
                          {staffFilter === s.name && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 stroke-[3]" />}
                        </button>
                      ))}
                    {allStaff.filter(s => !staffSearchQuery || s.name.toLowerCase().includes(staffSearchQuery.toLowerCase()) || (s.role || '').toLowerCase().includes(staffSearchQuery.toLowerCase())).length === 0 && (
                      <p className="p-3 text-[11px] text-slate-400 font-medium text-center">No executives found</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Source Filter */}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className={`w-full sm:w-auto text-xs border rounded-2xl p-2 font-extrabold focus:outline-none cursor-pointer shadow-2xs transition-all ${
              sourceFilter !== 'All'
                ? 'bg-purple-50 border-purple-400 text-purple-950 ring-2 ring-purple-400/20'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <option value="All">🌐 All Sources</option>
            {getAllLeadSourceOptions([...leads, ...bookedLeads], [...configuredLeadSources, 'Direct Booking']).sort((a, b) => a.localeCompare(b)).map(src => (
              <option key={src} value={src}>{src}</option>
            ))}
          </select>

          {/* Booking Date Range Filter */}
          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full sm:w-auto text-xs bg-slate-50 border border-slate-200 text-slate-800 font-extrabold rounded-2xl p-2 focus:outline-none cursor-pointer"
            >
              <option value="All">📅 All Booking Dates</option>
              <option value="Today">⚡ Today</option>
              <option value="ThisMonth">📆 This Month</option>
              <option value="LastMonth">🗓️ Last Month</option>
              <option value="Quarterly">📊 Quarterly</option>
              <option value="Last6Months">⏳ 6 Months</option>
              <option value="ThisYear">📅 This Year ({new Date().getFullYear()})</option>
              <option value="CustomYear">📆 Select Custom Year...</option>
              <option value="CustomRange">🗓️ Custom Date Range...</option>
            </select>

            {dateFilter === 'CustomYear' && (
              <select
                value={customYear}
                onChange={(e) => setCustomYear(Number(e.target.value))}
                className="text-xs bg-emerald-50 border border-emerald-300 text-emerald-950 font-extrabold rounded-2xl p-2 focus:outline-none cursor-pointer shadow-2xs animate-in fade-in duration-150"
              >
                {[2026, 2025, 2024, 2023, 2022, 2021, 2020].map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            )}

            {dateFilter === 'CustomRange' && (
              <div className="flex items-center gap-1.5 bg-indigo-50/70 border border-indigo-200 rounded-2xl px-2.5 py-1 animate-in fade-in duration-150">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  aria-label="Start booking date"
                  className="text-xs bg-transparent text-slate-900 font-bold focus:outline-none cursor-pointer"
                />
                <span className="text-[11px] font-bold text-slate-400">to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  aria-label="End booking date"
                  className="text-xs bg-transparent text-slate-900 font-bold focus:outline-none cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Clear Filters Button (Always Visible) */}
          <button
            type="button"
            onClick={handleClearFilters}
            className={`px-3.5 py-2 text-xs font-black rounded-2xl transition-all cursor-pointer flex items-center gap-1.5 shrink-0 shadow-2xs active:scale-95 ${isAnyFilterActive
                ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 ring-2 ring-rose-400/20'
                : 'text-slate-500 bg-slate-50 hover:bg-slate-100 border border-slate-200'
              }`}
            title="Reset search and all active filters"
          >
            <RotateCcw className={`w-3.5 h-3.5 stroke-[3] ${isAnyFilterActive ? 'text-rose-600' : 'text-slate-400'}`} />
            <span>Clear Filter</span>
            {isAnyFilterActive && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
            )}
          </button>
        </div>

        {/* View Toggle Buttons */}
        <div className="flex items-center gap-1.5 self-end md:self-auto bg-slate-100 p-1 rounded-2xl border border-slate-200">
          <button
            onClick={() => setViewMode('cards')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${viewMode === 'cards' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            📋 Cards View
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${viewMode === 'table' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
          >
            📊 Table View
          </button>
        </div>
      </div>

      {/* BOOKINGS LISTING (CARDS OR TABLE) */}
      {filteredBookingsWithInvoice.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center text-xs text-slate-500 font-medium">
          No bookings match your selected filters.
        </div>
      ) : viewMode === 'cards' ? (

        /* CARD VIEW LAYOUT */
        <div className="space-y-4">
          {filteredBookingsWithInvoice.map((lead) => {
            const valNum = resolveOfficialAgreementValue(lead);
            const agreementVal = valNum > 0 ? formatINR(valNum) : 'Not specified';
            const allInclusiveRef = extractAllInclusiveValueDisplay(lead);
            const revNum = getBookingRevenue(lead);
            const expectedBrokerageNum = parseRupees(lead.brokerageAmount) || revNum;
            const brokerageRecdNum = parseRupees(lead.brokerageReceivedAmount) || 0;
            const brokerageYesNo = getBrokerageReceivedYesNo(lead);
            const timeline = getBookingTimelineSummary(lead);
            const submittedDateStr = timeline.submittedAt ? formatDate(timeline.submittedAt) : (lead.createdDate || '—');
            const approvedDateStr = timeline.approvedAt ? formatDate(timeline.approvedAt) : null;

            return (
              <div
                key={lead.id}
                className="bg-white border border-slate-200/90 hover:border-emerald-500/50 transition-all rounded-3xl p-3.5 sm:p-5 shadow-xs space-y-4 relative"
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-sm shrink-0">
                      🏢
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 truncate">
                          {lead.bookingCustomerName || lead.name}
                        </h3>
                        <span 
                          className="font-mono text-[#6b52d1] bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0"
                          title={getBookingAdminTooltip(lead)}
                        >
                          {formatBookingId(lead)}
                        </span>
                        <span 
                          className="font-mono text-cyan-700 bg-cyan-50 border border-cyan-200/80 px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0"
                          title={getLeadAdminTooltip(lead)}
                        >
                          {formatLeadId(lead)}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-extrabold text-[9px] sm:text-[10px] uppercase shrink-0">
                          {lead.projectInterested}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full font-extrabold text-[9px] sm:text-[10px] uppercase shrink-0 ${
                          isBookingOfferStage(resolveLeadBookingStage(lead))
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-teal-50 text-teal-800 border border-teal-200'
                        }`}>
                          🎯 {resolveLeadBookingStage(lead)}
                        </span>
                        {(lead.bookingConducted === true || lead.bookingStatus === 'Conducted' || Boolean(lead.bookingConductedAt) || Boolean(lead.bookedAt)) && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[9px] sm:text-[10px] flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Conducted {lead.bookingConductedAt ? formatDate(lead.bookingConductedAt) : ''}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-500 font-medium mt-0.5 flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-0.5">
                        <span className="whitespace-nowrap">📞 {lead.phone}</span>
                        {lead.email && <span className="truncate">✉️ {lead.email}</span>}
                        <span className="whitespace-nowrap">👤 Exec: <strong>{lead.assignedTo || 'Unassigned'}</strong></span>
                        <span className="px-2 py-0.2 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-bold text-[10px]">
                          📍 {resolveAccountantBookingBranch(lead, allStaff)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                    <div className="text-left sm:text-right">
                      <span className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                        AGREEMENT VALUE (COST)
                      </span>
                      <span className="text-xs sm:text-sm font-black text-emerald-700">
                        {agreementVal}
                      </span>
                      {allInclusiveRef && (
                        <span className="block text-[9.5px] text-slate-500 font-medium">
                          All-Incl. (Ref): {allInclusiveRef}
                        </span>
                      )}
                    </div>
                    <div className="text-left sm:text-right border-l border-slate-200 pl-3">
                      <span className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                        REVENUE / BROKERAGE
                      </span>
                      <span className="text-xs sm:text-sm font-black text-indigo-700">
                        {expectedBrokerageNum > 0 ? formatINR(expectedBrokerageNum) : '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
                      {(isAccountant ? !isCancelledBookingRecord(lead) : canUserEditBookingForm(currentUser, lead, allStaff)) ? (
                        <button
                          onClick={() => handleOpenUpdateModal(lead)}
                          className="px-3 py-1.5 sm:px-3.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl shadow-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> {isAccountant ? 'Update Brokerage Status' : 'Update Milestone'}
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-2xl bg-slate-100 text-slate-500 border border-slate-200 font-bold text-xs">
                          {isCancelledBookingRecord(lead) ? 'View Only (Cancelled)' : 'View Only'}
                        </span>
                      )}
                      {canUserEditBookingForm(currentUser, lead, allStaff) && lead.bookingApprovalStatus !== 'Cancelled' && (lead.status as string) !== 'Booking Cancelled' && (
                        <button
                          onClick={() => handleOpenCancelModal(lead)}
                          className="px-2.5 py-1.5 sm:px-3 sm:py-2 bg-slate-800 hover:bg-slate-900 text-white font-extrabold text-xs rounded-2xl shadow-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel Booking
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Cancelled Booking Banner */}
                {(lead.bookingApprovalStatus === 'Cancelled' || (lead.status as string) === 'Booking Cancelled') && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium flex items-center justify-between gap-3">
                    <div>
                      <span className="font-extrabold text-rose-700 block">🚫 Booking Cancelled</span>
                      {lead.cancellationReason && (
                        <span className="text-[11px] text-rose-800">Reason: <strong>{lead.cancellationReason}</strong></span>
                      )}
                      {lead.refundStatus && (
                        <span className="text-[11px] text-slate-500 block">Refund Status: {lead.refundStatus}</span>
                      )}
                    </div>
                  </div>
                )}

                {/* Sandeep Sharma Admin Permission Request Banner */}
                {lead.bookingApprovalStatus === 'Pending Approval' && (
                  <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-200">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping shrink-0" />
                      <span>
                        🚨 <strong>Permission Request for Admin Sandeep Sharma:</strong> Booking submitted by <strong>{(() => {
                          const reqBy = lead.bookingApprovalRequestedBy?.trim();
                          if (reqBy && reqBy !== 'Staff Member' && reqBy !== 'Staff' && reqBy !== 'Unassigned') return reqBy;
                          const assigned = lead.assignedTo?.trim();
                          if (assigned && assigned !== 'Staff Member' && assigned !== 'Staff' && assigned !== 'Unassigned') return assigned;
                          return currentUser?.name || 'Sandeep Sharma';
                        })()}</strong>. Waiting for Admin Permission & Approval to confirm deal.
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isOwnerSandeep ? (
                        <button
                          onClick={() => {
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
                              ...approvalPatch,
                              changeLogs: [{
                                id: `log_approved_${Date.now()}`,
                                timestamp: nowStr,
                                user: currentUser.name,
                                role: currentUser.role,
                                action: 'Booking Approved & Confirmed by Admin',
                                details: `Booking for ${lead.bookingCustomerName || lead.name} accepted & confirmed by ${currentUser.name} Admin on ${nowStr}.`
                              }, ...(lead.changeLogs || [])]
                            };
                            onUpdateLead(updatedLead);
                            alert(`🎉 Booking Confirmed by ${currentUser.name} Admin!`);
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs cursor-pointer transition-all"
                        >
                          ✅ Accept & Confirm
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 bg-amber-100 border border-amber-300 text-amber-900 rounded-lg text-[11px] font-bold">
                          ⏳ Waiting for Sandeep Sharma's Approval
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* 4-STEP PIPELINE TRACKER GRID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">

                  {/* Step 1 Box: Deal Closed */}
                  <div className={`p-3.5 rounded-2xl border space-y-1 ${lead.bookingApprovalStatus === 'Pending Approval' ? 'bg-amber-50/90 border-amber-300' : 'bg-emerald-50/70 border-emerald-200/90'}`}>
                    <div className="flex justify-between items-center">
                      <span className={`text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${lead.bookingApprovalStatus === 'Pending Approval' ? 'text-amber-900' : 'text-emerald-900'}`}>
                        <CheckCircle2 className={`w-3.5 h-3.5 ${lead.bookingApprovalStatus === 'Pending Approval' ? 'text-amber-600' : 'text-emerald-600'}`} /> 1. BOOKINGS DONE
                      </span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${lead.bookingApprovalStatus === 'Pending Approval' ? 'bg-amber-200 text-amber-900 animate-pulse' : 'bg-emerald-200/80 text-emerald-900'}`}>
                        {lead.bookingApprovalStatus === 'Pending Approval' ? 'PENDING ADMIN PERMISSION' : 'CONFIRMED'}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 mt-1">
                      {lead.unitType || 'Flat'} {lead.unitNumber ? `· Unit ${lead.unitNumber}` : ''} {lead.buildingName ? `(${lead.buildingName})` : ''}
                    </p>
                    {(lead.carpetAreaSqft || (lead as any).carpetArea || lead.otherCharges || (lead as any).otherThings || extractBookingTokenAmount(lead)) && (
                      <p className="text-[10px] font-semibold text-slate-600">
                        {(lead.carpetAreaSqft || (lead as any).carpetArea) && (
                          <>Carpet: <span className="font-mono font-bold text-slate-800">{lead.carpetAreaSqft || (lead as any).carpetArea}</span>{' · '}</>
                        )}
                        {(lead.otherCharges || (lead as any).otherThings) && (
                          <>Other Charges: <span className="font-bold text-slate-800">{lead.otherCharges || (lead as any).otherThings}</span>{' · '}</>
                        )}
                        Token: <span className="font-mono font-bold text-emerald-700">{formatBookingTokenDisplay(lead)}</span>
                      </p>
                    )}
                    <div className="space-y-0.5 pt-1 text-[10px] font-mono">
                      <p className="text-slate-600">
                        <span className="font-sans font-bold text-slate-500 uppercase text-[9px] mr-1">Submitted:</span>
                        <span className="font-bold text-slate-800">{submittedDateStr}</span>
                      </p>
                      <p className={approvedDateStr ? 'text-emerald-700' : 'text-amber-700'}>
                        <span className="font-sans font-bold text-slate-500 uppercase text-[9px] mr-1">Approved:</span>
                        <span className="font-bold">{approvedDateStr || (lead.bookingApprovalStatus === 'Cancelled' || (lead.status as string) === 'Booking Cancelled' ? 'Cancelled' : 'Pending Admin')}</span>
                      </p>
                      <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-sans font-extrabold ${
                        timeline.isDelayedAdminSide
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : approvedDateStr
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {timeline.turnaroundLabel}
                      </span>
                    </div>
                  </div>

                  {/* Step 2 Box: Loan Status */}
                  <div className={`p-3.5 rounded-2xl border space-y-1 ${lead.loanStatus === 'Sanctioned' || lead.loanStatus === 'Disbursed' ? 'bg-blue-50/70 border-blue-200/90' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
                        <Landmark className="w-3.5 h-3.5 text-blue-600" /> 2. HOME LOAN SANCTIONED
                      </span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${lead.loanStatus === 'Disbursed' || lead.loanStatus === 'Sanctioned' ? 'bg-blue-200 text-blue-900' : lead.loanStatus === 'Self Funded' ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-700'}`}>
                        {lead.loanStatus || 'Self Funded'}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 mt-1">
                      Bank: {lead.bankName || 'Self Funded / N/A'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium">
                      Sanctioned: {lead.loanAmount ? formatINR(lead.loanAmount) : 'N/A'}
                    </p>
                  </div>

                  {/* Step 3 Box: Agreement Registration */}
                  <div className={`p-3.5 rounded-2xl border space-y-1 ${lead.agreementStatus === 'Registered' || lead.agreementStatus === 'Signed' ? 'bg-teal-50/70 border-teal-200/90' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
                        <FileCheck className="w-3.5 h-3.5 text-teal-600" /> 3. AGREEMENT DONE
                      </span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${lead.agreementStatus === 'Registered' || lead.agreementStatus === 'Signed' ? 'bg-teal-200 text-teal-900' : 'bg-amber-100 text-amber-800'}`}>
                        {lead.agreementStatus || 'Pending'}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 mt-1">
                      Reg #: {lead.agreementNumber || 'Not entered yet'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-medium">
                      Reg Date: {lead.agreementDate || 'Pending'}
                    </p>
                  </div>

                  {/* Step 4 Box: Brokerage & Revenue */}
                  <div className={`p-3.5 rounded-2xl border space-y-1 ${lead.brokerageStatus === 'Fully Received' || lead.brokerageStatus === 'Partially Received' ? 'bg-purple-50/70 border-purple-200/90' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex justify-between items-center gap-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1">
                        <DollarSign className="w-3.5 h-3.5 text-purple-600" /> 4. BROKERAGE &amp; REVENUE
                      </span>
                      <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${lead.brokerageStatus === 'Fully Received' ? 'bg-purple-200 text-purple-900' : lead.brokerageStatus === 'Partially Received' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700'}`}>
                        {lead.brokerageStatus || 'Pending'}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-indigo-800 mt-1">
                      Rev / Brokerage: {expectedBrokerageNum > 0 ? formatINR(expectedBrokerageNum) : '—'}
                      {lead.brokeragePercent ? ` (${lead.brokeragePercent}%)` : ''}
                    </p>
                    <p className="text-[10px] text-purple-700 font-bold flex items-center justify-between gap-1">
                      <span>Received: {brokerageRecdNum > 0 ? formatINR(brokerageRecdNum) : '₹0'}</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-black ${brokerageYesNo === 'Yes' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        Recd: {brokerageYesNo}
                      </span>
                    </p>
                    {lead.invoiceNumber && (
                      <p className="text-[10px] font-mono font-bold text-indigo-700">
                        Inv #{lead.invoiceNumber}{lead.invoiceDate ? ` (${formatDateOnly(lead.invoiceDate)})` : ''}
                      </p>
                    )}
                  </div>

                </div>

              </div>
            );
          })}
        </div>
      ) : (

        /* SPREADSHEET TABLE VIEW LAYOUT */
        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="p-4 min-w-[120px]">BOOKING ID</th>
                  <th className="p-4 min-w-[160px]">BUYER NAME</th>
                  <th className="p-4 min-w-[140px]">PROJECT & UNIT</th>
                  <th className="p-4 min-w-[130px]">AGREEMENT VAL</th>
                  <th className="p-4 min-w-[140px]">REVENUE / BROKERAGE</th>
                  <th className="p-4 min-w-[195px]">SUBMITTED &amp; APPROVED DATES</th>
                  <th className="p-4 min-w-[130px]">STATUS / CONDUCTED</th>
                  <th className="p-4 min-w-[140px]">2. HOME LOAN SANCTIONED</th>
                  <th className="p-4 min-w-[140px]">3. AGREEMENT DONE</th>
                  <th className="p-4 min-w-[160px]">4. BROKERAGE RECEIVED</th>
                  <th className="p-4 text-right min-w-[90px]">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredBookingsWithInvoice.map((lead, idx) => (
                  <tr key={lead.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-4 whitespace-nowrap">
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
                    <td className="p-4">
                      <strong className="text-slate-900 block font-bold">{lead.bookingCustomerName || lead.name}</strong>
                      <span className="text-[10px] text-slate-400 font-mono block">{lead.phone}</span>
                    </td>
                    <td className="p-4">
                      <span className="text-slate-900 font-bold block">{lead.projectInterested}</span>
                      <span className="text-[10px] text-slate-500 block">{lead.unitType || 'Flat'} {lead.unitNumber ? `#${lead.unitNumber}` : ''}</span>
                      <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[9.5px] font-bold">
                        {resolveLeadBookingStage(lead)}
                      </span>
                      {(lead.carpetAreaSqft || (lead as any).carpetArea || lead.otherCharges || (lead as any).otherThings) && (
                        <span className="text-[10px] text-slate-500 block">
                          Carpet: {lead.carpetAreaSqft || (lead as any).carpetArea || '—'} · Other: {lead.otherCharges || (lead as any).otherThings || '—'}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-bold text-emerald-700 font-mono">
                      <div>
                        {(() => {
                          const valNum = resolveOfficialAgreementValue(lead);
                          return valNum > 0 ? formatINR(valNum) : '-';
                        })()}
                      </div>
                      {extractAllInclusiveValueDisplay(lead) && (
                        <span className="block text-[10px] font-sans font-semibold text-slate-500 mt-0.5">
                          All-Incl. (Ref): {extractAllInclusiveValueDisplay(lead)}
                        </span>
                      )}
                      {extractBookingTokenAmount(lead) && (
                        <span className="block text-[10px] font-bold text-slate-500 mt-0.5">
                          Token: {formatBookingTokenDisplay(lead)}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-bold text-indigo-700 font-mono">
                      {(() => {
                        const revVal = parseRupees(lead.brokerageAmount) || getBookingRevenue(lead);
                        return (
                          <div>
                            <span>{revVal > 0 ? formatINR(revVal) : '—'}</span>
                            {lead.brokeragePercent && (
                              <span className="block text-[10px] text-slate-500 font-sans">{lead.brokeragePercent}%</span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      {(() => {
                        const timeline = getBookingTimelineSummary(lead);
                        const subStr = timeline.submittedAt ? formatDate(timeline.submittedAt) : (lead.createdDate || '—');
                        const appStr = timeline.approvedAt ? formatDate(timeline.approvedAt) : null;
                        return (
                          <div className="space-y-0.5 text-[10.5px]">
                            <div>
                              <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Submitted:</span>
                              <span className="font-mono font-bold text-slate-800">{subStr}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 font-bold uppercase text-[9px] mr-1">Approved:</span>
                              <span className={`font-mono font-bold ${appStr ? 'text-emerald-700' : 'text-amber-700'}`}>
                                {appStr || 'Pending Admin'}
                              </span>
                            </div>
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              timeline.isDelayedAdminSide
                                ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                : appStr
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}>
                              {timeline.turnaroundLabel}
                            </span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="p-4">
                      {(lead.bookingConducted === true || lead.bookingStatus === 'Conducted' || Boolean(lead.bookingConductedAt) || Boolean(lead.bookedAt)) ? (
                        <div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Conducted
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                            {lead.bookingConductedAt ? formatDateOnly(lead.bookingConductedAt) : lead.bookedAt ? formatDateOnly(lead.bookedAt) : 'Recorded'}
                          </span>
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lead.loanStatus === 'Sanctioned' || lead.loanStatus === 'Disbursed' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'}`}>
                        {lead.loanStatus || 'Self Funded'}
                      </span>
                      {lead.bankName && <span className="text-[10px] text-slate-500 block mt-0.5">{lead.bankName}</span>}
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lead.agreementStatus === 'Registered' || lead.agreementStatus === 'Signed' ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-700'}`}>
                        {lead.agreementStatus || 'Pending'}
                      </span>
                      {lead.agreementNumber && <span className="text-[10px] text-slate-400 block mt-0.5">#{lead.agreementNumber}</span>}
                    </td>
                    <td className="p-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${lead.brokerageStatus === 'Fully Received' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'}`}>
                        {lead.brokerageStatus || 'Pending'}
                      </span>
                      <span className={`ml-1 px-1.5 py-0.5 rounded text-[9.5px] font-black ${getBrokerageReceivedYesNo(lead) === 'Yes' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {getBrokerageReceivedYesNo(lead)}
                      </span>
                      {lead.brokerageReceivedAmount && <span className="text-[10px] text-purple-700 font-bold block mt-0.5">Recd: {formatINR(lead.brokerageReceivedAmount)}</span>}
                      {lead.invoiceNumber && (
                        <span className="text-[10px] text-indigo-700 font-mono font-bold block mt-0.5">
                          Inv #{lead.invoiceNumber}{lead.invoiceDate ? ` · ${formatDateOnly(lead.invoiceDate)}` : ''}
                        </span>
                      )}
                    </td>
                    <td className="p-4 text-right">
                      {!(isAccountant && isCancelledBookingRecord(lead)) ? (
                        <button
                          onClick={() => handleOpenUpdateModal(lead)}
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] rounded-xl cursor-pointer"
                        >
                          {isAccountant ? 'Brokerage Status' : 'Update'}
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-500 border border-slate-200 font-bold text-[10px] rounded-xl inline-block">
                          View Only
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* UPDATE 4-STEP MILESTONE MODAL */}
      {editingLead && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl space-y-4 font-sans animate-in zoom-in-95 duration-150">

            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 pb-4 border-b border-slate-100 shrink-0">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] uppercase">
                  🎉 Booking Milestone Update
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  Update 4-Step Progress for {editingLead.bookingCustomerName || editingLead.name}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Project: {editingLead.projectInterested} · Unit: {editingLead.unitNumber || 'N/A'} · Agreement Value: {(() => {
                    const num = resolveOfficialAgreementValue(editingLead);
                    return num > 0 ? formatINR(num) : 'Not specified';
                  })()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMilestones} className="flex-1 overflow-y-auto px-6 space-y-5 text-xs pb-4">

              {isAccountant && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-bold text-xs">
                  Accountant Permission Mode: You can only update <strong>Brokerage Received (Yes/No)</strong>. All other booking details, brokerage amount, revenue, loan, agreement, and invoice fields are strictly read-only.
                </div>
              )}

              {/* STEP 1 SUMMARY */}
              <div className="bg-emerald-50/60 p-3.5 rounded-2xl border border-emerald-200/80 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">
                    STEP 1 · DEAL CLOSED & BOOKING CONFIRMED
                  </span>
                  <p className="text-xs font-bold text-slate-800 mt-0.5">
                    Buyer: {editingLead.bookingCustomerName || editingLead.name} ({editingLead.phone})
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-extrabold text-xs">
                  ✅ Confirmed
                </span>
              </div>

              {/* STEP 2: HOME LOAN SANCTION */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-blue-600" /> STEP 2: HOME LOAN & SANCTION
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      LOAN STATUS
                    </label>
                    <select
                      value={updateLoanStatus}
                      disabled={isAccountant}
                      onChange={(e) => setUpdateLoanStatus(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      <option value="Self Funded">Self Funded</option>
                      <option value="Applied">Applied</option>
                      <option value="Sanctioned">Sanctioned</option>
                      <option value="Disbursed">Disbursed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BANK NAME
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. HDFC / SBI / ICICI"
                      value={updateBankName}
                      onChange={(e) => setUpdateBankName(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      SANCTIONED LOAN (₹)
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. 35,00,000"
                      value={updateLoanAmount}
                      onChange={(e) => setUpdateLoanAmount(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 3: AGREEMENT REGISTRATION */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-teal-600" /> STEP 3: AGREEMENT REGISTRATION
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      AGREEMENT STATUS
                    </label>
                    <select
                      value={updateAgreementStatus}
                      disabled={isAccountant}
                      onChange={(e) => setUpdateAgreementStatus(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Drafted">Drafted</option>
                      <option value="Registered">Registered</option>
                      <option value="Signed">Signed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      REGISTRATION DATE
                    </label>
                    <input
                      type="date"
                      disabled={isAccountant}
                      value={updateAgreementDate}
                      onChange={(e) => setUpdateAgreementDate(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      REGISTRATION NO. / DOC #
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. REG/2026/9842"
                      value={updateAgreementNumber}
                      onChange={(e) => setUpdateAgreementNumber(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* STEP 4: BROKERAGE & CP PAYOUT */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-purple-600" /> STEP 4: BROKERAGE, REVENUE &amp; CP PAYOUT
                </h4>

                {/* Read-only / Editable Revenue & Brokerage Breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-indigo-700 uppercase tracking-widest mb-1">
                      BOOKING REVENUE (₹)
                    </label>
                    <div className="w-full bg-indigo-50/70 border border-indigo-200 rounded-xl p-2 text-xs font-mono font-black text-indigo-900">
                      {(() => {
                        const revVal = getBookingRevenue(editingLead);
                        return revVal > 0 ? formatINR(revVal) : '—';
                      })()}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BROKERAGE AMOUNT (₹)
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. 90,000"
                      value={updateBrokerageAmount}
                      onChange={(e) => setUpdateBrokerageAmount(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BROKERAGE % (OF AGREEMENT VALUE)
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. 2"
                      value={updateBrokeragePercent}
                      onChange={(e) => {
                        const nextPct = e.target.value;
                        setUpdateBrokeragePercent(nextPct);
                        const autoBrok = computeRevenueFromAgreementValue(editingLead, nextPct);
                        if (autoBrok > 0) {
                          setUpdateBrokerageAmount(String(autoBrok));
                        }
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold font-mono text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BROKERAGE RECEIVED (YES / NO)
                    </label>
                    <select
                      value={updateBrokerageReceivedYesNo}
                      disabled={!canEditBrokerageStatus}
                      onChange={(e) => {
                        if (!canEditBrokerageStatus) return;
                        const val = e.target.value as 'Yes' | 'No';
                        setUpdateBrokerageReceivedYesNo(val);
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      <option value="No">No (Pending)</option>
                      <option value="Yes">Yes (Received)</option>
                    </select>
                    {!canEditBrokerageStatus && (
                      <span className="text-[9.5px] font-semibold text-amber-700 block mt-0.5">
                        Restricted to Accountant role only
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      BROKERAGE STATUS
                    </label>
                    <select
                      value={updateBrokerageStatus}
                      disabled={isAccountant}
                      onChange={(e) => setUpdateBrokerageStatus(e.target.value as any)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Invoice Raised">Invoice Raised</option>
                      <option value="Partially Received">Partially Received</option>
                      <option value="Fully Received">Fully Received</option>
                    </select>
                  </div>



                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1">
                      RECEIVED AMOUNT (₹)
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. 75,000"
                      value={updateBrokerageReceivedAmount}
                      onChange={(e) => setUpdateBrokerageReceivedAmount(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {/* Linked Invoice Number & Invoice Issue Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                  <div>
                    <label className="block text-[10px] font-black text-indigo-700 uppercase tracking-widest mb-1">
                      UNIQUE INVOICE NUMBER
                    </label>
                    <input
                      type="text"
                      disabled={isAccountant}
                      placeholder="e.g. INV/2026/001"
                      value={updateInvoiceNumber}
                      onChange={(e) => {
                        setUpdateInvoiceNumber(e.target.value);
                        setInvoiceSaveError(null);
                      }}
                      className="w-full bg-white border border-indigo-200 rounded-xl p-2 text-xs font-mono font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-indigo-700 uppercase tracking-widest mb-1">
                      INVOICE ISSUE DATE
                    </label>
                    <input
                      type="date"
                      disabled={isAccountant}
                      value={updateInvoiceDate}
                      onChange={(e) => {
                        setUpdateInvoiceDate(e.target.value);
                        setInvoiceSaveError(null);
                      }}
                      className="w-full bg-white border border-indigo-200 rounded-xl p-2 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
                {invoiceSaveError && (
                  <p className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {invoiceSaveError}
                  </p>
                )}
              </div>

              {/* REMARKS */}
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                  UPDATE REMARKS / NOTES
                </label>
                <input
                  type="text"
                  disabled={isAccountant}
                  placeholder={isAccountant ? 'Notes locked for Accountant role' : 'Additional notes for change history...'}
                  value={updateNotes}
                  onChange={(e) => setUpdateNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 font-medium focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingLead(null)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-extrabold shadow-md shadow-emerald-600/20 cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" /> Save Milestone Changes
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ── CANCEL BOOKING REASON MODAL ── */}
      {cancellingLead && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">

            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-slate-900">
                <div className="w-9 h-9 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black tracking-tight">Cancel Property Booking</h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Customer: <strong className="text-slate-800">{cancellingLead.bookingCustomerName || cancellingLead.name}</strong> ({cancellingLead.projectInterested})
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

            <form onSubmit={handleConfirmCancellation} className="space-y-4 font-sans">

              {/* Select Reason */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  SELECT CANCELLATION REASON *
                </label>
                <select
                  value={cancellationReason}
                  onChange={(e) => setCancellationReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-rose-500"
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
                    placeholder="Enter reason for booking cancellation..."
                    value={customCancellationReason}
                    onChange={(e) => setCustomCancellationReason(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 focus:outline-none focus:border-rose-500"
                  />
                </div>
              )}

              {/* Refund Status */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  REFUND / TOKEN STATUS
                </label>
                <select
                  value={refundStatus}
                  onChange={(e) => setRefundStatus(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 bg-slate-50 focus:outline-none focus:border-rose-500"
                >
                  <option value="Full Refund">Full Token Refund Processed</option>
                  <option value="Partial Refund / Token Deducted">Partial Refund (Cancellation Fee Deducted)</option>
                  <option value="No Refund">Non-Refundable Token Forfeited</option>
                  <option value="Pending">Refund Processing Pending</option>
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

    </div>
  );
}
