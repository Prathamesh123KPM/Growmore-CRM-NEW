import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { 
  Search, 
  Database, 
  RefreshCw, 
  CheckCircle, 
  Clock, 
  X, 
  User, 
  Phone, 
  Mail, 
  MapPin, 
  MessageSquare, 
  Calendar,
  AlertCircle,
  Copy,
  Check,
  Building,
  CheckSquare,
  TrendingUp,
  Briefcase,
  ExternalLink,
  Save,
  MessageCircle,
  ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { db, isFirebaseConfigured } from "../firebase";
import { 
  collection, 
  doc, 
  setDoc, 
  onSnapshot
} from "firebase/firestore";
import { Lead, LeadNote, INITIAL_LEADS } from "./LeadsPage";

export default function EmployeePage() {
  const { employeeId: paramEmployeeId } = useParams<{ employeeId?: string }>();
  const navigate = useNavigate();

  const employeeNames: Record<string, string> = {
    "boisar-staff1": "Amit Mishra (Executive)",
    "boisar-staff2": "Sneha Patil (Associate)",
    "boisar-staff3": "Vikas Dubey (Consultant)",
    "boisar-staff4": "Neha Sharma (Trainee)",
    "saphale-staff1": "Rajesh Kundra (Executive)",
    "saphale-staff2": "Kiran Rane (Associate)",
    "saphale-staff3": "Aarti Gupta (Consultant)",
    "saphale-staff4": "Piyush Jain (Trainee)",
    "palghar-staff1": "Siddharth Malhotra (Executive)",
    "palghar-staff2": "Priya Nair (Associate)",
    "palghar-staff3": "Ganesh Hegde (Consultant)",
    "palghar-staff4": "Divya Teja (Trainee)",
    "virar-staff1": "Rohan Mehra (Executive)",
    "virar-staff2": "Anjali Deshmukh (Associate)",
    "virar-staff3": "Sameer Joshi (Consultant)",
    "virar-staff4": "Pooja Sawant (Trainee)"
  };

  const employeeBranches: Record<string, string> = {
    "boisar-staff1": "Boisar",
    "boisar-staff2": "Boisar",
    "boisar-staff3": "Boisar",
    "boisar-staff4": "Boisar",
    "saphale-staff1": "Saphale",
    "saphale-staff2": "Saphale",
    "saphale-staff3": "Saphale",
    "saphale-staff4": "Saphale",
    "palghar-staff1": "Palghar",
    "palghar-staff2": "Palghar",
    "palghar-staff3": "Palghar",
    "palghar-staff4": "Palghar",
    "virar-staff1": "Virar",
    "virar-staff2": "Virar",
    "virar-staff3": "Virar",
    "virar-staff4": "Virar"
  };

  // Determine current active employee
  const [currentEmployeeId, setCurrentEmployeeId] = useState<string>(
    paramEmployeeId || Object.keys(employeeNames)[0]
  );

  // Leads state
  const [leads, setLeads] = useState<Lead[]>(() => {
    if (isFirebaseConfigured) return [];
    const saved = localStorage.getItem("growmore_leads");
    if (saved) {
      const parsed = JSON.parse(saved) as Lead[];
      // Keep only real Facebook leads (which have numeric-only IDs)
      const realOnly = parsed.filter((l) => !l.id.startsWith("LD-") && /^\d+$/.test(l.id));
      if (realOnly.length !== parsed.length) {
        const finalInitial = realOnly.length > 0 ? realOnly : INITIAL_LEADS;
        localStorage.setItem("growmore_leads", JSON.stringify(finalInitial));
        return finalInitial;
      }
      return parsed;
    }
    localStorage.setItem("growmore_leads", JSON.stringify(INITIAL_LEADS));
    return INITIAL_LEADS;
  });

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [newNoteText, setNewNoteText] = useState("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sync state if route param changes
  useEffect(() => {
    if (paramEmployeeId && employeeNames[paramEmployeeId]) {
      setCurrentEmployeeId(paramEmployeeId);
    }
  }, [paramEmployeeId]);

  // Firestore Realtime Subscription Effect
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;

    const unsubscribe = onSnapshot(collection(db, "leads"), (snapshot) => {
      if (!snapshot.empty) {
        const loadedLeads: Lead[] = [];
        snapshot.forEach((doc) => {
          loadedLeads.push(doc.data() as Lead);
        });
        // Sort by date descending
        loadedLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setLeads(loadedLeads);
      }
    });

    return () => unsubscribe();
  }, []);

  // Update employee profile selection in route
  const handleSelectEmployee = (empId: string) => {
    setCurrentEmployeeId(empId);
    navigate(`/employee/${empId}`);
  };

  // Toast helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Copy to clipboard helper
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    triggerToast("Copied to clipboard!");
    setTimeout(() => setCopiedId(null), 1500);
  };

  // Helper to update a lead's properties in state or Firestore
  const updateSingleLead = async (leadId: string, updater: (lead: Lead) => Lead) => {
    const updatedLeads = leads.map((l) => {
      if (l.id === leadId) {
        const updated = updater(l);
        // Persist to Firestore if configured
        if (isFirebaseConfigured && db) {
          setDoc(doc(db, "leads", leadId), updated).catch((err) => {
            console.error("Firestore update error:", err);
          });
        }
        return updated;
      }
      return l;
    });

    if (!isFirebaseConfigured) {
      setLeads(updatedLeads);
      localStorage.setItem("growmore_leads", JSON.stringify(updatedLeads));
    }

    // Keep drawer selectedLead in sync
    if (selectedLead?.id === leadId) {
      const match = updatedLeads.find((l) => l.id === leadId);
      if (match) setSelectedLead(match);
    }
  };

  // Add notes
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !newNoteText.trim()) return;

    const newNote: LeadNote = {
      id: `note-${Date.now()}`,
      text: newNoteText.trim(),
      createdAt: new Date().toISOString(),
      author: employeeNames[currentEmployeeId] || "Sales Executive"
    };

    updateSingleLead(selectedLead.id, (lead) => ({
      ...lead,
      notes: [...lead.notes, newNote]
    }));

    setNewNoteText("");
    triggerToast("Note added successfully.");
  };

  // Change Lead Status
  const handleUpdateStatus = (leadId: string, newStatus: Lead["status"]) => {
    const statusNote: LeadNote = {
      id: `note-status-${Date.now()}`,
      text: `Status updated to [${newStatus}] by ${employeeNames[currentEmployeeId]}.`,
      createdAt: new Date().toISOString(),
      author: "System Bot"
    };

    updateSingleLead(leadId, (lead) => ({
      ...lead,
      status: newStatus,
      notes: [...lead.notes, statusNote]
    }));

    triggerToast(`Lead status updated to ${newStatus}`);
  };

  // Filtered Leads assigned to this employee
  const employeeLeads = useMemo(() => {
    return leads.filter((l) => l.subAssignedTo === currentEmployeeId);
  }, [leads, currentEmployeeId]);

  // Final filtered leads after query and status filter
  const filteredLeads = useMemo(() => {
    return employeeLeads.filter((l) => {
      const matchSearch = 
        l.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.phone.includes(searchQuery) ||
        l.propertyInterest.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchStatus = statusFilter ? l.status === statusFilter : true;
      return matchSearch && matchStatus;
    });
  }, [employeeLeads, searchQuery, statusFilter]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, currentEmployeeId]);

  const paginatedLeads = useMemo(() => {
    const startIndex = (currentPage - 1) * 50;
    return filteredLeads.slice(startIndex, startIndex + 50);
  }, [filteredLeads, currentPage]);

  // Statistics calculations
  const stats = useMemo(() => {
    const total = employeeLeads.length;
    const closed = employeeLeads.filter((l) => l.status === "Deal Closed").length;
    const active = employeeLeads.filter((l) => 
      !["Deal Closed", "Not Interested", "Dead / No Response", "Duplicates"].includes(l.status)
    ).length;
    const rate = total > 0 ? Math.round((closed / total) * 100) : 0;

    return { total, closed, active, rate };
  }, [employeeLeads]);

  // Helper to resolve lead temperature tags
  const getLeadTemperature = (status: string) => {
    if (["Visit Scheduled", "Negotiation", "Post Visit", "Deal Closed"].includes(status)) {
      return { label: "HOT", style: "bg-rose-50 text-rose-600 border-rose-100" };
    }
    if (["Interested", "Details Sent", "Re-Nurture"].includes(status)) {
      return { label: "WARM", style: "bg-amber-50 text-amber-600 border-amber-100" };
    }
    return { label: "COLD", style: "bg-slate-50 text-slate-500 border-slate-100" };
  };

  // Helper to resolve lead status badges styling
  const getStatusStyle = (status: string) => {
    switch (status) {
      case "Attempted":
        return "bg-sky-50 text-sky-700 border-sky-100";
      case "Details Sent":
        return "bg-purple-50 text-purple-700 border-purple-100";
      case "Interested":
        return "bg-pink-50 text-pink-700 border-pink-100";
      case "Visit Scheduled":
        return "bg-rose-50 text-rose-700 border-rose-100";
      case "Post Visit":
        return "bg-amber-50 text-amber-700 border-amber-100";
      case "Negotiation":
        return "bg-orange-50 text-orange-700 border-orange-100";
      case "Documentation":
        return "bg-indigo-50 text-indigo-700 border-indigo-100";
      case "Deal Closed":
        return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "Not Interested":
      case "Dead / No Response":
        return "bg-slate-100 text-slate-600 border-slate-200";
      default:
        return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-[#fafbfc] pt-24 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Floating Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="fixed top-24 right-6 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-xl shadow-lg border border-slate-800 flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Premium Profile Selector Header */}
        <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl" />
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-400/20 text-[10px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full">
                Personalized Staff Portal
              </span>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {employeeNames[currentEmployeeId].split(" (")[0]}’s CRM Workspace
              </h1>
              <p className="text-xs text-slate-300 max-w-xl">
                Location: <strong className="text-white">{employeeBranches[currentEmployeeId]} Branch</strong> • Role: <strong className="text-white">{employeeNames[currentEmployeeId].match(/\(([^)]+)\)/)?.[1] || "Executive"}</strong>
              </p>
            </div>

            {/* Nav & Profile switchers */}
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {/* Workspace Switcher */}
              <div className="bg-white/10 backdrop-blur-md border border-white/10 p-4 rounded-2xl space-y-1.5">
                <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider block">
                  Workspace
                </label>
                <select
                  value="employee"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "admin") navigate("/leads");
                    else navigate(`/${val}`);
                  }}
                  className="bg-slate-900 text-white text-xs font-bold px-3 py-2 border border-slate-700 rounded-xl outline-none cursor-pointer focus:border-indigo-400 w-44"
                >
                  <option value="boss" className="text-slate-800 bg-white">Boss Portal</option>
                  <option value="admin" className="text-slate-800 bg-white">Admin Panel</option>
                  <option value="employee" className="text-slate-800 bg-white">Employee Panel</option>
                  <option value="boisar" className="text-slate-800 bg-white">Boisar Sales Head</option>
                  <option value="saphale" className="text-slate-800 bg-white">Saphale Sales Head</option>
                  <option value="palghar" className="text-slate-800 bg-white">Palghar Sales Head</option>
                  <option value="virar" className="text-slate-800 bg-white">Virar Sales Head</option>
                </select>
              </div>

              {/* Profile Picker Dropdown */}
              <div className="bg-white/10 backdrop-blur-md border border-white/10 p-4 rounded-2xl space-y-1.5">
                <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider block">
                  Logged In Profile (Demo Switcher)
                </label>
                <select
                  value={currentEmployeeId}
                  onChange={(e) => handleSelectEmployee(e.target.value)}
                  className="bg-slate-900 text-white text-xs font-bold px-3 py-2 border border-slate-700 rounded-xl outline-none cursor-pointer focus:border-indigo-400 w-full sm:w-60"
                >
                  {Object.entries(employeeNames).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name} ({employeeBranches[id]})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Assigned Leads</span>
            <div className="text-2xl font-black text-slate-800">{stats.total}</div>
            <span className="text-[10px] text-slate-450 block">Cumulative workflow volume</span>
          </div>

          <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Active Follow-ups</span>
            <div className="text-2xl font-black text-indigo-600">{stats.active}</div>
            <span className="text-[10px] text-slate-455 block">Leads currently in pipeline</span>
          </div>

          <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Deals Closed</span>
            <div className="text-2xl font-black text-emerald-600">{stats.closed}</div>
            <span className="text-[10px] text-slate-455 block">Successful properties booked</span>
          </div>

          <div className="bg-white border border-slate-100 p-5 rounded-2xl shadow-sm space-y-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Conversion Rate</span>
            <div className="text-2xl font-black text-amber-500">{stats.rate}%</div>
            <span className="text-[10px] text-slate-455 block">Closed versus total ratio</span>
          </div>
        </div>

        {/* Leads Table Management */}
        <div className="bg-white border border-slate-150/80 rounded-3xl shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-850">My Actionable Leads</h2>
              <p className="text-xs text-slate-400 mt-0.5">Manage follow-ups, schedule property visits, and log chat communications.</p>
            </div>

            {/* Filter and Search Bar controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search customer, property..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full sm:w-60 pl-10 pr-4 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs bg-slate-50/50"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-xl outline-none text-xs bg-white cursor-pointer"
              >
                <option value="">All Statuses</option>
                <option value="Attempted">Attempted</option>
                <option value="Details Sent">Details Sent</option>
                <option value="Interested">Interested</option>
                <option value="Visit Scheduled">Visit Scheduled</option>
                <option value="Post Visit">Post Visit</option>
                <option value="Negotiation">Negotiation</option>
                <option value="Documentation">Documentation</option>
                <option value="Deal Closed">Deal Closed</option>
                <option value="Not Interested">Not Interested</option>
                <option value="Dead / No Response">Dead / No Response</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-6">Customer Details</th>
                  <th className="py-3.5 px-4">Property Interest</th>
                  <th className="py-3.5 px-4">Ad Campaign</th>
                  <th className="py-3.5 px-4">Pipeline Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedLeads.length > 0 ? (
                  paginatedLeads.map((lead) => {
                    const temp = getLeadTemperature(lead.status);
                    return (
                      <tr 
                        key={lead.id} 
                        onClick={() => setSelectedLead(lead)}
                        className={`hover:bg-slate-50/40 transition-colors cursor-pointer ${selectedLead?.id === lead.id ? 'bg-slate-50/60' : ''}`}
                      >
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800 text-sm">{lead.name}</span>
                            <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded border tracking-wider shrink-0 ${temp.style}`}>
                              {temp.label}
                            </span>
                          </div>
                          <div className="text-slate-400 mt-1 flex items-center gap-2">
                            <span>{lead.phone}</span>
                            <span>•</span>
                            <span>{lead.location}</span>
                          </div>
                        </td>
                        <td className="py-4 px-4 font-semibold text-slate-700">
                          <div className="flex items-center gap-1.5">
                            <Building className="w-3.5 h-3.5 text-slate-400" />
                            {lead.propertyInterest}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-slate-500">
                          <span className="truncate block max-w-[150px]">{lead.campaignName || "Organic Search"}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span className={`inline-flex items-center border text-[10px] font-bold px-2 py-0.5 rounded-full ${getStatusStyle(lead.status)}`}>
                            {lead.status}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-2">
                            <select
                              value={lead.status}
                              onChange={(e) => handleUpdateStatus(lead.id, e.target.value as Lead["status"])}
                              className="px-2 py-1.5 border border-slate-200 rounded-lg outline-none text-[10px] font-bold bg-white cursor-pointer"
                            >
                              <option value="Attempted">Attempted</option>
                              <option value="Details Sent">Details Sent</option>
                              <option value="Interested">Interested</option>
                              <option value="Visit Scheduled">Visit Scheduled</option>
                              <option value="Post Visit">Post Visit</option>
                              <option value="Negotiation">Negotiation</option>
                              <option value="Documentation">Documentation</option>
                              <option value="Deal Closed">Deal Closed</option>
                              <option value="Not Interested">Not Interested</option>
                              <option value="Dead / No Response">Dead / No Response</option>
                            </select>

                            <Button
                              onClick={() => setSelectedLead(lead)}
                              size="sm"
                              variant="outline"
                              className="text-[10px] font-bold rounded-lg border-indigo-150 text-indigo-600 hover:bg-indigo-50"
                            >
                              Open Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400 font-semibold">
                      No assigned leads matching criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {/* Pagination Controls */}
          {filteredLeads.length > 50 && (
            <div className="flex items-center justify-between bg-white border-t border-slate-100 px-6 py-4 rounded-b-2xl shadow-sm border border-slate-100 border-t-0 font-sans">
              <div className="text-slate-500 text-xs font-medium">
                Showing <span className="font-bold text-slate-700">{Math.min(filteredLeads.length, (currentPage - 1) * 50 + 1)}-{Math.min(filteredLeads.length, currentPage * 50)}</span> of <span className="font-bold text-slate-700">{filteredLeads.length}</span> leads
              </div>
              <div className="flex gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent text-xs font-semibold transition-all"
                >
                  Previous
                </button>
                <button
                  disabled={currentPage * 50 >= filteredLeads.length}
                  onClick={() => setCurrentPage(prev => prev + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent text-xs font-semibold transition-all"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

      </div>

      {/* Slide-out Sidebar Lead Detail Panel Drawer */}
      <AnimatePresence>
        {selectedLead && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLead(null)}
              className="fixed inset-0 bg-slate-900 z-40 cursor-pointer"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 20 }}
              className="fixed top-0 right-0 h-full w-full max-w-lg bg-white shadow-2xl border-l border-slate-100 z-50 flex flex-col pt-20"
            >
              
              {/* Drawer Header */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest block mb-1">
                    Customer Ingestion File
                  </span>
                  <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
                    {selectedLead.name}
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full border ${getStatusStyle(selectedLead.status)}`}>
                      {selectedLead.status}
                    </span>
                  </h3>
                </div>
                <button 
                  onClick={() => setSelectedLead(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Body Scroll */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                {/* Contact details */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-450 uppercase tracking-wider">Contact Info</h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3.5 text-xs text-slate-700">
                    <div className="flex items-center justify-between gap-4 group">
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-medium">{selectedLead.phone}</span>
                      </div>
                      <button
                        onClick={() => copyToClipboard(selectedLead.phone, "phone")}
                        className="text-xs text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedId === "phone" ? "Copied" : "Copy"}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-4 group border-t border-slate-100/60 pt-2.5">
                      <div className="flex items-center gap-2">
                        <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-medium">{selectedLead.email}</span>
                      </div>
                      <button
                        onClick={() => copyToClipboard(selectedLead.email, "email")}
                        className="text-xs text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedId === "email" ? "Copied" : "Copy"}
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-slate-650 border-t border-slate-100/60 pt-2.5">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>Location: {selectedLead.location}</span>
                    </div>
                  </div>
                </div>

                {/* Smart WhatsApp Actions Panel */}
                <div className="bg-emerald-50/40 border border-emerald-100/60 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-bold text-emerald-850 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                    Smart WhatsApp Action
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Generate an instant pre-templated follow-up message on WhatsApp based on their lead status (<strong>{selectedLead.status}</strong>).
                  </p>
                  {(() => {
                    const templates: Record<string, string> = {
                      "Attempted": `Hello ${selectedLead.name}, this is Growmore India Housing. We received your inquiry on Facebook regarding ${selectedLead.propertyInterest}. When is a good time to connect with you?`,
                      "Details Sent": `Hello ${selectedLead.name}, glad to hear you are interested in ${selectedLead.propertyInterest}. I have sent over the details and pricing. Let me know if you would like to schedule a site visit!`,
                      "Interested": `Hello ${selectedLead.name}, thank you for your interest in ${selectedLead.propertyInterest}. We have multiple units available. When can we plan a quick call?`,
                      "Visit Scheduled": `Hello ${selectedLead.name}, your site visit is scheduled at ${selectedLead.propertyInterest}. Our team will guide you. See you soon!`,
                      "Post Visit": `Hello ${selectedLead.name}, thank you for visiting ${selectedLead.propertyInterest}. We would love to know your feedback on the property.`,
                      "Negotiation": `Hello ${selectedLead.name}, regarding ${selectedLead.propertyInterest}, we have processed your special pricing request. Let's close the booking.`,
                      "Deal Closed": `Hello ${selectedLead.name}, congratulations on booking your dream home at ${selectedLead.propertyInterest}! Our team will coordinate the documentation.`,
                    };
                    const text = templates[selectedLead.status] || `Hello ${selectedLead.name}, this is Growmore India Housing regarding your interest in ${selectedLead.propertyInterest}. How can we assist you today?`;
                    const waUrl = `https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`;
                    
                    return (
                      <div className="space-y-2.5 pt-1">
                        <div className="bg-white p-2.5 rounded-lg border border-emerald-100/50 text-slate-655 italic text-xs leading-relaxed">
                          "{text}"
                        </div>
                        <a 
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-3 rounded-lg text-xs transition-colors flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.625 1.451 5.403.002 9.762-4.35 9.766-9.748.002-2.602-1.01-5.05-2.855-6.897C16.334 2.112 13.882 1.1 11.282 1.1c-5.412 0-9.771 4.352-9.775 9.752-.001 1.705.452 3.37 1.31 4.8l-.993 3.627 3.723-.975zm13.14-5.32c-.3-.15-1.77-.875-2.04-.975-.27-.1-.465-.15-.665.15-.2.3-.775.975-.95 1.175-.175.2-.35.225-.65.075-.3-.15-1.265-.467-2.41-1.485-.89-.795-1.49-1.77-1.665-2.07-.175-.3-.02-.46.13-.61.135-.133.3-.35.45-.525.15-.175.2-.3.3-.5.1-.2.05-.375-.025-.525-.075-.15-.665-1.6-.91-2.185-.24-.575-.48-.497-.66-.505-.17-.008-.365-.01-.56-.01-.2 0-.525.075-.8.375-.275.3-1.05 1.025-1.05 2.5s1.075 2.9 1.225 3.1c.15.2 2.11 3.22 5.11 4.52.714.31 1.27.494 1.703.633.717.227 1.37.195 1.885.118.574-.086 1.77-.723 2.02-1.388.25-.664.25-1.234.175-1.387-.075-.15-.275-.225-.575-.375z"/>
                          </svg>
                          Open WhatsApp Chat
                        </a>
                      </div>
                    );
                  })()}
                </div>

                {/* Property Details */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-450 uppercase tracking-wider">Requirements details</h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3.5 text-[11px] text-slate-700">
                    <div>
                      <span className="block text-slate-400 font-medium mb-1">Target Development Interest</span>
                      <span className="text-sm font-bold text-slate-800">{selectedLead.propertyInterest}</span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-medium mb-1">Ingested Campaign Name</span>
                      <span className="text-sm font-semibold text-slate-800">{selectedLead.campaignName || "Organic"}</span>
                    </div>
                    {selectedLead.requirements && (
                      <div>
                        <span className="block text-slate-400 font-medium mb-1">Specific Client Demands</span>
                        <span className="text-slate-600 block leading-relaxed bg-white border border-slate-100/60 p-3 rounded-lg">{selectedLead.requirements}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pipeline Status Action buttons */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-450 uppercase tracking-wider">Update Pipeline Progress</h4>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {[
                      { key: "Attempted", label: "Attempted" },
                      { key: "Details Sent", label: "Details Sent" },
                      { key: "Interested", label: "Interested" },
                      { key: "Visit Scheduled", label: "Visit Scheduled" },
                      { key: "Post Visit", label: "Post Visit" },
                      { key: "Negotiation", label: "Negotiation" },
                      { key: "Documentation", label: "Documentation" },
                      { key: "Deal Closed", label: "Deal Closed" }
                    ].map((btn) => (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => handleUpdateStatus(selectedLead.id, btn.key as Lead["status"])}
                        className={`py-2 px-3 border rounded-xl text-[11px] font-bold text-left transition-all ${
                          selectedLead.status === btn.key 
                            ? "bg-slate-900 border-slate-900 text-white shadow-sm"
                            : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Follow-up Notes Log */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-450 uppercase tracking-wider">CRM Follow-up Notes Log</h4>
                  
                  {/* Notes List */}
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {selectedLead.notes && selectedLead.notes.length > 0 ? (
                      selectedLead.notes.map((note) => (
                        <div key={note.id} className="bg-slate-50/80 border border-slate-100 p-3 rounded-xl space-y-1">
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="font-extrabold text-slate-800">{note.author}</span>
                            <span className="text-slate-400">{new Date(note.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="text-xs text-slate-655 leading-relaxed">{note.text}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 italic text-center py-4">No follow-up notes logged.</p>
                    )}
                  </div>

                  {/* Add Note Form */}
                  <form onSubmit={handleAddNote} className="space-y-2 pt-2">
                    <textarea
                      placeholder="Type a new follow-up comment..."
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs min-h-[70px] resize-none bg-slate-50/30"
                      required
                    />
                    <Button
                      type="submit"
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-4 h-4" />
                      Save Follow-up Note
                    </Button>
                  </form>
                </div>

              </div>

            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}
