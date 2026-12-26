import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Upload, FileSpreadsheet, Download, X, CheckCircle2, AlertCircle,
  FileText, Users, Building2, RefreshCw, Trash2, Check, ArrowRight
} from 'lucide-react';
import { Staff, Lead } from '../types';
import {
  getConsistentProjectsList,
  getConsistentAssigneeOptions,
  getRelevantAssignableStaff,
  buildConsistentLeadAssignmentUpdate,
  resolveDefaultAssigneeForContext,
} from '../utils/leadAssignmentUtils';
import { normalizePhone10, formatPhoneWithPlus91 } from '../utils/leadDedupeAndMergeUtils';
import { sanitizeLeadInsertTimestamps } from '../utils/metaTimestampUtils';
import { formatDate, formatINR } from '../utils/formatUtils';
import {
  getAllLeadSourceOptions,
  getStoredLeadSources,
  normalizeLeadSourceValue,
  subscribeToLeadSources,
} from '../services/leadSourcesService';

export interface BulkUploadLeadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddBulkLeads: (leads: Partial<Lead>[]) => void;
  currentUser?: Staff;
  allStaff?: Staff[];
  existingLeads?: Lead[];
}

export interface ParsedLeadItem {
  name: string;
  phone: string;
  cleanPhone: string;
  email: string;
  city: string;
  budget: string;
  propertyType: string;
  project: string;
  assignedTo: string;
  source: string;
  notes: string;
  isExistingDuplicate?: boolean;
}

const COMMON_SOURCES = [
  'Bulk Upload',
  'Housing.com',
  '99acres',
  'MagicBricks',
  'Walk-in Exhibition',
  'Meta Ads',
  'Google Ads',
  'Telecalling List',
  'Channel Partner',
  'Database Campaign',
  'Website Direct'
];

export function BulkUploadLeadsModal({
  isOpen,
  onClose,
  onAddBulkLeads,
  currentUser,
  allStaff = [],
  existingLeads = []
}: BulkUploadLeadsModalProps) {
  const [activeTab, setActiveTab] = useState<'file' | 'paste'>('file');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedLeadItem[]>([]);
  const [selectedSource, setSelectedSource] = useState('Bulk Upload');
  const [selectedProject, setSelectedProject] = useState('Auto-Detect from CSV');
  const [assigneeMode, setAssigneeMode] = useState<'auto' | 'round_robin' | string>('auto');
  const [duplicateStrategy, setDuplicateStrategy] = useState<'skip' | 're_enquire' | 'allow'>('skip');
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ success: number; skipped: number; reEnquired: number } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const masterProjects = useMemo(() => getConsistentProjectsList(currentUser), [currentUser]);
  const bulkAssigneeOptions = useMemo(
    () =>
      getConsistentAssigneeOptions({
        currentUser,
        allStaff,
        projectName: selectedProject !== 'Auto-Detect from CSV' ? selectedProject : '',
        maxNames: 3,
      }),
    [currentUser, allStaff, selectedProject]
  );

  const [configuredSources, setConfiguredSources] = useState<string[]>(() => getStoredLeadSources());
  useEffect(() => subscribeToLeadSources(setConfiguredSources), []);
  const availableSources = useMemo(
    () => getAllLeadSourceOptions(existingLeads, ['Bulk Upload', ...configuredSources]),
    [existingLeads, configuredSources]
  );

  // Quick lookup of existing phones
  const existingPhoneSet = useMemo(() => {
    const s = new Set<string>();
    existingLeads.forEach(l => {
      const p10 = normalizePhone10(l.phone || '');
      if (p10) s.add(p10);
    });
    return s;
  }, [existingLeads]);

  if (!isOpen) return null;

  // 1. Download Sample CSV Template
  const handleDownloadSampleCSV = () => {
    const sampleHeaders = [
      'Full Name',
      'Phone Number',
      'Email Address',
      'City / Location',
      'Budget',
      'Property Type',
      'Project Name',
      'Assigned Executive',
      'Lead Source',
      'Notes'
    ];

    const sampleRows = [
      ['Rohan Sharma', '9820011223', 'rohan.sharma@gmail.com', 'Palghar', formatINR(3500000), '1 BHK', 'Mahadev Complex', 'Sandeep Sharma', 'Bulk Upload', 'Interested in 1 BHK with balcony'],
      ['Pooja Deshmukh', '9876543210', 'pooja.d@yahoo.com', 'Boisar', formatINR(4500000), '2 BHK', 'Shree Super Homez', 'Pooja Pandey', 'Housing.com', 'Looking for immediate possession'],
      ['Vikram Patel', '9123456780', 'vikram.p@outlook.com', 'Virar', formatINR(5500000), '2 BHK', 'Joyville Virar', 'Arvind Sharma', 'Walk-in Exhibition', 'Met at Virar Property Expo'],
      ['Anita Gupta', '9988776655', 'anita.gupta@gmail.com', 'Saphale', formatINR(3000000), '1 BHK', 'Trinity Villa', 'Nandani Yadav', 'Portal Export', 'Budget flexible up to 35L']
    ];

    const csvContent = [
      sampleHeaders.join(','),
      ...sampleRows.map(r => r.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'growmore_bulk_leads_sample.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // 2. Intelligent CSV/TSV Parser with Column Normalization
  const parseRawText = (text: string, srcFileName = 'pasted_data.csv', sizeStr = '') => {
    setParseError(null);
    setResultMsg(null);

    const rawLines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (rawLines.length === 0) {
      setParseError('The file or text is empty.');
      setParsedRows([]);
      return;
    }

    if (rawLines.length === 1) {
      setParseError('Only header row was found. Please add data rows with leads.');
      setParsedRows([]);
      return;
    }

    // Determine delimiter: comma, tab, or semicolon
    const firstLine = rawLines[0];
    let delimiter = ',';
    const commaCount = (firstLine.match(/,/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;
    const semiCount = (firstLine.match(/;/g) || []).length;

    if (tabCount > commaCount && tabCount > semiCount) delimiter = '\t';
    else if (semiCount > commaCount && semiCount > tabCount) delimiter = ';';

    const splitRow = (rowStr: string): string[] => {
      if (delimiter === '\t') {
        return rowStr.split('\t').map(c => c.trim().replace(/^"|"$/g, ''));
      }
      // Regex for CSV split handling quotes
      const regex = new RegExp(`(?:^|${delimiter})(?:"([^"]*(?:""[^"]*)*)"|([^"${delimiter}]*))`, 'g');
      const entries: string[] = [];
      let match;
      while ((match = regex.exec(rowStr)) !== null) {
        let val = match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2];
        entries.push((val || '').trim());
      }
      return entries;
    };

    const headerTokens = splitRow(rawLines[0]).map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

    // Helper to find header column index
    const findColIndex = (...candidates: string[]): number => {
      for (const cand of candidates) {
        const cleanCand = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
        const idx = headerTokens.findIndex(h => h.includes(cleanCand));
        if (idx !== -1) return idx;
      }
      return -1;
    };

    const nameIdx = findColIndex('fullname', 'customername', 'clientname', 'leadname', 'name', 'client', 'customer');
    const phoneIdx = findColIndex('phonenumber', 'mobilenumber', 'contactnumber', 'phone', 'mobile', 'contact', 'cell', 'tel');
    const emailIdx = findColIndex('emailaddress', 'email', 'mail');
    const cityIdx = findColIndex('city', 'location', 'branch', 'region', 'area');
    const budgetIdx = findColIndex('budgetrange', 'budget', 'price', 'cost');
    const propIdx = findColIndex('propertytype', 'bhk', 'configuration', 'type', 'requirement');
    const projIdx = findColIndex('projectname', 'interestedproject', 'project', 'property');
    const execIdx = findColIndex('assignedexecutive', 'assignedto', 'executive', 'agent', 'staff');
    const srcIdx = findColIndex('leadsource', 'source', 'campaign');
    const notesIdx = findColIndex('notes', 'remark', 'remarks', 'comments', 'comment');

    const parsed: ParsedLeadItem[] = [];

    for (let i = 1; i < rawLines.length; i++) {
      const cols = splitRow(rawLines[i]);
      if (cols.length === 0 || cols.every(c => !c)) continue;

      const rawName = nameIdx !== -1 && cols[nameIdx] ? cols[nameIdx] : (cols[0] || `Lead ${i}`);
      const rawPhone = phoneIdx !== -1 && cols[phoneIdx] ? cols[phoneIdx] : (cols[1] || '');
      const rawEmail = emailIdx !== -1 && cols[emailIdx] ? cols[emailIdx] : '';
      const rawCity = cityIdx !== -1 && cols[cityIdx] ? cols[cityIdx] : 'Palghar';
      const rawBudget = budgetIdx !== -1 && cols[budgetIdx] ? cols[budgetIdx] : '₹35 Lakhs';
      const rawProp = propIdx !== -1 && cols[propIdx] ? cols[propIdx] : '1 BHK';
      const rawProject = projIdx !== -1 && cols[projIdx] ? cols[projIdx] : 'Mahadev Complex';
      const rawExec = execIdx !== -1 && cols[execIdx] ? cols[execIdx] : '';
      const rawSource = srcIdx !== -1 && cols[srcIdx] ? cols[srcIdx] : selectedSource;
      const rawNotes = notesIdx !== -1 && cols[notesIdx] ? cols[notesIdx] : '';

      const p10 = normalizePhone10(rawPhone);
      const isDup = p10 ? existingPhoneSet.has(p10) : false;

      parsed.push({
        name: rawName.trim(),
        phone: rawPhone ? (p10 ? formatPhoneWithPlus91(p10) : rawPhone.trim()) : '',
        cleanPhone: p10,
        email: rawEmail.trim(),
        city: rawCity.trim(),
        budget: rawBudget.trim(),
        propertyType: rawProp.trim(),
        project: rawProject.trim(),
        assignedTo: rawExec.trim(),
        source: rawSource.trim(),
        notes: rawNotes.trim(),
        isExistingDuplicate: isDup
      });
    }

    if (parsed.length === 0) {
      setParseError('Could not parse any valid lead records from the provided data.');
      setParsedRows([]);
      return;
    }

    setFileName(srcFileName);
    setFileSize(sizeStr);
    setParsedRows(parsed);
  };

  // 3. Handle File Input Change
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = String(event.target?.result || '');
      const sizeKb = `${(f.size / 1024).toFixed(1)} KB`;
      parseRawText(text, f.name, sizeKb);
    };
    reader.readAsText(f);
  };

  // 4. Handle Drag & Drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = String(event.target?.result || '');
      const sizeKb = `${(f.size / 1024).toFixed(1)} KB`;
      parseRawText(text, f.name, sizeKb);
    };
    reader.readAsText(f);
  };

  // 5. Handle Pasted CSV Parsing
  const handleParsePasted = () => {
    if (!pastedText.trim()) {
      setParseError('Please paste CSV data rows first.');
      return;
    }
    parseRawText(pastedText, 'pasted_leads.csv', `${(pastedText.length / 1024).toFixed(1)} KB`);
  };

  // 6. Clear Current Selection
  const handleReset = () => {
    setFileName('');
    setFileSize('');
    setPastedText('');
    setParsedRows([]);
    setResultMsg(null);
    setParseError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // 7. Execute Real Bulk Import
  const handleExecuteImport = () => {
    if (parsedRows.length === 0) return;

    setIsProcessing(true);

    setTimeout(() => {
      let successCount = 0;
      let skippedCount = 0;
      let reEnquiredCount = 0;

      const leadsToEmit: Partial<Lead>[] = [];
      const staffList = getRelevantAssignableStaff({
        currentUser,
        allStaff,
        projectName: selectedProject !== 'Auto-Detect from CSV' ? selectedProject : '',
        maxNames: 3,
      });

      parsedRows.forEach((row, idx) => {
        // Duplicate Check
        if (row.isExistingDuplicate) {
          if (duplicateStrategy === 'skip') {
            skippedCount++;
            return;
          } else if (duplicateStrategy === 're_enquire') {
            reEnquiredCount++;
            // We still emit it as re-enquiry so dedupe pipeline attaches activity
          }
        }

        successCount++;

        // Project Resolution
        let finalProject = row.project;
        if (selectedProject !== 'Auto-Detect from CSV' && selectedProject) {
          finalProject = selectedProject;
        }
        const resolvedProject = finalProject || masterProjects[0] || 'Mahadev Complex';

        // Staff Assignment Resolution
        let assignedStaffObj: Staff | null = null;

        if (assigneeMode === 'round_robin' && staffList.length > 0) {
          assignedStaffObj = staffList[idx % staffList.length];
        } else if (assigneeMode !== 'auto' && assigneeMode) {
          assignedStaffObj =
            allStaff.find(s => s.id === assigneeMode || s.name === assigneeMode) ||
            staffList.find(s => s.id === assigneeMode || s.name === assigneeMode) ||
            null;
        } else if (row.assignedTo) {
          const rowNameLower = row.assignedTo.trim().toLowerCase();
          assignedStaffObj =
            allStaff.find(s => s.name.trim().toLowerCase() === rowNameLower) || null;
        }

        if (!assignedStaffObj && assigneeMode !== 'auto') {
          const defaultId = resolveDefaultAssigneeForContext({
            currentUser,
            allStaff,
            projectName: resolvedProject,
            maxNames: 3,
          });
          assignedStaffObj = allStaff.find(s => s.id === defaultId) || null;
        }

        const assignmentFields = assignedStaffObj
          ? buildConsistentLeadAssignmentUpdate({
              projectInterested: resolvedProject,
              targetStaff: assignedStaffObj,
              leadBranch: row.city,
            })
          : {
              assignedStaffId: 'unassigned',
              assignedTo: row.assignedTo || 'Unassigned',
              projectInterested: resolvedProject,
              project: resolvedProject,
              branch: row.city || 'Palghar',
              telecallerStaffId: '',
              telecallerName: '',
              isManuallyAssigned: false,
              transferLocked: false,
            };

        const now = new Date();
        const todayDate = now.toISOString().split('T')[0];
        const formattedFetchedAt = formatDate(now);

        const baseSeq = (existingLeads || []).reduce((max: number, l: any) => {
          const s = (l.seqNumber && l.seqNumber > 0 && l.seqNumber < 100000) ? l.seqNumber : 0;
          const d = (l.displayId && /^\d{1,5}$/.test(String(l.displayId).trim())) ? parseInt(String(l.displayId).trim(), 10) : 0;
          return Math.max(max, s, d);
        }, 0);
        const seqNum = Math.max(baseSeq, (existingLeads || []).length) + idx + 1;
        const seqStr = String(seqNum);

        const newLeadObj: Partial<Lead> = sanitizeLeadInsertTimestamps({
          id: seqStr,
          displayId: seqStr,
          displayIdCompact: seqStr,
          seqNumber: seqNum,
          seqStr: seqStr,
          name: row.name || 'Bulk Upload Lead',
          phone: row.phone || `+91 98000 ${Math.floor(10000 + Math.random() * 90000)}`,
          email: row.email || (row.name ? `${row.name.toLowerCase().replace(/[^a-z0-9]/g, '.')}@lead.crm` : ''),
          city: row.city || assignmentFields.branch || 'Palghar',
          budget: row.budget || '₹35 Lakhs',
          propertyType: row.propertyType || '1 BHK',
          source: normalizeLeadSourceValue(row.source || selectedSource, { fallback: 'Bulk Upload' }),
          leadSource: normalizeLeadSourceValue(row.source || selectedSource, { fallback: 'Bulk Upload' }),
          campaign: normalizeLeadSourceValue(row.source || selectedSource, { fallback: 'Bulk Lead Ingestion' }),
          ...assignmentFields,
          status: 'Prospect',
          priority: 'High',
          createdDate: todayDate,
          fetchedAt: formattedFetchedAt,
          notes: row.notes
            ? `${row.notes} (Bulk Uploaded via ${fileName || 'CSV'} by ${currentUser?.name || 'Admin'})`
            : `Bulk Uploaded via ${fileName || 'CSV'} on ${formattedFetchedAt} by ${currentUser?.name || 'Admin'}`
        });

        leadsToEmit.push(newLeadObj);
      });

      if (leadsToEmit.length > 0) {
        onAddBulkLeads(leadsToEmit);
      }

      setIsProcessing(false);
      setResultMsg({
        success: successCount,
        skipped: skippedCount,
        reEnquired: reEnquiredCount
      });
    }, 400);
  };

  const dupCount = useMemo(() => parsedRows.filter(r => r.isExistingDuplicate).length, [parsedRows]);
  const newCount = parsedRows.length - dupCount;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[92vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150 font-sans">
        {/* Modal Header */}
        <div className="px-6 py-4.5 bg-gradient-to-r from-slate-900 via-slate-800 to-cyan-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#00AFD1]/20 border border-[#00AFD1]/40 flex items-center justify-center text-[#00AFD1] shadow-xs">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight text-white flex items-center gap-2">
                <span>Upload Bulk Leads</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#00AFD1] text-white">
                  1-Click CRM Ingestion
                </span>
              </h3>
              <p className="text-xs text-slate-300">
                Import multiple leads from CSV / Excel with auto routing & phone deduplication
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSampleCSV}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-xl border border-white/20 flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Download standard CSV sample template with correct column names"
            >
              <Download className="w-3.5 h-3.5 text-[#00AFD1]" />
              <span className="hidden sm:inline">Sample CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Result Alert if successfully completed */}
          {resultMsg && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-2xl space-y-2 animate-in fade-in">
              <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300 font-black text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>Bulk Lead Upload Successful!</span>
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 pl-7 space-y-1">
                <p>✅ <strong>{resultMsg.success}</strong> leads successfully imported and routed into the CRM.</p>
                {resultMsg.skipped > 0 && (
                  <p>• <strong>{resultMsg.skipped}</strong> existing duplicate phone numbers were skipped.</p>
                )}
                {resultMsg.reEnquired > 0 && (
                  <p>🔄 <strong>{resultMsg.reEnquired}</strong> re-enquiries were tagged on matching existing leads.</p>
                )}
              </div>
              <div className="pt-2 pl-7 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-xs"
                >
                  Done & View Leads
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Upload Another File
                </button>
              </div>
            </div>
          )}

          {/* Parse Error Notification */}
          {parseError && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 rounded-2xl text-xs font-bold flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Upload Method Tabs */}
          {!resultMsg && (
            <>
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('file')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'file'
                        ? 'bg-[#00AFD1] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    📁 Upload CSV / Excel File
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('paste')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'paste'
                        ? 'bg-[#00AFD1] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    📋 Paste CSV / Clipboard Text
                  </button>
                </div>

                {parsedRows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear Data
                  </button>
                )}
              </div>

              {/* Tab 1: File Dropzone */}
              {activeTab === 'file' && !fileName && (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#00AFD1] dark:hover:border-[#00AFD1] bg-slate-50/70 dark:bg-slate-800/40 hover:bg-[#00AFD1]/5 rounded-3xl p-8 text-center cursor-pointer transition-all group"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,.tsv"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                  <div className="w-14 h-14 rounded-2xl bg-cyan-100 dark:bg-cyan-950/60 text-[#00AFD1] mx-auto flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    Click to select CSV file, or drag and drop here
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Supported formats: <strong className="text-slate-700 dark:text-slate-300">.csv, .tsv, .txt</strong>. Columns are auto-detected (Name, Phone, Email, Project, Budget, City).
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#00AFD1] text-white text-xs font-bold rounded-xl shadow-xs group-hover:bg-[#009bb8] transition-colors">
                    <Upload className="w-3.5 h-3.5" /> Browse Computer
                  </div>
                </div>
              )}

              {/* Selected File Card */}
              {activeTab === 'file' && fileName && (
                <div className="p-4 rounded-2xl bg-cyan-50/70 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#00AFD1] text-white flex items-center justify-center font-bold">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-900 dark:text-white">{fileName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                        Size: {fileSize || 'Standard'} &bull; <strong className="text-[#00AFD1]">{parsedRows.length} Leads detected</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Remove file"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Tab 2: Paste Raw CSV Text */}
              {activeTab === 'paste' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Paste CSV Data (Include Header Row)
                  </label>
                  <textarea
                    rows={5}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder="Full Name, Phone Number, Email, City, Budget, Property Type, Project Name&#10;Rohan Sharma, 9820011223, rohan@gmail.com, Palghar, 35 Lakhs, 1 BHK, Mahadev Complex&#10;Pooja Deshmukh, 9876543210, pooja@yahoo.com, Boisar, 45 Lakhs, 2 BHK, Shree Super Homez"
                    className="w-full text-xs font-mono p-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:border-[#00AFD1] focus:bg-white dark:focus:bg-slate-900 resize-none text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParsePasted}
                      className="px-4 py-2 bg-[#00AFD1] hover:bg-[#009bb8] text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-xs"
                    >
                      Parse Pasted Leads ({pastedText ? pastedText.split('\n').filter(Boolean).length - 1 : 0})
                    </button>
                  </div>
                </div>
              )}

              {/* Upload Configuration Controls */}
              {parsedRows.length > 0 && (
                <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    ⚙️ Ingestion & Routing Settings
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Source Selector */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Lead Source
                      </label>
                      <select
                        value={selectedSource}
                        onChange={(e) => setSelectedSource(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:border-[#00AFD1]"
                      >
                        {availableSources.map(src => (
                          <option key={src} value={src}>{src}</option>
                        ))}
                      </select>
                    </div>

                    {/* Default Project Override */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Target Project
                      </label>
                      <select
                        value={selectedProject}
                        onChange={(e) => setSelectedProject(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:border-[#00AFD1]"
                      >
                        <option value="Auto-Detect from CSV">Auto-Detect from CSV</option>
                        {masterProjects.map(proj => (
                          <option key={proj} value={proj}>{proj}</option>
                        ))}
                      </select>
                    </div>

                    {/* Assignee / Routing Rule */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Executive Assignment
                      </label>
                      <select
                        value={assigneeMode}
                        onChange={(e) => setAssigneeMode(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:border-[#00AFD1]"
                      >
                        <option value="auto">Automatic Routing Rules</option>
                        <option value="round_robin">Round Robin (Relevant Sales Team)</option>
                        {bulkAssigneeOptions.map(opt => (
                          <option key={opt.id} value={opt.id}>{opt.label} ({opt.sub})</option>
                        ))}
                      </select>
                    </div>

                    {/* Duplicate Strategy */}
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Duplicate Strategy
                      </label>
                      <select
                        value={duplicateStrategy}
                        onChange={(e) => setDuplicateStrategy(e.target.value as any)}
                        className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:border-[#00AFD1]"
                      >
                        <option value="skip">Skip Existing Phone Numbers</option>
                        <option value="re_enquire">Attach as Re-Enquiry</option>
                        <option value="allow">Allow All (Force Ingest)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Data Preview Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        Live Preview ({parsedRows.length} Leads)
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-100 text-[#00AFD1]">
                        {newCount} New
                      </span>
                      {dupCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                          {dupCount} Existing in CRM
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Showing first {Math.min(5, parsedRows.length)} rows
                    </span>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs">
                    <div className="overflow-x-auto max-h-52">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-slate-800 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                            <th className="p-2.5">#</th>
                            <th className="p-2.5">Name</th>
                            <th className="p-2.5">Phone Number</th>
                            <th className="p-2.5">Email</th>
                            <th className="p-2.5">City / Loc</th>
                            <th className="p-2.5">Project</th>
                            <th className="p-2.5">Budget</th>
                            <th className="p-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {parsedRows.slice(0, 6).map((r, i) => (
                            <tr key={i} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                              <td className="p-2.5 text-slate-400 font-mono text-[10px]">{i + 1}</td>
                              <td className="p-2.5 font-bold text-slate-900 dark:text-slate-100">{r.name}</td>
                              <td className="p-2.5 font-mono text-slate-700 dark:text-slate-300">
                                {r.phone || <span className="text-rose-400">Missing</span>}
                              </td>
                              <td className="p-2.5 text-slate-500 truncate max-w-[120px]">{r.email || '-'}</td>
                              <td className="p-2.5 text-slate-700 dark:text-slate-300">{r.city}</td>
                              <td className="p-2.5 font-medium text-slate-800 dark:text-slate-200">{r.project}</td>
                              <td className="p-2.5 text-slate-600 dark:text-slate-400">{r.budget ? formatINR(r.budget) : '—'}</td>
                              <td className="p-2.5">
                                {r.isExistingDuplicate ? (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-100 text-amber-800">
                                    Existing
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-emerald-100 text-emerald-800">
                                    New
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500">
            {parsedRows.length > 0 ? (
              <span>Ready to import <strong className="text-slate-900 dark:text-white">{parsedRows.length}</strong> leads</span>
            ) : (
              <span>Choose a CSV file or paste lead records to begin</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing}
              className="px-4 py-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              Cancel
            </button>

            {parsedRows.length > 0 && !resultMsg && (
              <button
                type="button"
                onClick={handleExecuteImport}
                disabled={isProcessing}
                className="px-5 py-2 bg-gradient-to-r from-[#00AFD1] to-[#009bb8] hover:from-[#009bb8] hover:to-[#0089a3] text-white font-black text-xs rounded-xl shadow-md flex items-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Importing Leads...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload & Import ({parsedRows.length}) Leads</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
