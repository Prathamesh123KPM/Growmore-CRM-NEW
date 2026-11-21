import React, { useState, useEffect } from 'react';
import { formatTimeOnly } from '../utils/formatUtils';
import { 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  Settings2, 
  Radio, 
  Clock, 
  ShieldCheck, 
  RefreshCw, 
  ExternalLink,
  ChevronRight,
  Code
} from 'lucide-react';
import { 
  getMetaCapiConfig, 
  saveMetaCapiConfig, 
  sendMetaCapiEvent, 
  buildMetaCapiPayloadForLead, 
  getCapiLogs, 
  MetaCapiConfig, 
  CapiLogEntry 
} from '../services/metaCapiService';
import { getMetaAccessToken } from '../services/metaApiService';
import { Lead } from '../types';
import { isDemoModeAllowed } from '../utils/envUtils';

interface MetaCapiConfigSectionProps {
  leads?: Lead[];
}

export function MetaCapiConfigSection({ leads = [] }: MetaCapiConfigSectionProps) {
  const [config, setConfig] = useState<MetaCapiConfig>(getMetaCapiConfig);
  const [isSaved, setIsSaved] = useState(false);
  const [testLeadPhone, setTestLeadPhone] = useState('9876543210');
  const [testLeadEmail, setTestLeadEmail] = useState('lead@example.com');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; raw?: any } | null>(null);
  const [logs, setLogs] = useState<CapiLogEntry[]>([]);
  const [viewPayloadModal, setViewPayloadModal] = useState<any | null>(null);

  useEffect(() => {
    setLogs(getCapiLogs());
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveMetaCapiConfig(config);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const handleTestPayload = async () => {
    setIsTesting(true);
    setTestResult(null);

    const testLead: Partial<Lead> = {
      name: 'Meta CAPI Verification Lead',
      phone: testLeadPhone,
      email: testLeadEmail,
      project: 'Growmore CRM CAPI Test',
      status: 'New'
    };

    try {
      const payload = await buildMetaCapiPayloadForLead(testLead);
      const res = await sendMetaCapiEvent(payload, {
        name: testLead.name,
        phone: testLead.phone
      });

      if (res.success) {
        setTestResult({
          success: true,
          message: `Success! Meta accepted the lead conversion event. Events received: ${res.data?.events_received || 1}`,
          raw: res.data
        });
      } else {
        setTestResult({
          success: false,
          message: res.error || 'Failed to dispatch Meta CAPI event. Please check Dataset ID and permissions.',
          raw: res.error
        });
      }
      setLogs(getCapiLogs());
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'An unexpected error occurred during test dispatch.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const currentToken = getMetaAccessToken();
  const tokenMasked = currentToken ? `${currentToken.slice(0, 14)}...${currentToken.slice(-8)}` : 'Not Configured';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Meta Conversions API (CAPI) — CRM Offline Leads</h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${config.enabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500'}`}>
                {config.enabled ? '● Active' : '○ Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Send server-side lead conversion payloads (SHA-256 hashed email & phone) to Meta Pixel/Dataset to optimize your ad targeting.
            </p>
          </div>
        </div>

        <a
          href="https://business.facebook.com/events_manager2/list/dataset"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-[#00AFD1] hover:underline font-bold flex items-center gap-1"
        >
          <span>Meta Events Manager</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      <div className="p-6 space-y-6">
        {/* Settings Form */}
        <form onSubmit={handleSave} className="space-y-4 max-w-3xl">
          {isSaved && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Conversions API configuration saved successfully!</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Meta Dataset ID / Pixel ID <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. 729926778510952 or your Dataset ID"
                value={config.datasetId}
                onChange={e => setConfig({ ...config, datasetId: e.target.value.trim() })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#00AFD1] focus:outline-none font-mono"
                required
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Find this in <strong>Meta Events Manager → Data Sources → Your Dataset/Pixel → Settings</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Test Event Code (Optional for testing)
              </label>
              <input
                type="text"
                placeholder="e.g. TEST12345"
                value={config.testEventCode || ''}
                onChange={e => setConfig({ ...config, testEventCode: e.target.value.trim() })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#00AFD1] focus:outline-none font-mono uppercase"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Copy from <strong>Events Manager → Test Events</strong> tab to verify without affecting production ad models.
              </p>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-semibold text-slate-700">Meta Access Token:</span>
              <span className="text-xs font-mono text-slate-500">{tokenMasked}</span>
            </div>
            <span className="text-[11px] font-bold text-emerald-600">✓ System User Token Active</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={e => setConfig({ ...config, enabled: e.target.checked })}
                className="w-4 h-4 text-[#00AFD1] rounded border-slate-300 focus:ring-[#00AFD1]"
              />
              <span className="text-xs font-bold text-slate-800">Enable Meta CAPI Integration</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.autoSyncOnAdd}
                onChange={e => setConfig({ ...config, autoSyncOnAdd: e.target.checked })}
                className="w-4 h-4 text-[#00AFD1] rounded border-slate-300 focus:ring-[#00AFD1]"
              />
              <span className="text-xs font-bold text-slate-800">Auto-send event whenever a new Lead is created in CRM</span>
            </label>

            <button
              type="submit"
              className="ml-auto px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Save Configuration</span>
            </button>
          </div>
        </form>

        <hr className="border-slate-200" />

        {/* Live Payload Test Tool */}
        {isDemoModeAllowed() && (
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-800">Send Test "Lead" Event Payload to Meta</h4>
                <p className="text-[11px] text-slate-500">
                  Dispatches the exact SHA-256 hashed JSON structure to your Meta Dataset ID to confirm end-to-end delivery.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestPayload}
                disabled={isTesting || !config.datasetId}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer ${
                  isTesting || !config.datasetId ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#00AFD1] hover:bg-[#009bb8]'
                }`}
              >
                {isTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{isTesting ? 'Sending to Meta...' : 'Send Test Lead Event'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Sample Test Phone</label>
                <input
                  type="text"
                  value={testLeadPhone}
                  onChange={e => setTestLeadPhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
                  placeholder="10-digit phone"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Sample Test Email</label>
                <input
                  type="email"
                  value={testLeadEmail}
                  onChange={e => setTestLeadEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-xs"
                  placeholder="email@example.com"
                />
              </div>
            </div>

            {testResult && (
              <div className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                testResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                {testResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />}
                <div>
                  <p className="font-bold">{testResult.message}</p>
                  {testResult.raw && (
                    <pre className="text-[10px] font-mono mt-1 p-2 bg-white/70 rounded border border-current/20 overflow-x-auto">
                      {JSON.stringify(testResult.raw, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Recent Dispatch History Log */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Recent Conversions API Dispatch Logs</span>
            </h4>
            <span className="text-[11px] text-slate-400">Latest {logs.length} dispatches</span>
          </div>

          {logs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No Meta CAPI conversion events sent yet. Add a lead or trigger the test button above.
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-[11px] text-slate-500 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">Timestamp</th>
                    <th className="py-2 px-3">Lead / Target</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3 text-right">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.slice(0, 10).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/50">
                      <td className="py-2 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {formatTimeOnly(log.timestamp)}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">
                        {log.leadName || 'Manual Test'} {log.leadPhone && <span className="text-slate-400 text-[11px] font-normal">({log.leadPhone})</span>}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.success ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {log.success ? '✓ Delivered' : '✕ Failed'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setViewPayloadModal(log.payloadSent)}
                          className="text-[11px] text-[#00AFD1] hover:underline font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Code className="w-3 h-3" />
                          <span>View JSON</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Payload Modal */}
      {viewPayloadModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
                <Code className="w-4 h-4 text-[#00AFD1]" />
                <span>Meta CAPI Payload Dispatched</span>
              </h3>
              <button
                type="button"
                onClick={() => setViewPayloadModal(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <pre className="p-3 bg-slate-900 text-emerald-400 rounded-xl text-[11px] font-mono overflow-auto max-h-80">
              {JSON.stringify(viewPayloadModal, null, 2)}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewPayloadModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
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
export default MetaCapiConfigSection;
