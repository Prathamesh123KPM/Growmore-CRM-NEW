import React, { useState, useEffect, useMemo } from 'react';
import { Lead, LeadStatus, Staff } from '../types';
import { buildBookingApprovalMetadata } from '../utils/bookingDatesUtils';
import { matchesLeadVisitParticipant, isBookedLead } from '../leadRouting';
import { formatDate, formatINR } from '../utils/formatUtils';
import { getStoredPipelineStages, subscribeToPipelineStages, migrateLeadStage, PipelineStageConfig } from '../services/pipelineStagesService';
import SiteVisitDoneModal from './SiteVisitDoneModal';
import { 
  Plus, 
  ArrowRight, 
  ArrowLeft, 
  Sparkles, 
  Trash2, 
  MapPin, 
  CheckCircle2, 
  Sliders, 
  ExternalLink 
} from 'lucide-react';

interface KanbanViewProps {
  leads: Lead[];
  onUpdateLead: (lead: Lead) => void;
  allStaff: Staff[];
  currentUser: Staff;
  onViewChange: (view: string) => void;
}

export default function KanbanView({
  leads,
  onUpdateLead,
  allStaff,
  currentUser,
  onViewChange,
}: KanbanViewProps) {
  const [pipelineStages, setPipelineStages] = useState<PipelineStageConfig[]>(() => getStoredPipelineStages());

  useEffect(() => {
    return subscribeToPipelineStages((stages) => {
      setPipelineStages(stages);
    });
  }, []);

  const columns = useMemo(() => {
    return pipelineStages.map((st) => ({
      id: st.name as LeadStatus,
      title: st.name,
      colorHex: st.color || '#6366f1',
      rotting: st.rotting
    }));
  }, [pipelineStages]);

  const [svModalLead, setSvModalLead] = useState<Lead | null>(null);
  const [isSvModalOpen, setIsSvModalOpen] = useState(false);

  // Moves a lead to a new status
  const moveLeadStatus = (lead: Lead, newStatus: LeadStatus) => {
    const lower = String(newStatus || '').toLowerCase().trim();
    const isRevisit = lower.includes('revisit');
    const isSV = (lower.includes('visit') && !lower.includes('scheduled')) || lower.includes('post visit') || lower.includes('sv done') || isRevisit;
    const isBooked = lower === 'deal closed' || lower === 'booked' || lower === 'booking done' || lower === 'bookings done' || lower === 'booking' || lower === 'won';
    const updated: Lead = {
      ...lead,
      status: newStatus,
      stage: newStatus,
      ...(isSV ? {
        assignedStaffId: currentUser.id,
        assignedTo: currentUser.name,
        siteVisitDone: true,
        siteVisitConductedBy: currentUser.id,
        siteVisitConductedByName: currentUser.name,
        siteVisitCompletedAt: formatDate(new Date()),
      } : {}),
      ...(isBooked ? {
        ...buildBookingApprovalMetadata({
          existingLead: lead,
          approvedBy: currentUser.name,
        }),
        bookingApprovalRequestedBy: lead.bookingApprovalRequestedBy || currentUser.name,
      } : {}),
      followUpHistory: [
        ...lead.followUpHistory,
        {
          date: new Date().toISOString().split('T')[0],
          notes: isSV ? `${isRevisit ? 'Revisit' : 'Site Visit'} completed by ${currentUser.name}. Exclusive lead ownership assigned.` : `Moved pipeline stage to: ${newStatus}`,
          status: 'System Update'
        }
      ]
    };
    onUpdateLead(updated);

    if (isSV) {
      setSvModalLead(updated);
      setIsSvModalOpen(true);
    }
  };

  // Group leads by status, taking role permission scope into account
  const leadsByStatus = useMemo(() => {
    const acc: Record<string, Lead[]> = {};
    columns.forEach(col => { acc[col.id] = []; });

    leads.forEach(lead => {
      const stLower = String(lead.status || '').toLowerCase().trim();
      const isSVCompleted = stLower === 'visit done' || stLower === 'site visit done' || stLower === 'post visit' || stLower === 'revisit' || stLower === 'revisit done' || lead.siteVisitDone === true;
      if (isSVCompleted) {
        const isConductorOrAssigned = matchesLeadVisitParticipant(lead, currentUser);
        const isSuperAdminOrDirector = currentUser.role === 'Super Admin' || currentUser.role === 'Director';
        if (!isConductorOrAssigned && !isSuperAdminOrDirector) {
          return;
        }
      }

      const hasAccess = 
        currentUser.role === 'Super Admin' || 
        currentUser.role === 'Director' || 
        currentUser.role === 'Sales Manager' || 
        lead.assignedStaffId === currentUser.id;

      if (!hasAccess) return;

      const canonicalStage = migrateLeadStage(lead.status, pipelineStages);
      if (acc[canonicalStage]) {
        acc[canonicalStage].push(lead);
      } else if (columns[0]) {
        acc[columns[0].id].push(lead);
      }
    });

    return acc;
  }, [leads, columns, currentUser, pipelineStages]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-600" />
            Interactive Kanban Deal Pipeline
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track active conversions from initial capture down to booking verification. Use quick arrows to shift deal stages.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onViewChange('leads')}
            className="flex items-center gap-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-xs transition-all cursor-pointer"
          >
            Go to List View <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Scroll Board Column Container */}
      <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin snap-x">
        {columns.map((column) => {
          const colLeads = leadsByStatus[column.id] || [];
          return (
            <div 
              key={column.id}
              className="flex-shrink-0 w-80 rounded-2xl p-4 flex flex-col h-[650px] snap-center border border-slate-200/90 bg-slate-50/50"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-200/80">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: column.colorHex }} />
                  <span className="text-sm font-extrabold text-slate-800">{column.title}</span>
                  <span className="text-xs font-bold bg-white text-slate-700 border border-slate-200 px-2 py-0.5 rounded-full font-mono shadow-2xs">
                    {colLeads.length}
                  </span>
                </div>
                {column.rotting > 0 && (
                  <span className="text-[10px] text-slate-400 font-mono font-medium" title={`Rotting threshold: ${column.rotting} days`}>
                    {column.rotting}d rot
                  </span>
                )}
              </div>

              {/* Column Cards Area */}
              <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {colLeads.length === 0 ? (
                  <div className="h-full border border-dashed border-slate-200 rounded-xl flex items-center justify-center p-6 text-center text-slate-400 text-xs font-medium bg-white/50">
                    No deals in this stage.
                  </div>
                ) : (
                  colLeads.map((lead) => {
                    const idx = columns.findIndex(c => c.id === column.id);
                    const canMovePrev = idx > 0;
                    const canMoveNext = idx < columns.length - 1;
                    const assignedStaff = allStaff.find(s => s.id === lead.assignedStaffId);

                    return (
                      <div 
                        key={lead.id}
                        className="bg-white border border-slate-150 p-3.5 rounded-xl hover:border-emerald-250 hover:shadow-md transition-all group relative shadow-xs"
                      >
                        {/* Title and ID */}
                        <div className="flex justify-between items-start gap-1.5">
                          <h4 className="text-xs font-bold text-slate-800 group-hover:text-emerald-600 transition-colors">
                            {lead.name}
                          </h4>
                          {lead.aiScore !== undefined && (
                            <span className="flex-shrink-0 flex items-center gap-0.5 text-[9px] font-black text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded font-mono border border-emerald-100">
                              <Sparkles className="w-2.5 h-2.5" /> {lead.aiScore}%
                            </span>
                          )}
                        </div>

                        {/* Project and Budget */}
                        <div className="mt-2 space-y-1 text-[10px] text-slate-500">
                          <p className="truncate font-medium">{lead.projectInterested}</p>
                          <div className="flex justify-between items-center text-[9px] text-slate-400">
                            <span className="font-semibold text-emerald-600 font-mono">{lead.budget ? formatINR(lead.budget) : '—'}</span>
                            <span className="bg-slate-50 px-1 py-0.5 border border-slate-200 rounded font-mono text-slate-600">{lead.propertyType}</span>
                          </div>
                        </div>

                        {/* Staff and priority */}
                        <div className="mt-3.5 pt-2.5 border-t border-slate-100 flex justify-between items-center">
                          <div className="flex items-center gap-1.5">
                            {assignedStaff && (
                              <img 
                                src={assignedStaff.avatar} 
                                alt={assignedStaff.name} 
                                className="w-5.5 h-5.5 rounded-full object-cover object-top border border-slate-200"
                                title={`Assigned to ${assignedStaff.name}`}
                              />
                            )}
                            <span className="text-[9px] text-slate-600 font-medium truncate max-w-[90px]">
                              {assignedStaff?.name || 'Unassigned'}
                            </span>
                          </div>
                          <span className={`text-[8px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                            lead.priority === 'High' 
                              ? 'bg-rose-50 text-rose-700 border border-rose-100' 
                              : lead.priority === 'Medium' 
                                ? 'bg-amber-50 text-amber-700 border border-amber-100' 
                                : 'bg-blue-50 text-blue-700 border border-blue-100'
                          }`}>
                            {lead.priority}
                          </span>
                        </div>

                        {/* Pipeline controls */}
                        <div className="mt-3 flex gap-1 bg-slate-50 p-1 rounded-lg border border-slate-150">
                          <button
                            disabled={!canMovePrev}
                            onClick={() => moveLeadStatus(lead, columns[idx - 1].id)}
                            className="flex-1 py-1 flex justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-30 disabled:hover:text-slate-400 cursor-pointer"
                            title={`Move to ${canMovePrev ? columns[idx - 1].title : 'previous stage'}`}
                          >
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                          
                          <div className="w-px h-3.5 bg-slate-200 self-center" />
                          
                          <button
                            onClick={() => {
                              // Force quick site visit feedback schedule simulation if moved to Site Visit
                              if (column.id !== 'Site Visit') {
                                moveLeadStatus(lead, 'Site Visit');
                              }
                            }}
                            className="flex-1 py-1 flex justify-center text-slate-400 hover:text-amber-600 cursor-pointer"
                            title="Schedule Site Visit"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>

                          <div className="w-px h-3.5 bg-slate-200 self-center" />

                          <button
                            disabled={!canMoveNext}
                            onClick={() => moveLeadStatus(lead, columns[idx + 1].id)}
                            className="flex-1 py-1 flex justify-center text-slate-400 hover:text-emerald-600 disabled:opacity-30 disabled:hover:text-slate-400 cursor-pointer"
                            title={`Move to ${canMoveNext ? columns[idx + 1].title : 'next stage'}`}
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      <SiteVisitDoneModal
        isOpen={isSvModalOpen}
        onClose={() => setIsSvModalOpen(false)}
        lead={svModalLead}
        conductorName={currentUser.name}
        conductorAvatar={currentUser.avatar}
        propertiesList={svModalLead?.projectInterested}
        targetStage={svModalLead?.status}
        notes={svModalLead?.status === 'Revisit' ? "Revisit completed and stage moved in Kanban." : "Site Visit completed and stage moved in Kanban."}
        onSaveVisitedProperties={(propsList, feedbackNotes) => {
          if (svModalLead) {
            const updated: Lead = {
              ...svModalLead,
              visitedProperties: propsList,
              projectInterested: propsList[0] || svModalLead.projectInterested,
              notes: svModalLead.notes ? `${svModalLead.notes}\n[${svModalLead?.status === 'Revisit' ? 'Revisit Feedback' : 'Site Visit Feedback'}]: ${feedbackNotes}` : feedbackNotes
            };
            onUpdateLead(updated);
          }
        }}
      />
    </div>
  );
}
