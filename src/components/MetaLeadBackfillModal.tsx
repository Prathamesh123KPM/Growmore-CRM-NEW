import React from 'react';
import { X, Database, ShieldCheck } from 'lucide-react';
import { MetaLeadBackfillAdminPage } from '../pages/automation/MetaLeadBackfillAdminPage';

interface MetaLeadBackfillModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MetaLeadBackfillModal: React.FC<MetaLeadBackfillModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 animate-in fade-in duration-200">
      <div className="bg-slate-50 rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden font-sans">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#00AFD1] to-indigo-600 text-white flex items-center justify-center font-bold shadow-md shadow-[#00AFD1]/20">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900">Meta Lead Backfill & Gap Recovery Hub</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Graph API v26.0
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">Pages through /{`{form_id}`}/leads with since/until filters & deduplicates by unique leadgen_id</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <MetaLeadBackfillAdminPage />
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between shrink-0 text-xs text-slate-500 font-medium">
          <span>Unique leadgen_id protection active • Zero duplicates</span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold transition-all cursor-pointer shadow-xs"
          >
            Close Backfill Hub
          </button>
        </div>
      </div>
    </div>
  );
};
