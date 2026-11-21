import React, { useState } from 'react';
import { Property, Lead, Booking } from '../types';
import { getProjectLocation } from '../projectsData';
import { formatINR, formatINRCompact } from '../utils/formatUtils';
import { 
  Building2, 
  MapPin, 
  CheckCircle, 
  Lock, 
  Clock, 
  Sparkles, 
  IndianRupee, 
  Compass, 
  Filter, 
  Layers, 
  CheckCircle2, 
  X,
  FileSpreadsheet,
  Plus,
  Pencil,
  Trash2,
  Crown,
  ChevronRight,
  MoreVertical,
  Maximize2,
  ArrowLeft,
  Share2,
  Download,
  Send,
  Calendar,
  FileText,
  Check,
  Home,
  ExternalLink,
  ShieldCheck
} from 'lucide-react';

interface PropertiesViewProps {
  properties: Property[];
  onAddBooking: (booking: Omit<Booking, 'id' | 'bookingDate'>) => void;
  leads: Lead[];
  onUpdatePropertyStatus: (propId: string, status: 'Available' | 'Booked' | 'Hold') => void;
  onAddProperty?: (newProp: Omit<Property, 'id'>) => void;
  onUpdateProperty?: (updatedProp: Property) => void;
  onDeleteProperty?: (propId: string) => void;
  currentUser?: any;
}

export default function PropertiesView({
  properties,
  onAddBooking,
  leads,
  onUpdatePropertyStatus,
  onAddProperty,
  onUpdateProperty,
  onDeleteProperty,
  currentUser
}: PropertiesViewProps) {
  // Tabs and search states for Sell.do Projects replication
  const [activeTab, setActiveTab] = useState<'projects' | 'inventory'>('projects');
  const [projectSearch, setProjectSearch] = useState<string>('');

  // Filtering states
  const [selectedBlock, setSelectedBlock] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [bhkFilter, setBhkFilter] = useState<string>('All');
  
  // Property selection and Booking creation state
  const [selectedProp, setSelectedProp] = useState<Property | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  // Booking Form State
  const [bookingForm, setBookingForm] = useState({
    leadId: '',
    customerName: '',
    customerPhone: '',
    bookingAmountPaid: 500000,
    paymentPlan: 'Construction Linked Plan' as any
  });

  // Boss Mode State
  const [isBossModalOpen, setIsBossModalOpen] = useState(false);
  const [editingProp, setEditingProp] = useState<Property | null>(null);
  const initialPropForm: Omit<Property, 'id'> = {
    block: 'Block A',
    unitNo: '',
    type: '2 BHK',
    area: '1000 sq.ft.',
    floor: 1,
    facing: 'East',
    price: 5000000,
    builder: 'Growmore Builders',
    status: 'Available',
    features: ['Balcony', 'Modular Kitchen']
  };
  const [propForm, setPropForm] = useState<Omit<Property, 'id'>>(initialPropForm);

  const isBoss = currentUser?.role === 'Super Admin' || currentUser?.role === 'Director' || currentUser?.role === 'Sales Manager';

  const handleOpenBossModal = (prop?: Property) => {
    if (prop) {
      setEditingProp(prop);
      setPropForm(prop);
    } else {
      setEditingProp(null);
      setPropForm(initialPropForm);
    }
    setIsBossModalOpen(true);
  };

  const handleSaveProperty = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProp && onUpdateProperty) {
      onUpdateProperty({ ...propForm, id: editingProp.id } as Property);
    } else if (onAddProperty) {
      onAddProperty(propForm);
    }
    setIsBossModalOpen(false);
  };

  // Unique Blocks & Property Types for dropdowns
  const blocks = ['All', 'Block A', 'Block B', 'Villa Greens'];
  const bhkTypes = ['All', '1 BHK', '2 BHK', '3 BHK', '4 BHK', 'Villa', 'Plot'];

  // Filter properties
  const filteredProps = properties.filter(p => {
    const matchesBlock = selectedBlock === 'All' || p.block === selectedBlock;
    const matchesStatus = statusFilter === 'All' || p.status === statusFilter;
    const matchesBHK = bhkFilter === 'All' || p.type === bhkFilter;
    return matchesBlock && matchesStatus && matchesBHK;
  });

  // Handle Initiating Booking submit
  const handleBookingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProp) return;

    if (!bookingForm.customerName || !bookingForm.customerPhone) {
      alert('Please select a valid Lead or input customer contact details.');
      return;
    }

    // Call state update
    onAddBooking({
      leadId: bookingForm.leadId || 'lead_new_booking',
      customerName: bookingForm.customerName,
      customerPhone: bookingForm.customerPhone,
      propertyId: selectedProp.id,
      totalPrice: selectedProp.price,
      bookingAmountPaid: bookingForm.bookingAmountPaid,
      paymentPlan: bookingForm.paymentPlan,
      status: 'Pending Admin Approval',
      installments: [
        { 
          id: 'ins_init_' + Date.now(), 
          milestone: 'Booking Token Amount', 
          amount: bookingForm.bookingAmountPaid, 
          dueDate: new Date().toISOString().split('T')[0], 
          paidDate: new Date().toISOString().split('T')[0], 
          status: 'Paid', 
          receiptNo: 'REC-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000) 
        },
        { 
          id: 'ins_agr_' + Date.now(), 
          milestone: 'On Agreement Signing (15%)', 
          amount: Math.floor(selectedProp.price * 0.15), 
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], 
          status: 'Pending' 
        }
      ]
    });

    // Mark property as HOLD initially, waiting for admin approval
    onUpdatePropertyStatus(selectedProp.id, 'Hold');
    
    alert(`Booking request for Unit ${selectedProp.unitNo} (${selectedProp.block}) submitted successfully! It has been sent to Admin for final confirmation approval.`);

    // Close modal & select
    setIsBookingModalOpen(false);
    setSelectedProp({ ...selectedProp, status: 'Hold' });
  };

  // Seed project data matching the Sell.do Projects screenshot exactly
  const seededProjects = [
    { name: 'Jsb sai Nakshatra trident', towers: 0, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Trinity villa', towers: 0, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Joyville virar', towers: 1, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'NOO', towers: 1, active: 'No', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Star Signature City Star Pearl', towers: 0, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Nirvana Eco Homes', towers: 1, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 2 },
    { name: 'Shree Balaji Paradise', towers: 2, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Rooprajat Park Phase 3', towers: 1, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'Kinjal Complex II', towers: 6, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 2 },
    { name: 'Agami Sapphire', towers: 2, active: 'Yes', inventory: 'Yes', createdOn: '13/10/2023', portals: 1 },
    { name: 'VBHC Springwater', towers: 0, active: 'Yes', inventory: 'No', createdOn: '13/10/2023', portals: 1 },
    { name: 'Fia Eklavya', towers: 0, active: 'Yes', inventory: 'No', createdOn: '13/10/2023', portals: 2 }
  ];

  const filteredProjects = seededProjects.filter(p => 
    p.name.toLowerCase().includes(projectSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      
      {/* Clean Tabs & Header Bar */}
      <div className="flex justify-between items-center border-b border-slate-200 pb-px">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('projects')}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${activeTab === 'projects'
              ? 'border-emerald-600 text-emerald-600 font-extrabold'
              : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
          >
            All Projects
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className={`pb-3 px-4 text-xs font-bold transition-all border-b-2 cursor-pointer ${activeTab === 'inventory'
              ? 'border-emerald-600 text-emerald-600 font-extrabold'
              : 'border-transparent text-slate-500 hover:text-slate-900 font-medium'
              }`}
          >
            Properties Inventory Map
          </button>
        </div>
      </div>

      {activeTab === 'projects' ? (
        <div className="space-y-4 animate-in fade-in duration-200">
          
          {/* Breadcrumb row & Search Filter */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs text-xs font-bold text-slate-400">
            <div className="flex items-center gap-2">
              <span className="hover:text-slate-800 cursor-pointer">Home</span>
              <ChevronRight className="w-3 h-3" />
              <span className="hover:text-slate-800 cursor-pointer">Project & Inventory Management</span>
              <ChevronRight className="w-3 h-3" />
              <span className="text-slate-800 font-extrabold">All Projects</span>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative w-full md:w-56">
                <input
                  type="text"
                  placeholder="Search project name..."
                  value={projectSearch}
                  onChange={(e) => setProjectSearch(e.target.value)}
                  className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg pl-3 pr-2.5 py-2 focus:outline-none focus:border-emerald-500 font-medium text-slate-850"
                />
              </div>

              {/* Action tools icons */}
              <div className="flex items-center gap-1">
                <div className="p-2 border border-slate-200 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer hover:bg-slate-100 transition-colors" title="Export Inventory">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="p-2 border border-slate-200 rounded-xl bg-slate-50 text-slate-700 flex items-center justify-center cursor-pointer hover:bg-slate-100 transition-colors" title="Project Stats Diagram">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="p-2 border border-emerald-250 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center cursor-pointer hover:bg-emerald-100 transition-colors" title="Syndication Filter">
                  <Filter className="w-4 h-4" />
                </div>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-bold px-1">
            {filteredProjects.length} items.
          </div>

          {/* Sell.do Style Projects Table */}
          <div className="w-full bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px] text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="px-5 py-4">PROJECT</th>
                    <th className="px-5 py-4">NUMBER OF TOWERS</th>
                    <th className="px-5 py-4">ACTIVE</th>
                    <th className="px-5 py-4">INVENTORY</th>
                    <th className="px-5 py-4">CREATED ON</th>
                    <th className="px-5 py-4">INTEGRATED PORTALS</th>
                    <th className="px-5 py-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold animate-in fade-in">
                  {filteredProjects.map((proj, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-4 font-bold text-slate-905">{proj.name}</td>
                      <td className="px-5 py-4 text-slate-600">{proj.towers}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                          proj.active === 'Yes' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {proj.active}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                          proj.inventory === 'Yes' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                        }`}>
                          {proj.inventory}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-slate-500 font-mono">{proj.createdOn}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1">
                          <span className="bg-slate-100 border border-slate-200 text-slate-700 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold">
                            {proj.portals}
                          </span>
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" title="Active Facebook Lead Sync" />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button type="button" className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer">
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-600" />
                Interactive Property Inventory Map
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Visual block configurations. Filter by floor level, Vastu facing alignment, and instantly record bookings.
              </p>
            </div>
            <div className="flex gap-2.5 text-xs text-slate-700 font-bold bg-slate-50 p-2 border border-slate-200 rounded-xl">
              <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Available</div>
              <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-amber-500" /> Hold</div>
              <div className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded bg-rose-500" /> Booked</div>
            </div>
          </div>

      {isBoss && (
        <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-xl flex flex-wrap gap-4 items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-indigo-900">Boss Mode Active</h3>
              <p className="text-xs text-indigo-700/80">You have full access to add, edit, or remove project inventory.</p>
            </div>
          </div>
          <button
            onClick={() => handleOpenBossModal()}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add New Project Unit
          </button>
        </div>
      )}

      {/* Map filter controls */}
      <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-wrap gap-3 items-center shadow-xs">
        <span className="text-xs text-slate-600 font-bold uppercase tracking-wider flex items-center gap-1.5">
          <Filter className="w-4 h-4 text-emerald-600" /> Inventory Filters:
        </span>
        
        {/* Block Filter */}
        <div className="flex gap-1 bg-slate-50 border border-slate-200 p-1 rounded-xl">
          {blocks.map(b => (
            <button
              key={b}
              onClick={() => setSelectedBlock(b)}
              className={`px-3 py-1.5 text-[10px] font-bold rounded-lg transition-all cursor-pointer ${
                selectedBlock === b ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {b === 'All' ? 'All Blocks' : b}
            </button>
          ))}
        </div>

        {/* BHK filter dropdown */}
        <select
          value={bhkFilter}
          onChange={(e) => setBhkFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded-xl p-2 px-3 focus:border-emerald-500 focus:outline-none"
        >
          <option value="All">All Unit Types</option>
          {bhkTypes.slice(1).map(b => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded-xl p-2 px-3 focus:border-emerald-500 focus:outline-none"
        >
          <option value="All">All Statuses</option>
          <option value="Available">Available</option>
          <option value="Booked">Booked</option>
          <option value="Hold">Hold</option>
        </select>
      </div>

      {/* Visual Map Inventory + Details Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Visual Block Representation Map Grid */}
        <div className="lg:col-span-2 bg-white border border-slate-200 p-5 rounded-2xl shadow-xs">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">
            Interactive Plot / Apartment Floor Map Grid
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {filteredProps.map((prop) => {
              // Status Styling
              const cardStyles = {
                Available: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/40 hover:bg-emerald-50/80 text-emerald-700',
                Booked: 'border-rose-100 bg-rose-50/40 text-rose-600 cursor-not-allowed',
                Hold: 'border-amber-200 hover:border-amber-400 bg-amber-50/40 hover:bg-amber-50/80 text-amber-700'
              }[prop.status];

              const isSelected = selectedProp?.id === prop.id;

              return (
                <div
                  key={prop.id}
                  onClick={() => setSelectedProp(prop)}
                  className={`border p-4 rounded-xl flex flex-col justify-between h-32 transition-all cursor-pointer relative ${cardStyles} ${
                    isSelected ? 'ring-2 ring-emerald-500 border-transparent scale-[1.02]' : ''
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] text-slate-500 block font-bold uppercase">{prop.block}</span>
                      <strong className="text-sm text-slate-800 font-extrabold">{prop.unitNo}</strong>
                    </div>
                    <div className="flex gap-2 items-center">
                      {isBoss && isSelected && (
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex gap-2 z-10">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleOpenBossModal(prop); }}
                            className="p-2 bg-indigo-600 text-white rounded-full shadow-lg hover:bg-indigo-700 transition-all cursor-pointer"
                            title="Edit Unit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              if (window.confirm(`Are you sure you want to delete unit ${prop.unitNo}?`)) {
                                onDeleteProperty && onDeleteProperty(prop.id);
                                setSelectedProp(null);
                              }
                            }}
                            className="p-2 bg-rose-600 text-white rounded-full shadow-lg hover:bg-rose-700 transition-all cursor-pointer"
                            title="Delete Unit"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                      {prop.status === 'Booked' ? (
                        <Lock className="w-3.5 h-3.5 text-rose-400 relative z-0" />
                      ) : prop.status === 'Hold' ? (
                        <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse relative z-0" />
                      ) : (
                        <Compass className="w-3.5 h-3.5 text-emerald-500 relative z-0" />
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5 flex justify-between items-end">
                    <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-slate-700 font-bold">
                      {prop.type}
                    </span>
                    <strong className="text-xs font-black font-mono text-slate-950">{formatINRCompact(prop.price)}</strong>
                  </div>

                  {/* Floor badge indicator */}
                  <span className="absolute top-2 right-2 text-[9px] text-slate-400 font-mono">
                    Fl. {prop.floor}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Property Details Drawer */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm min-h-[400px] flex flex-col justify-between">
          {selectedProp ? (
            <div className="space-y-5">
              {/* Header */}
              <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">{selectedProp.block}</span>
                  <h3 className="text-lg font-black text-slate-900">Unit {selectedProp.unitNo}</h3>
                </div>
                <button
                  onClick={() => setSelectedProp(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-800"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Specs Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Unit Type</span>
                  <strong className="text-slate-800 block mt-0.5">{selectedProp.type}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Carpet Area</span>
                  <strong className="text-slate-800 block mt-0.5">{selectedProp.area}</strong>
                </div>
                <div className="border-t border-slate-200/60 pt-2 mt-1">
                  <span className="text-slate-500 block">Floor Level</span>
                  <strong className="text-slate-800 block mt-0.5">Floor {selectedProp.floor}</strong>
                </div>
                <div className="border-t border-slate-200/60 pt-2 mt-1">
                  <span className="text-slate-500 block">Vastu Facing</span>
                  <strong className="text-slate-800 block mt-0.5">{selectedProp.facing} Facing</strong>
                </div>
              </div>

              {/* Cost Box */}
              <div className="p-4 bg-emerald-50/30 border border-emerald-200/50 rounded-xl">
                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-widest block">Valuation Cost</span>
                <h4 className="text-2xl font-black text-emerald-900 mt-1 font-mono">{formatINR(selectedProp.price)}</h4>
                <p className="text-[10px] text-slate-500 mt-1">RERA Approved Builder: {selectedProp.builder}</p>
              </div>

              {/* Special Features */}
              <div>
                <span className="text-xs font-bold text-slate-500 block mb-2">Property Features & Amenities</span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedProp.features?.map(feat => (
                    <span key={feat} className="text-[10px] font-bold bg-slate-50 text-slate-700 border border-slate-200 px-2 py-1 rounded-md">
                      ✦ {feat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Actions */}
              {selectedProp.status === 'Available' ? (
                <button
                  onClick={() => {
                    // prefill with some default or search values
                    setBookingForm({
                      leadId: '',
                      customerName: '',
                      customerPhone: '',
                      bookingAmountPaid: Math.floor(selectedProp.price * 0.1), // 10% token default
                      paymentPlan: 'Construction Linked Plan'
                    });
                    setIsBookingModalOpen(true);
                  }}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center gap-2 shadow-md shadow-emerald-600/10 cursor-pointer transition-all"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" /> Initiate Booking Protocol
                </button>
              ) : selectedProp.status === 'Hold' ? (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-700 rounded-xl text-center text-xs font-bold">
                  Property is currently on [HOLD] negotiating.
                </div>
              ) : (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-center text-xs font-bold">
                  Unit Booked. Registration files completed.
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-20 text-slate-400">
              <Building2 className="w-10 h-10 text-slate-300 mb-3 animate-pulse" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">No Property Selected</h4>
              <p className="text-[11px] text-slate-500 max-w-[180px] mt-1 leading-relaxed">
                Click any plot or apartment in the visual map to explore dimensions, layouts, prices, and booking portals.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Book Property Modal */}
      {isBookingModalOpen && selectedProp && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4.5 h-4.5 text-amber-500" />
                New Booking Protocol (Unit {selectedProp.unitNo})
              </h3>
              <button 
                onClick={() => setIsBookingModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBookingSubmit} className="space-y-4 text-xs">
              {/* Select Existing Leads to auto-fill */}
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Select Buyer from Leads *</label>
                <select
                  required
                  value={bookingForm.leadId}
                  onChange={(e) => {
                    const leadId = e.target.value;
                    const l = leads.find(lead => lead.id === leadId);
                    if (l) {
                      setBookingForm({
                        ...bookingForm,
                        leadId: l.id,
                        customerName: l.name,
                        customerPhone: l.phone
                      });
                    } else {
                      setBookingForm({
                        ...bookingForm,
                        leadId: '',
                        customerName: '',
                        customerPhone: ''
                      });
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">-- Choose registered Lead --</option>
                  {leads.filter(l => l.status !== 'Booked' && l.status !== 'Lost').map(lead => (
                    <option key={lead.id} value={lead.id}>
                      {lead.name} ({lead.projectInterested} - {lead.propertyType})
                    </option>
                  ))}
                </select>
              </div>

              {/* Customer Name */}
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Customer Name (Primary Holder)</label>
                <input
                  type="text"
                  required
                  value={bookingForm.customerName}
                  onChange={(e) => setBookingForm({...bookingForm, customerName: e.target.value})}
                  placeholder="Will autofill from selected lead"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-850 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Customer Phone */}
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Customer Phone</label>
                <input
                  type="text"
                  required
                  value={bookingForm.customerPhone}
                  onChange={(e) => setBookingForm({...bookingForm, customerPhone: e.target.value})}
                  placeholder="Will autofill from selected lead"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-850 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Booking Amount Paid */}
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Booking Token Paid (₹)</label>
                <input
                  type="number"
                  required
                  value={bookingForm.bookingAmountPaid}
                  onChange={(e) => setBookingForm({...bookingForm, bookingAmountPaid: Number(e.target.value)})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-850 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none font-mono"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">Default minimum token (10% target): {formatINR(selectedProp.price * 0.1)}</span>
              </div>

              {/* Payment Plan */}
              <div>
                <label className="block text-slate-500 font-medium mb-1.5">Preferred Payment Milestone Plan</label>
                <select
                  value={bookingForm.paymentPlan}
                  onChange={(e) => setBookingForm({...bookingForm, paymentPlan: e.target.value as any})}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-700 rounded-lg p-2.5 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="Construction Linked Plan">Construction Linked Plan (CLP)</option>
                  <option value="Down Payment Plan">Down Payment Plan (80-20 Scheme)</option>
                  <option value="Flexi Payment Plan">Flexi Installments Plan</option>
                </select>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:text-slate-800 rounded-lg bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md shadow-emerald-600/10 cursor-pointer"
                >
                  Submit Booking File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Boss Mode: Add / Edit Property Modal */}
      {isBossModalOpen && (
        <div className="fixed inset-0 z-50 bg-indigo-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-200">
              <h3 className="text-lg font-extrabold text-indigo-900 flex items-center gap-2">
                <Crown className="w-5 h-5 text-indigo-600" />
                {editingProp ? 'Edit Project Unit' : 'Add New Project Unit'}
              </h3>
              <button 
                onClick={() => setIsBossModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProperty} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Block / Project</label>
                  <input
                    type="text"
                    required
                    value={propForm.block}
                    onChange={(e) => setPropForm({ ...propForm, block: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                    placeholder="e.g. Block A"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Unit Number</label>
                  <input
                    type="text"
                    required
                    value={propForm.unitNo}
                    onChange={(e) => setPropForm({ ...propForm, unitNo: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                    placeholder="e.g. 101, A-45"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Unit Type (BHK)</label>
                  <select
                    value={propForm.type}
                    onChange={(e) => setPropForm({ ...propForm, type: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                  >
                    {bhkTypes.slice(1).map(b => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Area (sq.ft.)</label>
                  <input
                    type="text"
                    required
                    value={propForm.area}
                    onChange={(e) => setPropForm({ ...propForm, area: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                    placeholder="e.g. 1200 sq.ft."
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Floor Level</label>
                  <input
                    type="number"
                    required
                    value={propForm.floor}
                    onChange={(e) => setPropForm({ ...propForm, floor: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Vastu Facing</label>
                  <select
                    value={propForm.facing}
                    onChange={(e) => setPropForm({ ...propForm, facing: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="East">East</option>
                    <option value="West">West</option>
                    <option value="North">North</option>
                    <option value="South">South</option>
                    <option value="North-East">North-East</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Cost / Price (₹)</label>
                  <input
                    type="number"
                    required
                    value={propForm.price}
                    onChange={(e) => setPropForm({ ...propForm, price: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-bold mb-1">Status</label>
                  <select
                    value={propForm.status}
                    onChange={(e) => setPropForm({ ...propForm, status: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="Available">Available</option>
                    <option value="Hold">Hold</option>
                    <option value="Booked">Booked</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 justify-end pt-5 border-t border-slate-200 mt-6">
                <button
                  type="button"
                  onClick={() => setIsBossModalOpen(false)}
                  className="px-5 py-2.5 text-slate-600 hover:text-slate-800 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md shadow-indigo-600/20 cursor-pointer flex items-center gap-2"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {editingProp ? 'Save Changes' : 'Create Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
