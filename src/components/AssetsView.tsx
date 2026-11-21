import React, { useState, useMemo } from 'react';
import {
  Folder, File, FileText, Image, Film, Download, Search,
  Grid3X3, List, Upload, Plus, FolderPlus, Tag, Eye,
  Share2, Trash2, MoreHorizontal, ChevronRight, Filter,
  HardDrive, Clock, User, Lock, Globe, Building2,
  FileSpreadsheet, Presentation, X,
} from 'lucide-react';
import { EmptyState } from './shared/EmptyState';
import { Modal, Field, inputCls } from './shared/Modal';
import { formatDateOnly } from '../utils/formatUtils';

// ── Types ──────────────────────────────────────────────────────────────────────
type AssetType = 'pdf' | 'image' | 'video' | 'xlsx' | 'doc' | 'pptx';
type AccessLevel = 'public' | 'team' | 'private';

interface AssetFolder {
  id: string;
  name: string;
  count: number;
  size: string;
}

interface Asset {
  id: string;
  name: string;
  type: AssetType;
  size: string;
  sizeBytes: number;
  folder: string;
  folderId: string;
  project?: string;
  tags: string[];
  uploadedBy: string;
  uploadedAt: string;
  access: AccessLevel;
  downloads: number;
  thumbnail?: string;
}

// ── Mock Data ──────────────────────────────────────────────────────────────────
const FOLDERS: AssetFolder[] = [
  { id: 'f_all', name: 'All Assets', count: 42, size: '1.8 GB' },
  { id: 'f_brochures', name: 'Brochures', count: 12, size: '380 MB' },
  { id: 'f_floor', name: 'Floor Plans', count: 8, size: '120 MB' },
  { id: 'f_price', name: 'Price Lists', count: 6, size: '18 MB' },
  { id: 'f_legal', name: 'Legal Documents', count: 5, size: '22 MB' },
  { id: 'f_gallery', name: 'Project Gallery', count: 9, size: '1.1 GB' },
  { id: 'f_videos', name: 'Videos', count: 2, size: '200 MB' },
];

const MOCK_ASSETS: Asset[] = [
  { id: 'a1', name: 'Boisar Township — Project Brochure 2026.pdf', type: 'pdf', size: '18.4 MB', sizeBytes: 18400000, folder: 'Brochures', folderId: 'f_brochures', project: 'Boisar Township', tags: ['brochure', 'boisar'], uploadedBy: 'Raj Kumar', uploadedAt: '2026-07-20', access: 'public', downloads: 142 },
  { id: 'a2', name: 'Virar Skyrise — Tower B Floor Plans.pdf', type: 'pdf', size: '8.2 MB', sizeBytes: 8200000, folder: 'Floor Plans', folderId: 'f_floor', project: 'Virar Skyrise', tags: ['floor-plan', 'virar', '3bhk'], uploadedBy: 'Sneha Patel', uploadedAt: '2026-07-18', access: 'team', downloads: 67 },
  { id: 'a3', name: 'Growmore Heights — Cost Sheet July 2026.xlsx', type: 'xlsx', size: '2.1 MB', sizeBytes: 2100000, folder: 'Price Lists', folderId: 'f_price', project: 'Growmore Heights', tags: ['price-list', 'growmore'], uploadedBy: 'Meera Singh', uploadedAt: '2026-07-15', access: 'team', downloads: 89 },
  { id: 'a4', name: 'Boisar Township RERA Certificate.pdf', type: 'pdf', size: '1.8 MB', sizeBytes: 1800000, folder: 'Legal Documents', folderId: 'f_legal', project: 'Boisar Township', tags: ['rera', 'legal', 'boisar'], uploadedBy: 'Sandeep Sharma', uploadedAt: '2026-06-01', access: 'private', downloads: 12 },
  { id: 'a5', name: 'Growmore Heights — Aerial View Gallery.jpg', type: 'image', size: '6.8 MB', sizeBytes: 6800000, folder: 'Project Gallery', folderId: 'f_gallery', project: 'Growmore Heights', tags: ['gallery', 'aerial', 'growmore'], uploadedBy: 'Raj Kumar', uploadedAt: '2026-07-10', access: 'public', downloads: 201 },
  { id: 'a6', name: 'Virar Skyrise — Walkthrough Video 4K.mp4', type: 'video', size: '180 MB', sizeBytes: 188743680, folder: 'Videos', folderId: 'f_videos', project: 'Virar Skyrise', tags: ['video', 'walkthrough', 'virar'], uploadedBy: 'Marketing Team', uploadedAt: '2026-07-05', access: 'public', downloads: 54 },
  { id: 'a7', name: 'Palghar Residency Brochure Q3 2026.pdf', type: 'pdf', size: '14.2 MB', sizeBytes: 14200000, folder: 'Brochures', folderId: 'f_brochures', project: 'Palghar Residency', tags: ['brochure', 'palghar'], uploadedBy: 'Sneha Patel', uploadedAt: '2026-07-22', access: 'public', downloads: 38 },
  { id: 'a8', name: 'Boisar Township — Ground Floor Plan.pdf', type: 'pdf', size: '4.5 MB', sizeBytes: 4500000, folder: 'Floor Plans', folderId: 'f_floor', project: 'Boisar Township', tags: ['floor-plan', 'boisar', '2bhk'], uploadedBy: 'Raj Kumar', uploadedAt: '2026-07-12', access: 'team', downloads: 45 },
  { id: 'a9', name: 'Sales Presentation Deck July 2026.pptx', type: 'pptx', size: '22 MB', sizeBytes: 22000000, folder: 'Price Lists', folderId: 'f_price', tags: ['presentation', 'sales'], uploadedBy: 'Sandeep Sharma', uploadedAt: '2026-07-01', access: 'team', downloads: 18 },
  { id: 'a10', name: 'Growmore Heights 3BHK Gallery Set.jpg', type: 'image', size: '12.4 MB', sizeBytes: 12400000, folder: 'Project Gallery', folderId: 'f_gallery', project: 'Growmore Heights', tags: ['gallery', '3bhk'], uploadedBy: 'Marketing Team', uploadedAt: '2026-07-08', access: 'public', downloads: 177 },
];

// ── Icons ──────────────────────────────────────────────────────────────────────
const TYPE_ICON: Record<AssetType, { icon: React.ReactNode; color: string; bg: string }> = {
  pdf: { icon: <FileText className="w-5 h-5" />, color: 'text-rose-600', bg: 'bg-rose-50' },
  image: { icon: <Image className="w-5 h-5" />, color: 'text-purple-600', bg: 'bg-purple-50' },
  video: { icon: <Film className="w-5 h-5" />, color: 'text-blue-600', bg: 'bg-blue-50' },
  xlsx: { icon: <FileSpreadsheet className="w-5 h-5" />, color: 'text-emerald-600', bg: 'bg-emerald-50' },
  doc: { icon: <FileText className="w-5 h-5" />, color: 'text-blue-600', bg: 'bg-blue-50' },
  pptx: { icon: <Presentation className="w-5 h-5" />, color: 'text-amber-600', bg: 'bg-amber-50' },
};

const ACCESS_CONFIG: Record<AccessLevel, { icon: React.ReactNode; label: string; color: string }> = {
  public: { icon: <Globe className="w-3 h-3" />, label: 'Public', color: 'text-emerald-600' },
  team: { icon: <User className="w-3 h-3" />, label: 'Team', color: 'text-blue-600' },
  private: { icon: <Lock className="w-3 h-3" />, label: 'Private', color: 'text-slate-500' },
};

// ── Asset Card (Grid) ──────────────────────────────────────────────────────────
function AssetCard({ asset }: { asset: Asset }) {
  const typeCfg = TYPE_ICON[asset.type];
  const accessCfg = ACCESS_CONFIG[asset.access];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md hover:border-slate-300 transition-all group cursor-pointer">
      {/* Thumbnail / Icon */}
      <div className={`w-full h-28 rounded-lg mb-3 flex items-center justify-center ${typeCfg.bg} relative overflow-hidden`}>
        <div className={`${typeCfg.color}`}>{typeCfg.icon}</div>
        {/* Overlay actions */}
        <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/40 transition-all flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
          <button type="button" className="p-2 bg-white rounded-lg shadow text-slate-700 hover:text-[#00AFD1] cursor-pointer" title="Preview"><Eye className="w-4 h-4" /></button>
          <button type="button" className="p-2 bg-white rounded-lg shadow text-slate-700 hover:text-[#00AFD1] cursor-pointer" title="Download"><Download className="w-4 h-4" /></button>
          <button type="button" className="p-2 bg-white rounded-lg shadow text-slate-700 hover:text-[#00AFD1] cursor-pointer" title="Share"><Share2 className="w-4 h-4" /></button>
        </div>
        {/* Type badge */}
        <span className={`absolute top-2 right-2 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${typeCfg.bg} ${typeCfg.color} border border-current/20`}>
          {asset.type}
        </span>
      </div>

      {/* Name */}
      <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug mb-1">{asset.name}</p>

      {/* Meta */}
      <div className="flex items-center justify-between mt-2">
        <div className="flex items-center gap-1">
          {asset.tags.slice(0, 2).map(t => (
            <span key={t} className="text-[9px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded font-medium">{t}</span>
          ))}
        </div>
        <span className="text-[10px] text-slate-400">{asset.size}</span>
      </div>

      <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-100">
        <span className={`flex items-center gap-0.5 text-[10px] ${accessCfg.color}`}>
          {accessCfg.icon}
          {accessCfg.label}
        </span>
        <span className="flex items-center gap-1 text-[10px] text-slate-400">
          <Download className="w-2.5 h-2.5" />
          {asset.downloads}
        </span>
      </div>
    </div>
  );
}

// ── Asset Row (List) ───────────────────────────────────────────────────────────
function AssetRow({ asset }: { asset: Asset }) {
  const typeCfg = TYPE_ICON[asset.type];
  const accessCfg = ACCESS_CONFIG[asset.access];

  return (
    <tr className="hover:bg-slate-50 group cursor-pointer">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${typeCfg.bg} ${typeCfg.color}`}>
            {typeCfg.icon}
          </div>
          <span className="text-xs font-semibold text-slate-800 line-clamp-1">{asset.name}</span>
        </div>
      </td>
      <td className="px-4 py-3 text-xs text-slate-500">{asset.folder}</td>
      <td className="px-4 py-3 text-xs text-slate-500">{asset.project ?? '—'}</td>
      <td className="px-4 py-3 text-xs text-slate-500">{asset.size}</td>
      <td className="px-4 py-3">
        <span className={`flex items-center gap-1 text-[10.5px] w-fit ${accessCfg.color}`}>
          {accessCfg.icon}
          {accessCfg.label}
        </span>
      </td>
      <td className="px-4 py-3 text-xs text-slate-400">{asset.uploadedBy}</td>
      <td className="px-4 py-3 text-xs text-slate-400">{formatDateOnly(asset.uploadedAt)}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button type="button" className="p-1.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer" title="Preview"><Eye className="w-3.5 h-3.5" /></button>
          <button type="button" className="p-1.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer" title="Download"><Download className="w-3.5 h-3.5" /></button>
          <button type="button" className="p-1.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer" title="Share"><Share2 className="w-3.5 h-3.5" /></button>
          <button type="button" className="p-1.5 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 cursor-pointer" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </td>
    </tr>
  );
}

export default function AssetsView({ initialFolderId = 'f_all' }: { initialFolderId?: string } = {}) {
  const [selectedFolder, setSelectedFolder] = useState(initialFolderId);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<AssetType | 'all'>('all');
  const [showUpload, setShowUpload] = useState(false);

  const filtered = useMemo(() => {
    return MOCK_ASSETS.filter(a => {
      const matchFolder = selectedFolder === 'f_all' || a.folderId === selectedFolder;
      const matchSearch = !search || a.name.toLowerCase().includes(search.toLowerCase()) || a.tags.some(t => t.includes(search.toLowerCase()));
      const matchType = typeFilter === 'all' || a.type === typeFilter;
      return matchFolder && matchSearch && matchType;
    });
  }, [selectedFolder, search, typeFilter]);

  const totalSize = MOCK_ASSETS.reduce((s, a) => s + a.sizeBytes, 0);
  const totalSizeGb = (totalSize / 1073741824).toFixed(1);

  return (
    <div className="flex gap-4 h-[calc(100vh-100px)] animate-in fade-in duration-200">
      {/* Sidebar — Folder Tree */}
      <div className="w-56 shrink-0 flex flex-col gap-2">
        {/* Storage meter */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <HardDrive className="w-4 h-4 text-[#00AFD1]" />
            <span className="text-xs font-bold text-slate-700">Storage</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-1">
            <div className="h-2 bg-gradient-to-r from-[#00AFD1] to-teal-400 rounded-full" style={{ width: '36%' }} />
          </div>
          <p className="text-[10px] text-slate-500">{totalSizeGb} GB / 5 GB used</p>
        </div>

        {/* Folders */}
        <div className="bg-white rounded-2xl border border-slate-200 p-2 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between px-2 py-1.5 mb-1">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-wide">Folders</span>
            <button type="button" className="p-1 rounded hover:bg-slate-100 text-slate-400 cursor-pointer" title="New Folder">
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
          {FOLDERS.map(folder => (
            <button
              key={folder.id}
              type="button"
              onClick={() => setSelectedFolder(folder.id)}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-all ${selectedFolder === folder.id
                  ? 'bg-[#00AFD1]/10 text-[#00AFD1] font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
                }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Folder className={`w-3.5 h-3.5 shrink-0 ${selectedFolder === folder.id ? 'text-[#00AFD1]' : 'text-slate-400'}`} />
                <span className="truncate">{folder.name}</span>
              </div>
              <span className="text-[10px] text-slate-400 shrink-0 ml-1">{folder.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 gap-3">
        {/* Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-4 py-3 flex items-center gap-2 flex-wrap">
          {/* Search */}
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search assets..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#00AFD1] bg-slate-50 transition-all"
            />
          </div>

          {/* Type filter */}
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#00AFD1] bg-white cursor-pointer"
          >
            <option value="all">All Types</option>
            {(['pdf', 'image', 'video', 'xlsx', 'pptx', 'doc'] as AssetType[]).map(t => (
              <option key={t} value={t}>{t.toUpperCase()}</option>
            ))}
          </select>

          {/* View toggle */}
          <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-2 transition-all cursor-pointer ${viewMode === 'grid' ? 'bg-[#00AFD1] text-white' : 'text-slate-400 hover:bg-slate-50'}`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-2 transition-all cursor-pointer ${viewMode === 'list' ? 'bg-[#00AFD1] text-white' : 'text-slate-400 hover:bg-slate-50'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#00AFD1] hover:bg-[#0098b8] text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload
          </button>
        </div>

        {/* Results count */}
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-slate-500 font-medium">{filtered.length} asset{filtered.length !== 1 ? 's' : ''} found</span>
          <span className="text-xs text-slate-400">{FOLDERS.find(f => f.id === selectedFolder)?.name}</span>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {filtered.length === 0 ? (
            <EmptyState type="no-results" action={{ label: 'Upload File', onClick: () => setShowUpload(true) }} />
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filtered.map(a => <AssetCard key={a.id} asset={a} />)}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      {['Name', 'Folder', 'Project', 'Size', 'Access', 'Uploaded By', 'Date', 'Actions'].map(h => (
                        <th key={h} className="text-left px-4 py-2.5 font-bold text-slate-500 uppercase tracking-wide text-[9.5px] whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filtered.map(a => <AssetRow key={a.id} asset={a} />)}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Upload Modal */}
      <Modal
        isOpen={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload Asset"
        subtitle="Add files to the digital asset library"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setShowUpload(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">Cancel</button>
            <button type="button" onClick={() => setShowUpload(false)} className="px-4 py-2 rounded-xl text-sm font-bold bg-[#00AFD1] text-white hover:bg-[#0098b8] cursor-pointer">Upload File</button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Drop zone */}
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 text-center hover:border-[#00AFD1] transition-all cursor-pointer bg-slate-50/50">
            <Upload className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-600">Drop files here or click to browse</p>
            <p className="text-xs text-slate-400 mt-1">PDF, JPG, PNG, MP4, XLSX, PPTX · Max 500 MB</p>
          </div>

          <Field label="Folder">
            <select className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#00AFD1] transition-all bg-white cursor-pointer">
              {FOLDERS.filter(f => f.id !== 'f_all').map(f => <option key={f.id}>{f.name}</option>)}
            </select>
          </Field>

          <Field label="Linked Project (optional)">
            <select className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#00AFD1] transition-all bg-white cursor-pointer">
              <option value="">— No project —</option>
              {['Boisar Township', 'Virar Skyrise', 'Growmore Heights', 'Palghar Residency'].map(p => <option key={p}>{p}</option>)}
            </select>
          </Field>

          <Field label="Access Level">
            <select className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#00AFD1] transition-all bg-white cursor-pointer">
              <option value="public">Public — visible to all team members</option>
              <option value="team">Team — requires login</option>
              <option value="private">Private — only me</option>
            </select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}

