import React from 'react';

// ── Single shimmer block ──────────────────────────────────────────────────────
interface SkeletonProps {
  className?: string;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

function SkeletonPulse({ className = '', rounded = 'lg' }: SkeletonProps) {
  const roundMap = { sm: 'rounded-sm', md: 'rounded-md', lg: 'rounded-lg', xl: 'rounded-xl', full: 'rounded-full' };
  return (
    <div className={`animate-pulse bg-slate-200 ${roundMap[rounded]} ${className}`} />
  );
}

// ── Table row skeleton ────────────────────────────────────────────────────────
export function TableRowSkeleton({ cols = 6, rows = 8 }: { cols?: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, ri) => (
        <tr key={ri} className="border-b border-slate-100">
          {Array.from({ length: cols }).map((_, ci) => (
            <td key={ci} className="px-4 py-3">
              <SkeletonPulse className={`h-3 ${ci === 0 ? 'w-24' : ci === 1 ? 'w-32' : 'w-20'}`} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// ── Card skeleton ─────────────────────────────────────────────────────────────
export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white rounded-2xl border border-slate-100 p-5 space-y-3">
          <SkeletonPulse className="h-3 w-24" />
          <SkeletonPulse className="h-8 w-16" />
          <SkeletonPulse className="h-2 w-32" />
        </div>
      ))}
    </div>
  );
}

// ── Timeline skeleton ─────────────────────────────────────────────────────────
export function TimelineSkeleton({ items = 5 }: { items?: number }) {
  return (
    <div className="space-y-4 pl-4 border-l border-slate-200">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="relative flex items-start gap-3">
          <SkeletonPulse className="w-8 h-8 shrink-0 -ml-8" rounded="full" />
          <div className="flex-1 space-y-1.5 pt-1">
            <SkeletonPulse className="h-3 w-48" />
            <SkeletonPulse className="h-2 w-64" />
            <SkeletonPulse className="h-2 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Conversation list skeleton ────────────────────────────────────────────────
export function ConversationSkeleton({ items = 6 }: { items?: number }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: items }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 p-4">
          <SkeletonPulse className="w-10 h-10 shrink-0" rounded="xl" />
          <div className="flex-1 space-y-1.5 pt-1">
            <div className="flex justify-between">
              <SkeletonPulse className="h-3 w-28" />
              <SkeletonPulse className="h-2 w-12" />
            </div>
            <SkeletonPulse className="h-2 w-full" />
            <SkeletonPulse className="h-2 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Full page skeleton ────────────────────────────────────────────────────────
export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header bar */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 flex items-center justify-between">
        <div className="space-y-2">
          <SkeletonPulse className="h-5 w-48" />
          <SkeletonPulse className="h-3 w-72" />
        </div>
        <div className="flex gap-2">
          <SkeletonPulse className="h-9 w-24" rounded="xl" />
          <SkeletonPulse className="h-9 w-28" rounded="xl" />
        </div>
      </div>
      {/* KPI row */}
      <CardSkeleton count={4} />
      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex gap-3">
          <SkeletonPulse className="h-9 flex-1" rounded="xl" />
          <SkeletonPulse className="h-9 w-24" rounded="xl" />
        </div>
        <table className="w-full">
          <TableRowSkeleton cols={6} rows={8} />
        </table>
      </div>
    </div>
  );
}
