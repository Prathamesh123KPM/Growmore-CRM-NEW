import React, { useState, useMemo } from 'react';
import {
  BookOpen, Users, CreditCard, FileText, Receipt, Folder,
  FileCheck, Landmark, Home, XCircle, RefreshCcw, BarChart3,
  Search, Download, Filter, Plus, MoreHorizontal, ChevronRight,
  CheckCircle2, Clock, AlertCircle, TrendingUp, DollarSign,
  Calendar, ArrowRight, Eye, Edit3, Printer, Phone,
} from 'lucide-react';
import { Badge, getBookingStatusVariant } from './shared/Badge';
import { EmptyState } from './shared/EmptyState';
import { exportDataToCSV } from '../utils/exportUtils';
import { formatINR, formatINRCompact, formatDate, formatDateOnly, formatBookingId, getBookingAdminTooltip } from '../utils/formatUtils';

// ── Types ──────────────────────────────────────────────────────────────────────
type PostSalesTab =
  | 'dashboard' | 'bookings' | 'customers' | 'payment-schedules'
  | 'demand-letters' | 'receipts' | 'documents' | 'agreements'
  | 'loan-status' | 'possession' | 'cancellations' | 'refunds' | 'reports';

interface BookingRecord {
  id: string;
  bookingNo: string;
  customerName: string;
  phone: string;
  email: string;
  project: string;
  unit: string;
  unitType: string;
  floor: number;
  area: string;
  totalPrice: number;
  bookingAmount: number;
  balance: number;
  paymentPlan: string;
  status: 'Pending Admin Approval' | 'Active' | 'Agreement Pending' | 'Agreement Done' | 'Possession Ready' | 'Possession Done' | 'Cancelled';
  bookingDate: string;
  expectedPossession: string;
  salesExec: string;
  paidPercent: number;
}

// ── Mock Data ──────────────────────────────────────────────────────────────────
const MOCK_BOOKINGS: BookingRecord[] = [
  { id: 'b7', bookingNo: 'BK-0048', customerName: 'Rohan Mehta', phone: '+91 91582 56144', email: 'rohan.mehta@gmail.com', project: 'Mahadev Complex', unit: 'A-204', unitType: '2 BHK', floor: 2, area: '950 sq.ft', totalPrice: 4750000, bookingAmount: 500000, balance: 4250000, paymentPlan: 'Construction Linked Plan', status: 'Pending Admin Approval', bookingDate: '2026-07-27', expectedPossession: '2028-12-31', salesExec: 'Nilesh Bhagat', paidPercent: 10 },
  { id: 'b8', bookingNo: 'BK-0049', customerName: 'Sneha Kulkarni', phone: '+91 98445 12099', email: 'sneha.k@gmail.com', project: 'Shree Saphale City', unit: 'B-105', unitType: '1 BHK', floor: 1, area: '620 sq.ft', totalPrice: 3200000, bookingAmount: 350000, balance: 2850000, paymentPlan: 'Down Payment Plan', status: 'Pending Admin Approval', bookingDate: '2026-07-26', expectedPossession: '2027-11-30', salesExec: 'Nitu Rajbhar', paidPercent: 11 },
  { id: 'b1', bookingNo: 'BK-0041', customerName: 'Anita Kulkarni', phone: '+91 98765 11223', email: 'anita@email.com', project: 'Boisar Township', unit: 'A-301', unitType: '2 BHK', floor: 3, area: '985 sq.ft', totalPrice: 4850000, bookingAmount: 500000, balance: 4350000, paymentPlan: 'Construction Linked Plan', status: 'Agreement Done', bookingDate: '2026-03-15', expectedPossession: '2028-06-30', salesExec: 'Raj Kumar', paidPercent: 35 },
  { id: 'b2', bookingNo: 'BK-0038', customerName: 'Rahul Desai', phone: '+91 87654 22334', email: 'rahul@email.com', project: 'Virar Skyrise', unit: 'B-1204', unitType: '3 BHK', floor: 12, area: '1450 sq.ft', totalPrice: 8200000, bookingAmount: 1000000, balance: 7200000, paymentPlan: 'Down Payment Plan', status: 'Active', bookingDate: '2026-05-02', expectedPossession: '2027-12-31', salesExec: 'Sneha Patel', paidPercent: 60 },
  { id: 'b3', bookingNo: 'BK-0033', customerName: 'Pooja Sharma', phone: '+91 76543 33445', email: 'pooja@email.com', project: 'Growmore Heights', unit: 'C-503', unitType: '2 BHK', floor: 5, area: '1020 sq.ft', totalPrice: 5500000, bookingAmount: 750000, balance: 4750000, paymentPlan: 'Flexi Payment Plan', status: 'Agreement Pending', bookingDate: '2026-06-10', expectedPossession: '2028-03-31', salesExec: 'Meera Singh', paidPercent: 15 },
  { id: 'b4', bookingNo: 'BK-0018', customerName: 'Vikram Joshi', phone: '+91 65432 44556', email: 'vikram@email.com', project: 'Boisar Township', unit: 'A-102', unitType: '1 BHK', floor: 1, area: '650 sq.ft', totalPrice: 3200000, bookingAmount: 320000, balance: 2880000, paymentPlan: 'Construction Linked Plan', status: 'Possession Ready', bookingDate: '2025-08-20', expectedPossession: '2026-09-30', salesExec: 'Raj Kumar', paidPercent: 95 },
  { id: 'b5', bookingNo: 'BK-0009', customerName: 'Sunita Iyer', phone: '+91 54321 55667', email: 'sunita@email.com', project: 'Palghar Residency', unit: 'D-602', unitType: '3 BHK', floor: 6, area: '1380 sq.ft', totalPrice: 7100000, bookingAmount: 900000, balance: 0, paymentPlan: 'Down Payment Plan', status: 'Possession Done', bookingDate: '2025-01-14', expectedPossession: '2026-03-31', salesExec: 'Arjun Nair', paidPercent: 100 },
  { id: 'b6', bookingNo: 'BK-0044', customerName: 'Neeraj Patel', phone: '+91 43210 66778', email: 'neeraj@email.com', project: 'Virar Skyrise', unit: 'B-804', unitType: '2 BHK', floor: 8, area: '1050 sq.ft', totalPrice: 5900000, bookingAmount: 0, balance: 5900000, paymentPlan: 'Construction Linked Plan', status: 'Cancelled', bookingDate: '2026-07-01', expectedPossession: '2028-12-31', salesExec: 'Sneha Patel', paidPercent: 0 },
];

const DEMAND_LETTERS = [
  { id: 'dl1', bookingNo: 'BK-0041', customer: 'Anita Kulkarni', project: 'Boisar Township', unit: 'A-301', milestone: 'Slab Completion - 3rd Floor', amount: 485000, issueDate: '2026-07-01', dueDate: '2026-07-15', status: 'Overdue', ageing: 8 },
  { id: 'dl2', bookingNo: 'BK-0038', customer: 'Rahul Desai', project: 'Virar Skyrise', unit: 'B-1204', milestone: '25% Construction Completion', amount: 820000, issueDate: '2026-07-10', dueDate: '2026-07-24', status: 'Pending', ageing: 0 },
  { id: 'dl3', bookingNo: 'BK-0018', customer: 'Vikram Joshi', project: 'Boisar Township', unit: 'A-102', milestone: 'Pre-Possession', amount: 160000, issueDate: '2026-07-05', dueDate: '2026-07-19', status: 'Paid', ageing: 0 },
  { id: 'dl4', bookingNo: 'BK-0033', customer: 'Pooja Sharma', project: 'Growmore Heights', unit: 'C-503', milestone: 'Booking Amount Balance', amount: 275000, issueDate: '2026-06-15', dueDate: '2026-06-30', status: 'Overdue', ageing: 23 },
];

const RECEIPTS = [
  { id: 'r1', receiptNo: 'RCP-2026-0721', customer: 'Anita Kulkarni', project: 'Boisar Township', unit: 'A-301', amount: 500000, paymentMode: 'NEFT', txnRef: 'HDFC2026071201', date: '2026-03-15', status: 'Confirmed' },
  { id: 'r2', receiptNo: 'RCP-2026-0645', customer: 'Rahul Desai', project: 'Virar Skyrise', unit: 'B-1204', amount: 1000000, paymentMode: 'Cheque', txnRef: 'CHQ00024198', date: '2026-05-02', status: 'Confirmed' },
  { id: 'r3', receiptNo: 'RCP-2026-0588', customer: 'Vikram Joshi', project: 'Boisar Township', unit: 'A-102', amount: 160000, paymentMode: 'UPI', txnRef: 'UPI202607080001', date: '2026-07-08', status: 'Confirmed' },
  { id: 'r4', receiptNo: 'RCP-2026-0742', customer: 'Pooja Sharma', project: 'Growmore Heights', unit: 'C-503', amount: 750000, paymentMode: 'RTGS', txnRef: 'RTGS2026061001', date: '2026-06-10', status: 'Confirmed' },
];

// ── SUB-NAV CONFIG ─────────────────────────────────────────────────────────────
const TABS: { key: PostSalesTab; label: string; icon: React.ReactNode; badge?: number }[] = [
  { key: 'dashboard',         label: 'Dashboard',          icon: <BarChart3 className="w-4 h-4" /> },
  { key: 'bookings',          label: 'Bookings',           icon: <BookOpen className="w-4 h-4" />,    badge: 8 },
  { key: 'customers',         label: 'Customers',          icon: <Users className="w-4 h-4" /> },
  { key: 'payment-schedules', label: 'Payment Schedules',  icon: <CreditCard className="w-4 h-4" /> },
  { key: 'documents',         label: 'Documents',          icon: <Folder className="w-4 h-4" /> },
  { key: 'agreements',        label: 'Agreements',         icon: <FileCheck className="w-4 h-4" /> },
  { key: 'loan-status',       label: 'Loan Status',        icon: <Landmark className="w-4 h-4" /> },
  { key: 'possession',        label: 'Possession',         icon: <Home className="w-4 h-4" />,        badge: 1 },
  { key: 'cancellations',     label: 'Cancellations',      icon: <XCircle className="w-4 h-4" /> },
  { key: 'refunds',           label: 'Refunds',            icon: <RefreshCcw className="w-4 h-4" /> },
  { key: 'reports',           label: 'Reports',            icon: <BarChart3 className="w-4 h-4" /> },
];

// ── Helpers ────────────────────────────────────────────────────────────────────
const fmt = (n: number) => formatINRCompact(n);
const fmtFull = (n: number) => formatINR(n);
const STATUS_COLORS: Record<string, string> = {
  'Pending Admin Approval': 'bg-amber-50 text-amber-800 border-amber-300 font-bold',
  'Active':            'bg-blue-50 text-blue-700 border-blue-200',
  'Agreement Pending': 'bg-amber-50 text-amber-700 border-amber-200',
  'Agreement Done':    'bg-cyan-50 text-cyan-700 border-cyan-200',
  'Possession Ready':  'bg-purple-50 text-purple-700 border-purple-200',
  'Possession Done':   'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Cancelled':         'bg-rose-50 text-rose-700 border-rose-200',
  'Overdue':           'bg-rose-50 text-rose-700 border-rose-200',
  'Pending':           'bg-amber-50 text-amber-700 border-amber-200',
  'Paid':              'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Confirmed':         'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10.5px] font-bold border ${STATUS_COLORS[status] ?? 'bg-slate-50 text-slate-700 border-slate-200'}`}>
      {status === 'Pending Admin Approval' && <Clock className="w-3 h-3 mr-1 text-amber-600 animate-pulse" />}
      {status}
    </span>
  );
}

function ActionBtn({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <button type="button" className="flex items-center gap-1 p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all cursor-pointer" title={label}>
      {icon}
    </button>
  );
}

// ── Sub-Page Components ────────────────────────────────────────────────────────
function DashboardTab() {
  const stats = [
    { label: 'Active Bookings', value: '5', sub: '₹31.2Cr total value', icon: <BookOpen className="w-4 h-4" />, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Pending Verifications', value: '2', sub: 'Total ₹13.05L verification', icon: <AlertCircle className="w-4 h-4" />, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Collections This Month', value: '₹41.1L', sub: '↑ 18% vs last month', icon: <DollarSign className="w-4 h-4" />, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Possession Ready', value: '1', sub: 'Vikram Joshi — A-102', icon: <Home className="w-4 h-4" />, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  const milestoneAgeing = [
    { bucket: '0–7 days', count: 1, amount: 820000, color: 'bg-emerald-400' },
    { bucket: '8–15 days', count: 1, amount: 485000, color: 'bg-amber-400' },
    { bucket: '16–30 days', count: 1, amount: 275000, color: 'bg-rose-400' },
    { bucket: '30+ days', count: 0, amount: 0, color: 'bg-rose-600' },
  ];

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${s.bg} ${s.color} mb-3`}>{s.icon}</div>
            <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
            <p className="text-xs font-semibold text-slate-700 mt-0.5">{s.label}</p>
            <p className="text-[10.5px] text-slate-400 mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Milestone Payment Ageing */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Milestone Payment Ageing Report</h3>
          <div className="space-y-3">
            {milestoneAgeing.map(row => (
              <div key={row.bucket} className="flex items-center gap-3">
                <span className="text-xs text-slate-500 w-20 shrink-0">{row.bucket}</span>
                <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className={`h-2 rounded-full ${row.color}`} style={{ width: `${row.count > 0 ? Math.max(15, (row.amount / 900000) * 100) : 0}%` }} />
                </div>
                <span className="text-xs font-bold text-slate-700 w-20 text-right">{fmt(row.amount)}</span>
                <span className="text-[10px] text-slate-400 w-12 text-right">{row.count} unit{row.count !== 1 ? 's' : ''}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Today's Agenda */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Today's Post-Sales Agenda</h3>
          <div className="space-y-3">
            {[
              { time: '10:00 AM', action: 'Follow up: Anita Kulkarni — Milestone Payment BK-2026-0041', urgent: true },
              { time: '11:30 AM', action: 'Agreement signing: Pooja Sharma — Growmore Heights C-503', urgent: false },
              { time: '2:00 PM', action: 'Possession handover: Vikram Joshi — Boisar Township A-102', urgent: false },
              { time: '4:00 PM', action: 'Bank NOC collection: Rahul Desai — Virar Skyrise', urgent: false },
            ].map((item, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="text-[10px] font-mono text-slate-400 w-16 shrink-0 pt-0.5">{item.time}</span>
                <div className={`flex-1 text-xs ${item.urgent ? 'text-rose-700 font-semibold' : 'text-slate-600'}`}>
                  {item.urgent && <AlertCircle className="inline w-3 h-3 mr-1" />}
                  {item.action}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent bookings mini table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Recent Booking Activity</h3>
          <span className="text-xs text-[#00AFD1] font-semibold cursor-pointer hover:underline">View All →</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Booking No', 'Customer', 'Project / Unit', 'Total Price', 'Paid', 'Status'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[10px]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {MOCK_BOOKINGS.slice(0, 4).map(b => (
                <tr key={b.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-slate-700" title={getBookingAdminTooltip(b)}>{b.bookingNo}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{b.customerName}</td>
                  <td className="px-4 py-3 text-slate-600">{b.project} · {b.unit}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{fmt(b.totalPrice)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-1.5 bg-emerald-500 rounded-full" style={{ width: `${b.paidPercent}%` }} />
                      </div>
                      <span className="text-[10px] text-slate-500 font-medium">{b.paidPercent}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BookingsTab({ search }: { search: string }) {
  const [bookingsList, setBookingsList] = useState<BookingRecord[]>(MOCK_BOOKINGS);
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const pendingApprovals = useMemo(() => {
    return bookingsList.filter(b => b.status === 'Pending Admin Approval');
  }, [bookingsList]);

  const handleApproveBooking = (id: string) => {
    const target = bookingsList.find(b => b.id === id);
    if (!target) return;
    setBookingsList(prev => prev.map(b => b.id === id ? { ...b, status: 'Active' } : b));
    alert(`✅ Booking ${target.bookingNo} for ${target.customerName} (${target.unit} - ${target.project}) HAS BEEN APPROVED BY ADMIN!\nStatus is now Confirmed / Active.`);
  };

  const handleRejectBooking = (id: string) => {
    const target = bookingsList.find(b => b.id === id);
    if (!target) return;
    setBookingsList(prev => prev.map(b => b.id === id ? { ...b, status: 'Cancelled' } : b));
    alert(`❌ Booking ${target.bookingNo} for ${target.customerName} HAS BEEN REJECTED BY ADMIN.\nUnit ${target.unit} has been released back to available inventory.`);
  };

  const filtered = bookingsList.filter(b => {
    const matchesSearch = !search || b.customerName.toLowerCase().includes(search.toLowerCase()) || b.bookingNo.includes(search) || b.project.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-4 font-sans">
      {/* Pending Admin Approval Banner */}
      {pendingApprovals.length > 0 && (
        <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-4 space-y-3 shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500 text-white font-bold">
                <Clock className="w-4 h-4 animate-spin" style={{ animationDuration: '4s' }} />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                  Admin Approval Required ({pendingApprovals.length} Booking{pendingApprovals.length > 1 ? 's' : ''} Pending)
                </h4>
                <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                  Bookings submitted by sales executives require Admin confirmation before property allotment is finalized.
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-amber-200/80 text-amber-950 text-[10px] font-extrabold uppercase tracking-wide">
              Admin Action Needed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {pendingApprovals.map(b => (
              <div key={b.id} className="bg-white rounded-xl p-3.5 border border-amber-200 shadow-xs flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-[#00AFD1]" title={getBookingAdminTooltip(b)}>{b.bookingNo}</span>
                      <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-semibold border border-slate-200">
                        Exec: {b.salesExec}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 text-sm mt-1">{b.customerName}</p>
                    <p className="text-[11px] text-slate-500 font-medium">{b.project} · {b.unit} ({b.unitType})</p>
                    <p className="text-[10.5px] text-slate-400 font-mono mt-0.5">Submitted: {b.bookingDate}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Token Amount</p>
                    <p className="text-sm font-black text-emerald-600 font-mono">{fmtFull(b.bookingAmount)}</p>
                    <p className="text-[10px] text-slate-500 font-medium">Total: {fmt(b.totalPrice)}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => handleApproveBooking(b.id)}
                    className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve Booking
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {/* Status Filter Bar */}
        <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Status Filter:</span>
            {['All', 'Pending Admin Approval', 'Active', 'Agreement Done', 'Cancelled'].map(st => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-xl font-bold transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#6b52d1] text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {st} {st === 'Pending Admin Approval' && pendingApprovals.length > 0 ? `(${pendingApprovals.length})` : ''}
              </button>
            ))}
          </div>
          
          <span className="text-slate-400 font-mono text-[11px]">
            Showing {filtered.length} of {bookingsList.length} bookings
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Booking No', 'Customer', 'Project / Unit', 'Config', 'Area', 'Total Price', 'Token Paid', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-bold text-slate-500 uppercase tracking-wide text-[9.5px] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(b => (
                <tr key={b.id} className={`hover:bg-slate-50 transition-colors group ${b.status === 'Pending Admin Approval' ? 'bg-amber-50/30' : ''}`}>
                  <td className="px-4 py-3 font-mono font-bold text-[#00AFD1]" title={getBookingAdminTooltip(b)}>{b.bookingNo}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-800">{b.customerName}</p>
                    <p className="text-[10px] text-slate-400">{b.phone}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-700">{b.project}</p>
                    <p className="text-[10px] text-slate-400">{b.unit} · Floor {b.floor}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{b.unitType}</td>
                  <td className="px-4 py-3 text-slate-600">{b.area}</td>
                  <td className="px-4 py-3 font-bold text-slate-800">{fmt(b.totalPrice)}</td>
                  <td className="px-4 py-3 font-semibold text-emerald-600 font-mono">{fmtFull(b.bookingAmount)}</td>
                  <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                  <td className="px-4 py-3">
                    {b.status === 'Pending Admin Approval' ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleApproveBooking(b.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                          title="Approve Booking"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Approve
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <ActionBtn label="View" icon={<Eye className="w-3.5 h-3.5" />} />
                        <ActionBtn label="Edit" icon={<Edit3 className="w-3.5 h-3.5" />} />
                        <ActionBtn label="Print" icon={<Printer className="w-3.5 h-3.5" />} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && <EmptyState type="no-results" />}
        </div>
      </div>
    </div>
  );
}

function DemandLettersTab({ search }: { search: string }) {
  const filtered = DEMAND_LETTERS.filter(d => !search || d.customer.toLowerCase().includes(search.toLowerCase()) || d.bookingNo.includes(search));

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Total Issued', value: DEMAND_LETTERS.length, color: 'text-slate-800' },
          { label: 'Overdue', value: DEMAND_LETTERS.filter(d => d.status === 'Overdue').length, color: 'text-rose-600' },
          { label: 'Paid', value: DEMAND_LETTERS.filter(d => d.status === 'Paid').length, color: 'text-emerald-600' },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className={`text-xl font-black mt-1 ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Booking No', 'Customer', 'Project / Unit', 'Milestone', 'Amount', 'Due Date', 'Ageing', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-3 font-bold text-slate-500 uppercase tracking-wide text-[9.5px] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filtered.map(d => (
                <tr key={d.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-4 py-3 font-mono font-bold text-[#00AFD1]" title={getBookingAdminTooltip(d)}>{d.bookingNo}</td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{d.customer}</td>
                  <td className="px-4 py-3 text-slate-600">{d.project} · {d.unit}</td>
                  <td className="px-4 py-3 text-slate-700 max-w-[160px]">{d.milestone}</td>
                  <td className="px-4 py-3 font-bold text-slate-800">{fmtFull(d.amount)}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDateOnly(d.dueDate)}</td>
                  <td className="px-4 py-3">
                    {d.ageing > 0
                      ? <span className="text-rose-600 font-bold">{d.ageing} days</span>
                      : <span className="text-slate-400">—</span>
                    }
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ActionBtn label="View" icon={<Eye className="w-3.5 h-3.5" />} />
                      <ActionBtn label="Call" icon={<Phone className="w-3.5 h-3.5" />} />
                      <ActionBtn label="Print" icon={<Printer className="w-3.5 h-3.5" />} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ReceiptsTab({ search }: { search: string }) {
  const filtered = RECEIPTS.filter(r => !search || r.customer.toLowerCase().includes(search.toLowerCase()) || r.receiptNo.includes(search));
  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-100">
              {['Receipt No', 'Customer', 'Project / Unit', 'Amount', 'Mode', 'Txn Reference', 'Date', 'Status', 'Actions'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-bold text-slate-500 uppercase tracking-wide text-[9.5px] whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {filtered.map(r => (
              <tr key={r.id} className="hover:bg-slate-50 group">
                <td className="px-4 py-3 font-mono font-bold text-[#00AFD1]">{r.receiptNo}</td>
                <td className="px-4 py-3 font-semibold text-slate-800">{r.customer}</td>
                <td className="px-4 py-3 text-slate-600">{r.project} · {r.unit}</td>
                <td className="px-4 py-3 font-bold text-emerald-700">{fmtFull(r.amount)}</td>
                <td className="px-4 py-3"><span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-bold border border-blue-200">{r.paymentMode}</span></td>
                <td className="px-4 py-3 font-mono text-[10.5px] text-slate-600">{r.txnRef}</td>
                <td className="px-4 py-3 text-slate-600">{formatDateOnly(r.date)}</td>
                <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                    <ActionBtn label="Print" icon={<Printer className="w-3.5 h-3.5" />} />
                    <ActionBtn label="Download" icon={<Download className="w-3.5 h-3.5" />} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GenericPlaceholder({ title, description, icon }: { title: string; description: string; icon: React.ReactNode }) {
  const items = Array.from({ length: 4 }, (_, i) => ({
    id: `item_${i}`,
    name: ['Anita Kulkarni', 'Rahul Desai', 'Pooja Sharma', 'Vikram Joshi'][i],
    project: ['Boisar Township', 'Virar Skyrise', 'Growmore Heights', 'Boisar Township'][i],
    unit: ['A-301', 'B-1204', 'C-503', 'A-102'][i],
    status: ['In Progress', 'Pending', 'Completed', 'Completed'][i],
  }));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[#00AFD1]/10 flex items-center justify-center text-[#00AFD1]">{icon}</div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">{description}</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                {['Customer', 'Project / Unit', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[9.5px]">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {items.map(item => (
                <tr key={item.id} className="hover:bg-slate-50 group">
                  <td className="px-4 py-3 font-semibold text-slate-800">{item.name}</td>
                  <td className="px-4 py-3 text-slate-600">{item.project} · {item.unit}</td>
                  <td className="px-4 py-3"><StatusBadge status={item.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                      <ActionBtn label="View" icon={<Eye className="w-3.5 h-3.5" />} />
                      <ActionBtn label="Edit" icon={<Edit3 className="w-3.5 h-3.5" />} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function PostSalesView() {
  const [activeTab, setActiveTab] = useState<PostSalesTab>('dashboard');
  const [search, setSearch] = useState('');

  const renderTab = () => {
    switch (activeTab) {
      case 'dashboard':         return <DashboardTab />;
      case 'bookings':          return <BookingsTab search={search} />;
      case 'demand-letters':    return <DemandLettersTab search={search} />;
      case 'receipts':          return <ReceiptsTab search={search} />;
      case 'customers':         return <GenericPlaceholder title="Customer Registry" description="All post-sales customers with KYC and contact details" icon={<Users className="w-5 h-5" />} />;
      case 'payment-schedules': return <GenericPlaceholder title="Payment Schedules" description="Milestone-linked payment plans for all active bookings" icon={<CreditCard className="w-5 h-5" />} />;
      case 'documents':         return <GenericPlaceholder title="Documents Vault" description="Booking forms, agreements, NOC, title documents" icon={<Folder className="w-5 h-5" />} />;
      case 'agreements':        return <GenericPlaceholder title="Sale Agreements" description="Track agreement preparation, signing, and registration status" icon={<FileCheck className="w-5 h-5" />} />;
      case 'loan-status':       return <GenericPlaceholder title="Home Loan Status" description="Bank loan approvals, disbursements, and NOC tracking" icon={<Landmark className="w-5 h-5" />} />;
      case 'possession':        return <GenericPlaceholder title="Possession Handover" description="Manage handover checklist, OC certificate, and possession letters" icon={<Home className="w-5 h-5" />} />;
      case 'cancellations':     return <GenericPlaceholder title="Cancellations" description="Booking cancellation requests, approvals, and deduction slabs" icon={<XCircle className="w-5 h-5" />} />;
      case 'refunds':           return <GenericPlaceholder title="Refunds" description="Refund processing, bank details, and payment status" icon={<RefreshCcw className="w-5 h-5" />} />;
      case 'reports':           return <GenericPlaceholder title="Post-Sales Reports" description="Collection efficiency, pending items, and project-wise analysis" icon={<BarChart3 className="w-5 h-5" />} />;
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[#00AFD1]/10 flex items-center justify-center">
              <BookOpen className="w-4 h-4 text-[#00AFD1]" />
            </span>
            Post-Sales Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">Bookings, payments, agreements, possession and customer care</p>
        </div>
        <div className="flex items-center gap-2">
          {activeTab !== 'dashboard' && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-white transition-all w-44"
              />
            </div>
          )}
          <button
            onClick={() => {
              if (activeTab === 'bookings' || activeTab === 'dashboard') {
                const headers = ['Booking No', 'Customer Name', 'Phone', 'Email', 'Project', 'Unit', 'Config', 'Total Price', 'Booking Amount', 'Status', 'Sales Exec'];
                const rows = MOCK_BOOKINGS.map(b => [
                  b.bookingNo, b.customerName, b.phone, b.email, b.project, b.unit, b.unitType, formatINR(b.totalPrice), formatINR(b.bookingAmount), b.status, b.salesExec
                ]);
                exportDataToCSV(`post_sales_bookings`, headers, rows);
                alert('📥 Exported Bookings list to CSV successfully!');
              } else if (activeTab === 'demand-letters') {
                const headers = ['Demand ID', 'Booking No', 'Customer', 'Project', 'Unit', 'Milestone', 'Amount', 'Issue Date', 'Due Date', 'Status'];
                const rows = DEMAND_LETTERS.map(d => [
                  d.id, d.bookingNo, d.customer, d.project, d.unit, d.milestone, formatINR(d.amount), formatDate(d.issueDate), formatDate(d.dueDate), d.status
                ]);
                exportDataToCSV(`post_sales_demand_letters`, headers, rows);
                alert('📥 Exported Demand Letters list to CSV successfully!');
              } else if (activeTab === 'receipts') {
                const headers = ['Receipt No', 'Customer', 'Project', 'Unit', 'Amount', 'Payment Mode', 'Txn Ref', 'Date', 'Status'];
                const rows = RECEIPTS.map(r => [
                  r.receiptNo, r.customer, r.project, r.unit, formatINR(r.amount), r.paymentMode, r.txnRef, formatDate(r.date), r.status
                ]);
                exportDataToCSV(`post_sales_receipts`, headers, rows);
                alert('📥 Exported Receipts list to CSV successfully!');
              } else {
                const headers = ['Booking No', 'Customer Name', 'Phone', 'Project', 'Unit', 'Status'];
                const rows = MOCK_BOOKINGS.map(b => [b.bookingNo, b.customerName, b.phone, b.project, b.unit, b.status]);
                exportDataToCSV(`post_sales_${activeTab}`, headers, rows);
                alert(`📥 Exported ${activeTab} data to CSV successfully!`);
              }
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition-all whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">Export CSV</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-100">
          {TABS.map(tab => (
            <button
              key={tab.key}
              type="button"
              onClick={() => { setActiveTab(tab.key); setSearch(''); }}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === tab.key
                  ? 'text-[#00AFD1] border-[#00AFD1] bg-[#00AFD1]/5'
                  : 'text-slate-500 border-transparent hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className={activeTab === tab.key ? 'text-[#00AFD1]' : 'text-slate-400'}>{tab.icon}</span>
              {tab.label}
              {tab.badge !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black ${activeTab === tab.key ? 'bg-[#00AFD1] text-white' : 'bg-rose-100 text-rose-600'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="p-5">
          {renderTab()}
        </div>
      </div>
    </div>
  );
}
