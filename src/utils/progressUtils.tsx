import React from 'react';

/**
 * Calculates lead progression score / percentage based on stage/status.
 * Baseline starts at 10 (New Lead), increasing by 10 for each stage transition.
 * Decreases accordingly when stage moves backward.
 */
export function getLeadProgressScore(status?: string): number {
  if (!status) return 10;
  const s = status.trim().toLowerCase();
  
  if (s === 'unqualified' || s === 'lost' || s === 'not interested' || s === 'dead / no response' || s === 'dead' || s === 'deal cancel' || s === 'deal cancelled' || s === 'booking cancelled' || s === 'cancelled') {
    return 0;
  }
  // Ringing, unanswered calls, and Prospect do not increase lead progress score (stays at baseline 10%)
  if (s === 'new lead' || s === 'new' || s === 'untouched' || s === 'enquiry' || s === 'ringing' || s === 'attempted' || s === 'call not picked up' || s === 'no answer' || s === 'not reachable' || s === 'busy' || s === 'prospect') {
    return 10;
  }
  if (s === 'whatsapp' || s === 'details sent' || s === 'details send' || s === 'brochure sent') {
    return 20;
  }
  if (s === 'interested' || s === 'qualified' || s === 're-nurture' || s === 'follow-up' || s === 'follow up' || s === 'followup') {
    return 30;
  }
  if (s === 'opportunity' || s === 'call scheduled' || s === 'followup scheduled') {
    return 40;
  }
  if (s === 'visit scheduled' || s === 'scheduled' || s === 'revisit') {
    return 50;
  }
  if (s === 'visit done' || s === 'site visit' || s === 'site visit done' || s === 'visit completed' || s === 'site visit completed' || s === 'post visit' || s === 'sv done' || s === 'revisit done' || s === 'revisit based') {
    return 60;
  }
  if (s === 'documentation' || s === 'booking' || s === 'bookings' || s === 'booking in-progress' || s === 'pending approval') {
    return 80;
  }
  if (s === 'booked' || s === 'booking done' || s === 'bookings done' || s === 'deal closed' || s === 'won') {
    return 100;
  }
  return 10;
}

interface LeadProgressCircleProps {
  status?: string;
  size?: number;
  showLabel?: boolean;
}

export const LeadProgressCircle = React.memo(function LeadProgressCircle({ status, size = 32, showLabel = false }: LeadProgressCircleProps) {
  const score = getLeadProgressScore(status);
  const radius = (size - 6) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (circumference * score) / 100;

  let strokeColor = '#3b82f6'; // Default blue for 10-20
  if (score === 0) strokeColor = '#f43f5e'; // Rose
  else if (score <= 20) strokeColor = '#3b82f6'; // Blue
  else if (score <= 40) strokeColor = '#8b5cf6'; // Purple
  else if (score <= 60) strokeColor = '#d97706'; // Amber
  else if (score <= 80) strokeColor = '#0284c7'; // Sky
  else strokeColor = '#10b981'; // Emerald 100

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0" title={`Lead Stage Score: ${score}% (${status || 'New Lead'})`}>
      <div className="relative inline-flex items-center justify-center shrink-0">
        <svg width={size} height={size} className="transform -rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#e2e8f0"
            strokeWidth="3"
            fill="transparent"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={strokeColor}
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <span className="absolute font-black text-[9px] font-mono text-slate-800">
          {score}
        </span>
      </div>
      {showLabel && (
        <span className="text-[10px] font-black text-slate-600 font-mono">
          {score}%
        </span>
      )}
    </div>
  );
});
