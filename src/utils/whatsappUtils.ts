import { formatDate, formatTimeOnly } from './formatUtils';

export function buildWhatsAppMessage(
  leadName?: string,
  staffOrLocation?: string | { location?: string; branch?: string } | null,
  leadProject?: string
): string {
  const nameStr = leadName && leadName.trim() ? leadName.trim() : 'Customer';
  let loc = '';
  if (typeof staffOrLocation === 'string') {
    loc = staffOrLocation.trim();
  } else if (staffOrLocation && typeof staffOrLocation === 'object') {
    loc = staffOrLocation.location || staffOrLocation.branch || '';
  }

  if (!loc || loc === 'Head Office' || loc === '-') {
    loc = leadProject || 'Palghar';
  }

  return `Hello ${nameStr}, thank you for your interest in property in ${loc}! How can we assist you with your property search today?`;
}

export function getWhatsAppBusinessUrl(phone: string, message?: string): string {
  const cleanDigits = phone.replace(/\D/g, '');
  const formattedPhone = cleanDigits.length === 10 ? '91' + cleanDigits : cleanDigits;
  const encodedMsg = message ? encodeURIComponent(message) : '';
  const isMobile = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) {
    return `whatsapp://send?phone=${formattedPhone}${encodedMsg ? `&text=${encodedMsg}` : ''}`;
  }
  return `https://api.whatsapp.com/send?phone=${formattedPhone}${encodedMsg ? `&text=${encodedMsg}` : ''}`;
}

export function getNormalWhatsAppUrl(phone: string, message?: string): string {
  const cleanDigits = phone.replace(/\D/g, '');
  const formattedPhone = cleanDigits.length === 10 ? '91' + cleanDigits : cleanDigits;
  const encodedMsg = message ? encodeURIComponent(message) : '';
  const isMobile = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) {
    return `https://wa.me/${formattedPhone}${encodedMsg ? `?text=${encodedMsg}` : ''}`;
  }
  return `https://web.whatsapp.com/send?phone=${formattedPhone}${encodedMsg ? `&text=${encodedMsg}` : ''}`;
}

export function openWhatsAppSelection(options: {
  phone: string | undefined;
  leadName?: string;
  staffOrLocation?: string | { location?: string; branch?: string } | null;
  leadProject?: string;
  leadId?: string;
  isMasked?: boolean;
}) {
  if (!options.phone || options.isMasked) return;
  const message = buildWhatsAppMessage(options.leadName, options.staffOrLocation, options.leadProject);

  const event = new CustomEvent('open_whatsapp_selection_modal', {
    detail: {
      phone: options.phone,
      leadName: options.leadName || 'Customer',
      message: message,
      leadId: options.leadId
    }
  });
  window.dispatchEvent(event);
}

export function buildWhatsAppUrl(
  phone: string | undefined,
  leadName?: string,
  staffOrLocation?: string | { location?: string; branch?: string } | null,
  leadProject?: string,
  isMasked?: boolean
): string {
  if (!phone || isMasked) return 'javascript:void(0);';
  const cleanDigits = phone.replace(/\D/g, '');
  if (!cleanDigits) return 'javascript:void(0);';
  const formattedPhone = cleanDigits.length === 10 ? '91' + cleanDigits : cleanDigits;
  const message = buildWhatsAppMessage(leadName, staffOrLocation, leadProject);
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}

export function isLeadWhatsAppContacted(lead: any): boolean {
  if (!lead) return false;
  if (lead.whatsappConnected === true || lead.whatsappContacted === true) return true;
  const st = (lead.status || '').toLowerCase();
  if (st === 'whatsapp') return true;
  const src = (lead.source || '').toLowerCase();
  if (src.includes('whatsapp')) return true;
  const notes = (lead.notes || '').toLowerCase();
  if (notes.includes('whatsapp')) return true;
  
  if (lead.followUpHistory && Array.isArray(lead.followUpHistory)) {
    if (lead.followUpHistory.some((f: any) => 
      f.type === 'WhatsApp' || 
      f.whatsappConnected === true || 
      (f.notes || '').toLowerCase().includes('whatsapp') || 
      (f.status || '').toLowerCase().includes('whatsapp') ||
      (f.action || '').toLowerCase().includes('whatsapp')
    )) {
      return true;
    }
  }

  if (lead.changeLogs && Array.isArray(lead.changeLogs)) {
    if (lead.changeLogs.some((c: any) => 
      (c.action || '').toLowerCase().includes('whatsapp') || 
      (c.details || '').toLowerCase().includes('whatsapp')
    )) {
      return true;
    }
  }

  return false;
}

export function markLeadWhatsAppConnected(leadId: string, note?: string): boolean {
  if (!leadId) return false;
  try {
    const keys = ['boss_crm_leads_v105_authoritative'];
    let leads: any[] = [];
    let targetKey = 'boss_crm_leads_v105_authoritative';

    for (const key of keys) {
      const data = localStorage.getItem(key);
      if (data) {
        try {
          const parsed = JSON.parse(data);
          if (Array.isArray(parsed) && parsed.length > 0) {
            leads = parsed;
            targetKey = key;
            break;
          }
        } catch (e) {}
      }
    }

    if (leads.length > 0) {
      const idx = leads.findIndex((l: any) => l.id === leadId || l.displayId === leadId);
      if (idx !== -1) {
        const targetLead = leads[idx];
        const nowIso = new Date().toISOString();
        const dateStr = nowIso.split('T')[0];
        const timeStr = formatTimeOnly(new Date());

        const isExplicitConnected = (note || '').toLowerCase().includes('connected') || (note || '').toLowerCase().includes('confirmed');
        const waStatus = isExplicitConnected ? 'Connected' : 'Chat Initiated';
        const waAction = isExplicitConnected ? 'WhatsApp Connected' : 'WhatsApp Chat Initiated';

        targetLead.whatsappConnected = true;
        targetLead.whatsappContactedDate = nowIso;

        const existingFollowups = targetLead.followUpHistory || [];
        const hasRecentWaLog = existingFollowups.some((f: any) => f.type === 'WhatsApp' && f.date === dateStr);
        
        if (!hasRecentWaLog) {
          targetLead.followUpHistory = [
            {
              id: `WA-${Date.now()}`,
              type: 'WhatsApp',
              date: dateStr,
              time: timeStr,
              status: waStatus,
              notes: note || 'WhatsApp chat session initiated with customer',
              whatsappConnected: true,
              user: targetLead.assignedTo || 'Executive'
            },
            ...existingFollowups
          ];
        }

        const existingLogs = targetLead.changeLogs || [];
        targetLead.changeLogs = [
          {
            id: `LOG-WA-${Date.now()}`,
            timestamp: formatDate(new Date()),
            action: waAction,
            details: note || 'WhatsApp chat session initiated with customer',
            user: targetLead.assignedTo || 'Executive'
          },
          ...existingLogs
        ];

        leads[idx] = targetLead;
        try {
          localStorage.setItem(targetKey, JSON.stringify(leads));
        } catch (_) {}
        window.dispatchEvent(new Event('storage'));
        window.dispatchEvent(new CustomEvent('lead_call_recorded', { detail: { leadId, targetLead } }));
        window.dispatchEvent(new CustomEvent('leads_updated'));
        return true;
      }
    }
  } catch (err) {
    console.error('Failed to mark lead WhatsApp activity:', err);
  }
  return false;
}

