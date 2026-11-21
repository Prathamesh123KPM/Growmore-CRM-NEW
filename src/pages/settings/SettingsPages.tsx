import { useState } from 'react';
import PageHeader from '../../components/pages/PageHeader';
import { Building2, Users, Shield, TrendingUp, Radio, Save, Check } from 'lucide-react';
import { Badge } from '../../components/shared/Badge';
import { MetaTokenHealthBanner } from '../../components/MetaTokenHealthBanner';
import MetaCapiConfigSection from '../../components/MetaCapiConfigSection';

export function CompanySettingsPage() {
  const [profile, setProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('growmore_company_profile');
      return saved ? JSON.parse(saved) : {
        name: 'Growmore Developers Pvt. Ltd.',
        reraNo: 'P51700029384',
        phone: '+91 98765 00000',
        email: 'info@growmore.in',
        address: 'Survey No. 120, Palghar-Boisar Road, Palghar, Maharashtra — 401 404',
        gstNo: '27AAACG1234F1Z5',
        website: 'https://growmorecrm.com',
      };
    } catch {
      return {
        name: 'Growmore Developers Pvt. Ltd.',
        reraNo: 'P51700029384',
        phone: '+91 98765 00000',
        email: 'info@growmore.in',
        address: 'Survey No. 120, Palghar-Boisar Road, Palghar, Maharashtra — 401 404',
        gstNo: '27AAACG1234F1Z5',
        website: 'https://growmorecrm.com',
      };
    }
  });

  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('growmore_company_profile', JSON.stringify(profile));
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Company Legal Entity & Profile"
        subtitle="Manage legal company details, RERA registration numbers, primary office addresses, and brand logo"
        breadcrumbs={[{ label: 'Settings' }, { label: 'Company Profile' }]}
        icon={<Building2 className="w-5 h-5" />}
      />
      <form onSubmit={handleSave} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs max-w-2xl space-y-4 text-xs">
        {savedSuccess && (
          <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl font-semibold">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Company Profile saved successfully!</span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Company Legal Name</label>
            <input
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.name || ''}
              onChange={e => setProfile({ ...profile, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">RERA Reg No.</label>
            <input
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.reraNo || ''}
              onChange={e => setProfile({ ...profile, reraNo: e.target.value })}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Primary Phone</label>
            <input
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.phone || ''}
              onChange={e => setProfile({ ...profile, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Primary Email</label>
            <input
              type="email"
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.email || ''}
              onChange={e => setProfile({ ...profile, email: e.target.value })}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">GST / Tax ID</label>
            <input
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.gstNo || ''}
              onChange={e => setProfile({ ...profile, gstNo: e.target.value })}
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Website URL</label>
            <input
              type="url"
              className="w-full px-3 py-2 border rounded-xl"
              value={profile.website || ''}
              onChange={e => setProfile({ ...profile, website: e.target.value })}
            />
          </div>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Company Registered Address</label>
          <textarea
            rows={2}
            className="w-full px-3 py-2 border rounded-xl"
            value={profile.address || ''}
            onChange={e => setProfile({ ...profile, address: e.target.value })}
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className={`flex items-center gap-2 px-4 py-2 text-white font-bold rounded-xl transition-all cursor-pointer ${
              savedSuccess ? 'bg-emerald-600' : 'bg-[#00AFD1] hover:bg-[#0098b8]'
            }`}
          >
            {savedSuccess ? (
              <>
                <Check className="w-4 h-4" />
                Saved!
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Legal Entity Profile
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

import { RolesTab, UsersTab, PipelineStagesTab } from '../../components/SettingsView';

export function UsersSettingsPage() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Employees & Users Management"
        subtitle="Manage employee user accounts, invite new staff members, set designations, and toggle access status"
        breadcrumbs={[{ label: 'Settings', href: '?view=settings' }, { label: 'Users & Staff' }]}
        icon={<Users className="w-5 h-5 text-indigo-600" />}
      />
      <UsersTab />
    </div>
  );
}

export function RolesSettingsPage() {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Roles & Access Control Matrix"
        subtitle="Configure role hierarchy (Super Admin, Director, Manager, Executive, Telecaller, Accountant) and feature permissions"
        breadcrumbs={[{ label: 'Settings', href: '?view=settings' }, { label: 'Roles & Permissions' }]}
        icon={<Shield className="w-5 h-5 text-indigo-600" />}
      />
      <RolesTab />
    </div>
  );
}

export function PipelineStagesSettingsPage({
  leads = [],
  onUpdateLeads
}: {
  leads?: Lead[];
  onUpdateLeads?: (updatedLeads: Lead[]) => void;
} = {}) {
  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <PageHeader
        title="Custom Pipeline Stages Manager"
        subtitle="Customize lead pipeline stages, stage sequence, custom colors, and lead rotting thresholds"
        breadcrumbs={[{ label: 'Settings', href: '?view=settings' }, { label: 'Pipeline Stages' }]}
        icon={<TrendingUp className="w-5 h-5 text-indigo-600" />}
      />
      <PipelineStagesTab leads={leads} onUpdateLeads={onUpdateLeads} />
    </div>
  );
}

import { Table as TableIcon } from 'lucide-react';
import FormProjectMappingTable from '../../components/FormProjectMappingTable';
import { Lead, Staff } from '../../types';

export function FormMappingSettingsPage({
  currentUser,
  leads = [],
  onUpdateLeads
}: {
  currentUser?: Staff;
  leads?: Lead[];
  onUpdateLeads?: (updatedLeads: Lead[]) => void;
}) {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <PageHeader
        title="Meta Form ID → Project Mapping Table"
        subtitle="Configure real-time and historical form_id mapping rules to route incoming leads into canonical projects"
        breadcrumbs={[{ label: 'Settings' }, { label: 'Form ID Mapping' }]}
        icon={<TableIcon className="w-5 h-5 text-[#00AFD1]" />}
      />
      <FormProjectMappingTable
        currentUser={currentUser}
        leads={leads}
        onUpdateLeads={onUpdateLeads}
      />
    </div>
  );
}

export function IntegrationsSettingsPage({
  currentUser,
  leads = [],
  onUpdateLeads
}: {
  currentUser?: Staff;
  leads?: Lead[];
  onUpdateLeads?: (updatedLeads: Lead[]) => void;
}) {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'mappings' | 'capi'>('capi');

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <PageHeader
        title="Integrations & API Webhooks"
        subtitle="Configure connections for Meta Facebook Lead Ads, Conversions API (CAPI), WhatsApp Cloud API, and Form ID mappings"
        breadcrumbs={[{ label: 'Settings' }, { label: 'Integrations & Webhooks' }]}
        icon={<Radio className="w-5 h-5" />}
      />

      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('capi')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'capi'
              ? 'bg-[#00AFD1] text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>Meta Conversions API (CAPI)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('mappings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'mappings'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <TableIcon className="w-3.5 h-3.5" />
          <span>Form ID → Project Mappings</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'overview'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>API Gateways & Token Health</span>
        </button>
      </div>

      {activeSubTab === 'capi' && (
        <MetaCapiConfigSection leads={leads} />
      )}

      {activeSubTab === 'mappings' && (
        <FormProjectMappingTable
          currentUser={currentUser}
          leads={leads}
          onUpdateLeads={onUpdateLeads}
        />
      )}

      {activeSubTab === 'overview' && (
        <div className="space-y-5">
          <MetaTokenHealthBanner variant="full" />
          <div className="bg-white p-5 rounded-2xl border border-slate-200 text-xs">
            <p className="font-semibold text-emerald-600 font-bold">
              4 Active Connections: Meta Lead Ads (v26.0 System User), Meta Conversions API (CAPI), WhatsApp Business API, Twilio Telephony
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
