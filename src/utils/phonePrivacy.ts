import { Staff } from '../types';

export interface PhoneMaskingConfig {
  enableGlobalStaffMasking: boolean; // Hide phone for non-admin staff globally
  maskedCampaigns: string[]; // Specific campaigns where lead phone numbers are hidden
  maskAllCampaigns: boolean; // Mask phone for ALL campaigns
  maskedLeadIds: string[]; // Specific lead IDs where phone is masked
  allowedRoles: string[]; // Roles that can view full unmasked phone numbers
}

const DEFAULT_CONFIG: PhoneMaskingConfig = {
  enableGlobalStaffMasking: false,
  maskedCampaigns: ['Meta Ads Campaign', 'Facebook Ads', 'Instagram Leads', 'Housing.com'],
  maskAllCampaigns: false,
  maskedLeadIds: [],
  allowedRoles: ['Super Admin', 'Admin', 'Director', 'Sales Manager', 'Branch Manager', 'Branch Head']
};

export const STORAGE_KEY = 'boss_crm_phone_masking_config';

export function getStoredPhoneMaskingConfig(): PhoneMaskingConfig {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
      }
    }
  } catch (err) {
    console.error('Error loading phone masking config:', err);
  }
  return DEFAULT_CONFIG;
}

export function savePhoneMaskingConfig(config: PhoneMaskingConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    }
  } catch (err) {
    console.error('Error saving phone masking config:', err);
  }
}

export function isUserPrivilegedToViewPhone(currentUser?: Staff | null): boolean {
  if (!currentUser) return false;
  const role = (currentUser.role || '').toLowerCase();
  const desig = (currentUser.designation || '').toLowerCase();
  const name = (currentUser.name || '').toLowerCase();

  if (
    role.includes('admin') ||
    role.includes('director') ||
    role.includes('manager') ||
    desig.includes('head') ||
    desig.includes('manager') ||
    currentUser.id === 'emp_1' ||
    currentUser.id === 'emp_2' ||
    name.includes('sandeep sharma')
  ) {
    return true;
  }

  return false;
}

export function isPhoneMaskedForLead(
  campaign?: string,
  leadId?: string,
  currentUser?: Staff | null,
  configOverride?: PhoneMaskingConfig
): boolean {
  // Privileged users (Admins / Managers) can always see full numbers
  if (isUserPrivilegedToViewPhone(currentUser)) {
    return false;
  }

  const config = configOverride || getStoredPhoneMaskingConfig();

  // Check if global staff masking is enabled
  if (config.enableGlobalStaffMasking || config.maskAllCampaigns) {
    return true;
  }

  // Check if lead ID is specifically masked
  if (leadId && config.maskedLeadIds.includes(leadId)) {
    return true;
  }

  // Check if campaign is in masked list
  if (campaign) {
    const campLower = campaign.toLowerCase().trim();
    const isCampaignMasked = config.maskedCampaigns.some(c => 
      c.toLowerCase().trim() === campLower || campLower.includes(c.toLowerCase().trim())
    );
    if (isCampaignMasked) {
      return true;
    }
  }

  return false;
}

export function formatPhoneDisplay(
  phone: string | undefined,
  campaign?: string,
  leadId?: string,
  currentUser?: Staff | null,
  configOverride?: PhoneMaskingConfig
): string {
  if (!phone || phone === 'N/A') return 'N/A';
  const trimmed = phone.trim();
  if (trimmed === '+91' || trimmed === '+91-' || trimmed === '91' || trimmed === '+91 ') return 'N/A';

  const cleanDigits = phone.replace(/[^0-9]/g, '');
  if (cleanDigits.length < 7) return 'N/A';

  const isMasked = isPhoneMaskedForLead(campaign, leadId, currentUser, configOverride);

  if (!isMasked) {
    return phone;
  }

  // Clean raw digits
  if (cleanDigits.length >= 10) {
    const last3 = cleanDigits.slice(-3);
    const first2 = cleanDigits.slice(0, 2);
    return `+91 ${first2}*** ***${last3}`;
  }

  return `+91 98*** ***18`;
}

export function handleProtectedCallClick(
  e: { preventDefault: () => void; stopPropagation: () => void },
  isMasked: boolean
): boolean {
  if (isMasked) {
    e.preventDefault();
    e.stopPropagation();
    alert('🔒 Phone Number Masking Enforced.\n\nCalling access is restricted for masked/protected lead numbers by Super Admin privacy policy.');
    return true;
  }
  return false;
}

export function handleProtectedWhatsAppClick(
  e: { preventDefault: () => void; stopPropagation: () => void },
  isMasked: boolean
): boolean {
  if (isMasked) {
    e.preventDefault();
    e.stopPropagation();
    alert('🔒 Phone Number Masking Enforced.\n\nWhatsApp chat access is restricted for masked/protected lead numbers by Super Admin privacy policy.');
    return true;
  }
  return false;
}

