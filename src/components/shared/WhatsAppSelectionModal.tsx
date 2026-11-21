import React, { useState, useEffect } from 'react';
import { MessageCircle, Briefcase, X, ExternalLink } from 'lucide-react';
import { getWhatsAppBusinessUrl, getNormalWhatsAppUrl, markLeadWhatsAppConnected } from '../../utils/whatsappUtils';

export default function WhatsAppSelectionModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [leadName, setLeadName] = useState('');
  const [message, setMessage] = useState('');
  const [leadId, setLeadId] = useState<string | undefined>(undefined);
  const [rememberChoice, setRememberChoice] = useState(false);

  useEffect(() => {
    const handleOpenModal = (e: CustomEvent<{ phone: string; leadName?: string; message?: string; leadId?: string }>) => {
      const details = e.detail;
      if (!details || !details.phone) return;

      // Check if user saved a preference
      const savedPref = localStorage.getItem('boss_crm_whatsapp_preference');
      if (savedPref === 'business') {
        launchWhatsApp('business', details.phone, details.message, details.leadId);
        return;
      } else if (savedPref === 'normal') {
        launchWhatsApp('normal', details.phone, details.message, details.leadId);
        return;
      }

      setPhone(details.phone);
      setLeadName(details.leadName || 'Customer');
      setMessage(details.message || '');
      setLeadId(details.leadId);
      setRememberChoice(false);
      setIsOpen(true);
    };

    window.addEventListener('open_whatsapp_selection_modal' as any, handleOpenModal as EventListener);
    return () => {
      window.removeEventListener('open_whatsapp_selection_modal' as any, handleOpenModal as EventListener);
    };
  }, []);

  const launchWhatsApp = (type: 'business' | 'normal', targetPhone: string, targetMsg: string, targetLeadId?: string) => {
    const url = type === 'business'
      ? getWhatsAppBusinessUrl(targetPhone, targetMsg)
      : getNormalWhatsAppUrl(targetPhone, targetMsg);

    if (targetLeadId) {
      markLeadWhatsAppConnected(targetLeadId, `Contacted via ${type === 'business' ? 'WhatsApp Business' : 'Normal WhatsApp'}`);
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSelectType = (type: 'business' | 'normal') => {
    if (rememberChoice) {
      localStorage.setItem('boss_crm_whatsapp_preference', type);
    }
    launchWhatsApp(type, phone, message, leadId);
    setIsOpen(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden font-sans space-y-4 p-6 animate-in zoom-in-95 duration-150 relative">

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold text-2xl shrink-0 border border-emerald-200">
            💬
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] uppercase tracking-wider">
              WhatsApp Integration
            </span>
            <h3 className="text-base font-black text-slate-900 mt-0.5">
              Select WhatsApp App
            </h3>
            <p className="text-xs text-slate-500 font-medium truncate max-w-[260px]">
              Chat with <strong className="text-slate-800">{leadName}</strong> ({phone})
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 font-medium bg-slate-50 p-3 rounded-2xl border border-slate-200/80 leading-relaxed">
          Which WhatsApp application would you like to use to send messages to this contact?
        </p>

        {/* Selection Cards */}
        <div className="space-y-3 pt-1">

          {/* Option 1: WhatsApp Business */}
          <button
            type="button"
            onClick={() => handleSelectType('business')}
            className="w-full p-4 rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-teal-50/50 hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group text-left flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  💼 WhatsApp Business
                  <span className="px-2 py-0.2 rounded-md bg-emerald-600 text-white text-[9.5px] font-extrabold">Business App</span>
                </h4>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Open via WhatsApp Business API or Business Mobile App
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-emerald-600 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

          {/* Option 2: Normal WhatsApp */}
          <button
            type="button"
            onClick={() => handleSelectType('normal')}
            className="w-full p-4 rounded-2xl border-2 border-teal-200 bg-gradient-to-r from-teal-50/80 to-cyan-50/50 hover:border-teal-500 hover:shadow-md transition-all cursor-pointer group text-left flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  💬 Normal WhatsApp / Web
                  <span className="px-2 py-0.2 rounded-md bg-teal-600 text-white text-[9.5px] font-extrabold">Standard</span>
                </h4>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Open via web.whatsapp.com or Standard WhatsApp App
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-teal-600 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>

        </div>

        {/* Footer Option: Remember Choice */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-slate-600 font-semibold select-none">
            <input
              type="checkbox"
              checked={rememberChoice}
              onChange={(e) => setRememberChoice(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
            />
            <span>Remember choice for future chats</span>
          </label>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="text-slate-400 hover:text-slate-700 font-bold text-xs cursor-pointer"
          >
            Cancel
          </button>
        </div>

      </div>
    </div>
  );
}
