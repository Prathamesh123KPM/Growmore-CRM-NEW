import React, { useState } from 'react';
import { Booking, Property, Staff } from '../types';
import { 
  BookMarked, 
  Search, 
  IndianRupee, 
  Calendar, 
  CheckCircle, 
  AlertTriangle, 
  Clock, 
  FileText, 
  Printer, 
  X,
  CreditCard,
  UserCheck
} from 'lucide-react';
import { formatINR, formatINRCompact, formatDate, formatBookingId, getBookingAdminTooltip } from '../utils/formatUtils';
import { scopeBookingRecordsForUser } from '../utils/bookingAccessUtils';

interface BookingsViewProps {
  bookings: Booking[];
  properties: Property[];
  allStaff: Staff[];
  currentUser: Staff;
  onUpdateBookingStatus: (bookingId: string, status: Booking['status']) => void;
  onMarkInstallmentPaid: (bookingId: string, installmentId: string) => void;
}

export default function BookingsView({
  bookings,
  properties,
  allStaff,
  currentUser,
  onUpdateBookingStatus,
  onMarkInstallmentPaid,
}: BookingsViewProps) {
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  // Receipt popup
  const [activeReceipt, setActiveReceipt] = useState<{
    booking: Booking;
    installment: any;
    property: Property;
  } | null>(null);

  // Filter Bookings strictly by current user's branch & role first
  const scopedBookings = scopeBookingRecordsForUser(bookings || [], currentUser, allStaff);
  const filteredBookings = scopedBookings.filter(bk => {
    if (!bk) return false;
    const search = (searchTerm || '').toLowerCase();
    const matchesSearch = 
      (bk.customerName || '').toLowerCase().includes(search) ||
      (bk.id || '').toLowerCase().includes(search) ||
      (bk.propertyId || '').toLowerCase().includes(search);

    const matchesStatus = statusFilter === 'All' || bk.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-emerald-600" />
            Bookings & Milestones Tracker
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track customer agreement states, installment milestones, and print system-generated tax receipts.
          </p>
        </div>
        <div className="text-xs text-slate-600 bg-slate-50 px-3.5 py-2.5 border border-slate-200 rounded-xl">
          Logged as Accountant / Approver: <strong className="text-emerald-600">{currentUser?.name || 'Staff'}</strong>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center shadow-xs">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4.5 h-4.5" />
          <input
            type="text"
            placeholder="Search buyer name, booking reference ID, block..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs rounded-xl bg-slate-50 border border-slate-200 text-slate-850 pl-10 pr-4 py-2.5 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded-xl p-2.5 focus:border-emerald-500 focus:outline-none"
        >
          <option value="All">All Booking States</option>
          <option value="Pending Verification">Pending Verification</option>
          <option value="Confirmed">Confirmed</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Main List Layout */}
      <div className="space-y-4">
        {filteredBookings.length === 0 ? (
          <div className="text-center py-12 bg-white border border-slate-200 rounded-2xl text-xs text-slate-500 shadow-xs">
            No active bookings registered under this scope.
          </div>
        ) : (
          filteredBookings.map((booking, idx) => {
            const property = properties.find(p => p.id === booking.propertyId);
            const totalPaid = booking.installments
              .filter(i => i.status === 'Paid')
              .reduce((sum, i) => sum + i.amount, 0);

            return (
              <div 
                key={booking.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs relative overflow-hidden"
              >
                {/* Left side decoration for Pending Verification vs Confirmed */}
                <div className={`absolute top-0 bottom-0 left-0 w-1.5 ${
                  booking.status === 'Confirmed' ? 'bg-emerald-500' : booking.status === 'Pending Verification' ? 'bg-amber-500' : 'bg-slate-400'
                }`} />

                {/* Main Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
                  
                  {/* Buyer & Property Info */}
                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-600 font-bold block font-mono" title={getBookingAdminTooltip(booking)}>BOOKING ID: {formatBookingId(booking)}</span>
                      <h3 className="text-sm font-bold text-slate-800">{booking.customerName}</h3>
                      <p className="text-xs text-slate-500 font-mono">{booking.customerPhone}</p>
                    </div>
                    {property && (
                      <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 flex items-center gap-2">
                        <div className="w-8 h-8 rounded bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center font-bold text-xs">
                          {property.unitNo}
                        </div>
                        <div className="text-[10px]">
                          <strong className="text-slate-800 block">{property.block} ({property.type})</strong>
                          <span className="text-slate-500">{property.area} · {property.facing}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pricing and Milestone Progress */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500 block">Property Price</span>
                        <strong className="text-slate-800 font-bold font-mono">{formatINRCompact(booking.totalPrice)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Total Realized</span>
                        <strong className="text-emerald-600 font-bold font-mono">{formatINRCompact(totalPaid)}</strong>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                        <span>Paid Progress</span>
                        <span>{((totalPaid / booking.totalPrice) * 100).toFixed(0)}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div 
                          className="bg-emerald-600 h-full rounded-full"
                          style={{ width: `${(totalPaid / booking.totalPrice) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Payment Milestone installment schedule list */}
                  <div className="md:col-span-2 space-y-2.5">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200/65">
                      <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                        Milestone Schedule ({booking.paymentPlan})
                      </span>
                      
                      {/* Booking status controls for Admins / Sandeep Sharma */}
                      {(booking.status === 'Pending Verification' || booking.status === 'Pending Admin Approval') && (
                        <button
                          onClick={() => {
                            onUpdateBookingStatus(booking.id, 'Confirmed');
                            alert(`🎉 Booking Confirmed by Sandeep Sharma Admin!`);
                          }}
                          className="text-[9px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-all shadow-xs"
                        >
                          <UserCheck className="w-3 h-3" /> Accept & Confirm Booking
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                      {booking.installments.map((inst) => {
                        return (
                          <div 
                            key={inst.id}
                            className="p-2.5 bg-slate-50/50 border border-slate-200 rounded-xl flex items-center justify-between text-[11px]"
                          >
                            <div>
                              <strong className="text-slate-800 block">{inst.milestone}</strong>
                              <span className="text-slate-400 font-mono block mt-0.5">Due date: {formatDate(inst.dueDate)}</span>
                            </div>
                            
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-slate-800 font-mono">{formatINR(inst.amount)}</span>
                              
                              {inst.status === 'Paid' ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[9px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 rounded-md">
                                    Paid
                                  </span>
                                  <button
                                    onClick={() => property && setActiveReceipt({ booking, installment: inst, property })}
                                    className="p-1 text-slate-400 hover:text-slate-800 rounded hover:bg-slate-100 cursor-pointer"
                                    title="View/Print Receipt"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md border ${
                                    inst.status === 'Overdue' ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-slate-100 text-slate-500 border-slate-200'
                                  }`}>
                                    {inst.status}
                                  </span>
                                  {/* accountant approval simulation */}
                                  <button
                                    onClick={() => onMarkInstallmentPaid(booking.id, inst.id)}
                                    className="text-[9px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline px-1 py-0.5 cursor-pointer"
                                  >
                                    Mark Paid
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Receipt Modal Popup */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl relative">
            <button
              onClick={() => setActiveReceipt(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>

            {/* Print Friendly Card Frame */}
            <div className="bg-white text-slate-900 p-6 rounded-xl space-y-4 shadow-inner" id="receipt-print-area">
              <div className="text-center border-b-2 border-dashed border-slate-300 pb-4">
                <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 block">GROW MORE DEVELOPERS</span>
                <h3 className="text-base font-extrabold text-slate-950">Official GST Payment Receipt</h3>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">Corporate Office: GrowMore Heights, East Bangalore</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-600">
                <div>
                  <span className="block font-bold">RECEIPT NO:</span>
                  <strong className="text-slate-900 font-mono">{activeReceipt.installment.receiptNo || 'REC-2026-0041'}</strong>
                </div>
                <div className="text-right">
                  <span className="block font-bold">DATE:</span>
                  <strong className="text-slate-900 font-mono">{formatDate(activeReceipt.installment.paidDate || new Date())}</strong>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-2 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Received From:</span>
                  <strong className="text-slate-900">{activeReceipt.booking.customerName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Property details:</span>
                  <strong className="text-slate-900">{activeReceipt.property.block} - Unit {activeReceipt.property.unitNo}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Milestone Phase:</span>
                  <strong className="text-slate-950 font-bold">{activeReceipt.installment.milestone}</strong>
                </div>
              </div>

              <div className="border-t border-b border-slate-200 py-3 text-center">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">AMOUNT PAID (INR)</span>
                <h4 className="text-2xl font-black text-emerald-600 font-mono mt-1">
                  {formatINR(activeReceipt.installment.amount)}/-
                </h4>
                <span className="text-[9px] text-slate-500 block mt-1">Inclusive of state RERA cess & development charges.</span>
              </div>

              <div className="flex justify-between items-center text-[9px] text-slate-400 pt-1">
                <span>Subject to realization of bank instruments.</span>
                <span className="font-mono text-right">Authorized Accounts Officer</span>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                onClick={() => {
                  window.print();
                }}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 text-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print PDF copy
              </button>
              <button
                onClick={() => setActiveReceipt(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
