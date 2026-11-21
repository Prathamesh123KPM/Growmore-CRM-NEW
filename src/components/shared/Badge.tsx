import React from 'react';

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'purple' | 'cyan' | 'amber' | 'slate' | 'emerald';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'xs' | 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  default:  'bg-slate-100 text-slate-700 border-slate-200',
  success:  'bg-emerald-50 text-emerald-700 border-emerald-200',
  emerald:  'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning:  'bg-amber-50 text-amber-700 border-amber-200',
  danger:   'bg-rose-50 text-rose-700 border-rose-200',
  info:     'bg-blue-50 text-blue-700 border-blue-200',
  purple:   'bg-purple-50 text-purple-700 border-purple-200',
  cyan:     'bg-cyan-50 text-[#00AFD1] border-cyan-200',
  amber:    'bg-amber-50 text-amber-700 border-amber-200',
  slate:    'bg-slate-100 text-slate-600 border-slate-200',
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  default:  'bg-slate-500',
  success:  'bg-emerald-500',
  emerald:  'bg-emerald-500',
  warning:  'bg-amber-500',
  danger:   'bg-rose-500',
  info:     'bg-blue-500',
  purple:   'bg-purple-500',
  cyan:     'bg-[#00AFD1]',
  amber:    'bg-amber-500',
  slate:    'bg-slate-500',
};

const SIZE_STYLES = {
  xs: 'text-[9.5px] px-1.5 py-[2px] font-bold',
  sm: 'text-[10.5px] px-2 py-0.5 font-semibold',
  md: 'text-xs px-2.5 py-1 font-semibold',
};

export function Badge({ children, variant = 'default', size = 'sm', dot = false, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border uppercase tracking-wide leading-none ${VARIANT_STYLES[variant]} ${SIZE_STYLES[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_STYLES[variant]}`} />}
      {children}
    </span>
  );
}

// Status → variant mapping helpers
export function getLeadStatusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'New Lead': case 'New': return 'info';
    case 'Interested': case 'Qualified': return 'cyan';
    case 'Visit Scheduled': case 'Site Visit': return 'purple';
    case 'Post Visit': return 'amber';
    case 'Documentation': return 'warning';
    case 'Deal Closed': case 'Booked': return 'success';
    case 'Not Interested': case 'Lost': return 'danger';
    case 'Dead / No Response': return 'slate';
    case 'Re-Nurture': return 'amber';
    default: return 'default';
  }
}

export function getPriorityVariant(priority: string): BadgeVariant {
  switch (priority) {
    case 'High': return 'danger';
    case 'Medium': return 'warning';
    case 'Low': return 'info';
    default: return 'default';
  }
}

export function getTaskStatusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'Open': return 'info';
    case 'In Progress': return 'cyan';
    case 'Done': case 'Completed': return 'success';
    case 'Overdue': return 'danger';
    case 'Cancelled': return 'slate';
    default: return 'default';
  }
}

export function getBookingStatusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'Confirmed': case 'Active': return 'success';
    case 'Pending Admin Approval': case 'Pending Verification': case 'Pending': return 'amber';
    case 'Cancelled': case 'Rejected': return 'danger';
    case 'Completed': return 'success';
    default: return 'default';
  }
}
