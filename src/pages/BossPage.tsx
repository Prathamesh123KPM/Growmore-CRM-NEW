import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import { 
  Search, 
  Database, 
  RefreshCw, 
  PlusCircle, 
  Loader,
  FileSpreadsheet, 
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
  Users,
  Trash2,
  TrendingUp,
  Briefcase,
  Shield,
  Layers,
  ChevronRight,
  Facebook
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Lead, LeadNote, INITIAL_LEADS } from "./LeadsPage";
import { db, isFirebaseConfigured } from "../firebase";
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  writeBatch 
} from "firebase/firestore";

const MOCK_NAMES = ["Anil Mehta", "Karan Johar", "Ritu Sen", "Sunita Rao", "Deepak Gupta", "Pooja Hegde"];
const MOCK_PHONES = ["+91 91111 22222", "+91 92222 33333", "+91 93333 44444", "+91 94444 55555", "+91 95555 66666", "+91 96666 77777"];
const MOCK_EMAILS = ["anil.m@yahoo.com", "karan.j@gmail.com", "ritu.sen@outlook.com", "sunita.rao@hotmail.com", "d.gupta@gmail.com", "pooja.h@gmail.com"];
const MOCK_LOCATIONS = ["Mumbai", "Thane", "Palghar", "Boisar", "Pune"];
const MOCK_PROPERTIES = ["Thakur Galaxy (Boisar West)", "Shiv Shrushti (Vevoor)", "Rajlaxxmi Park (Boisar West)", "AV Smart City (Palghar)"];
const MOCK_CAMPAIGNS = ["Summer Housing Fest 2026", "AV Smart City Launch", "Shiv Shrushti Launches", "Organic Web Search"];
const MOCK_FORMS = ["Boisar Affordable 1BHK Promo", "Palghar Premium Villas Enquiry", "AV Smart City Brochure Request", "General Real Estate Consultation"];
const MOCK_ADS = ["Villas Premium Carousel - May 2026", "Boisar 1BHK Video Tour", "Smart Homes Palghar - Slide Ad", "Consultation Call Promo"];
const MOCK_REQUIREMENTS = [
  "Looking for 2 BHK premium villa with private garden in Palghar. Budget around 25-30 Lakhs.",
  "Interested in ready-to-move 1 BHK flat in Boisar West near the station. Needs parking space.",
  "Looking for 3 BHK premium apartment. Ready to pay booking amount if discount offered.",
  "Need professional consultation for real estate investment opportunities in Palghar-Boisar corridor. Budget 50L+.",
  "Requires 1 BHK smart home under 20 Lakhs.",
  "Need immediate booking for 2BHK. Need bank loan assistance details."
];

export default function BossPage() {
  const navigate = useNavigate();

  const [leads, setLeads] = useState<Lead[]>(() => {
    if (!isFirebaseConfigured) {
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
    }
    return [];
  });

  const [activeTab, setActiveTab] = useState<"performance" | "leads_database" | "campaign_router">("performance");
  
  // Campaign Assignment State
  const [campaignAssignments, setCampaignAssignments] = useState<Record<string, "boisar" | "saphale" | "palghar" | "virar">>(( ) => {
    const saved = localStorage.getItem("growmore_campaign_assignments");
    return saved ? JSON.parse(saved) : {};
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [newNoteText, setNewNoteText] = useState("");
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState("");
  const [employeeLocationFilter, setEmployeeLocationFilter] = useState("");

  // Bulk Operations State
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);

  // Toast Notifications State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Firestore Realtime Subscription Effect
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;

    const unsubscribe = onSnapshot(collection(db, "leads"), async (snapshot) => {
      if (snapshot.empty) {
        console.log("Firestore leads collection is empty. Seeding initial leads...");
        const batch = writeBatch(db);
        INITIAL_LEADS.forEach((lead) => {
          let assignedTo = lead.assignedTo;
          if (assignedTo === "user1" || assignedTo === "user5") assignedTo = "boisar" as any;
          else if (assignedTo === "user2") assignedTo = "saphale" as any;
          else if (assignedTo === "user3") assignedTo = "palghar" as any;
          else if (assignedTo === "user4") assignedTo = "virar" as any;
          const migratedLead = { ...lead, assignedTo };
          const docRef = doc(db, "leads", lead.id);
          batch.set(docRef, migratedLead);
        });
        try {
          await batch.commit();
        } catch (err) {
          console.error("Firestore seed batch commit failed:", err);
        }
      } else {
        const loadedLeads: Lead[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as Lead;
          let assignedTo = data.assignedTo;
          if (assignedTo === "user1" || assignedTo === "user5") assignedTo = "boisar" as any;
          else if (assignedTo === "user2") assignedTo = "saphale" as any;
          else if (assignedTo === "user3") assignedTo = "palghar" as any;
          else if (assignedTo === "user4") assignedTo = "virar" as any;
          loadedLeads.push({ ...data, assignedTo });
        });
        // Sort leads by date descending
        loadedLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setLeads(loadedLeads);
      }
    }, (error) => {
      console.error("Firestore leads subscription error:", error);
    });

    return () => unsubscribe();
  }, []);

  // Sync campaign assignments from Firestore if configured
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const unsubscribe = onSnapshot(collection(db, "campaign_assignments"), (snapshot) => {
      const assignments: Record<string, any> = {};
      snapshot.forEach((doc) => {
        assignments[doc.id] = doc.data().assignedTo;
      });
      setCampaignAssignments(assignments);
      localStorage.setItem("growmore_campaign_assignments", JSON.stringify(assignments));
    });
    return () => unsubscribe();
  }, []);

  // Save leads to localStorage (fallback mode only)
  useEffect(() => {
    if (!isFirebaseConfigured) {
      localStorage.setItem("growmore_leads", JSON.stringify(leads));
    }
  }, [leads]);

  // Keep currently viewed lead detailed drawer synced if another staff/client updates it in Firestore
  useEffect(() => {
    if (selectedLead) {
      const current = leads.find(l => l.id === selectedLead.id);
      if (current && JSON.stringify(current) !== JSON.stringify(selectedLead)) {
        setSelectedLead(current);
      }
    }
  }, [leads, selectedLead]);

  // Toast dismissal helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    triggerToast("Copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Helper to update a single lead both in state (fallback) and Firestore (live)
  const updateSingleLead = async (leadId: string, updateFn: (lead: Lead) => Lead) => {
    const targetLead = leads.find(l => l.id === leadId);
    if (!targetLead) return;

    const updated = updateFn(targetLead);
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "leads", leadId), updated);
      } catch (err) {
        console.error("Firestore update error:", err);
      }
    } else {
      setLeads(prev => prev.map(l => l.id === leadId ? updated : l));
    }
    
    // Update currently inspected lead details
    if (selectedLead?.id === leadId) {
      setSelectedLead(updated);
    }
  };

  // Create Mock Lead
  const handleCreateMockLead = async () => {
    const randomIdx = Math.floor(Math.random() * MOCK_NAMES.length);
    const campaign = MOCK_CAMPAIGNS[Math.floor(Math.random() * MOCK_CAMPAIGNS.length)];
    const platform = ["Facebook Ad", "Instagram Ad", "Website", "Organic"][Math.floor(Math.random() * 4)] as any;
    
    let assignedTo: any = undefined;
    const savedAssignments = localStorage.getItem("growmore_campaign_assignments");
    const campaignAssignments = savedAssignments ? JSON.parse(savedAssignments) : {};
    
    if ((platform === "Facebook Ad" || platform === "Instagram Ad") && campaignAssignments[campaign]) {
      assignedTo = campaignAssignments[campaign];
    } else {
      assignedTo = ["boisar", "saphale", "palghar", "virar"][Math.floor(Math.random() * 4)];
    }

    const newLead: Lead = {
      id: `LD-${Math.floor(10000 + Math.random() * 90000)}`,
      name: MOCK_NAMES[randomIdx],
      email: MOCK_EMAILS[randomIdx],
      phone: MOCK_PHONES[randomIdx],
      location: MOCK_LOCATIONS[Math.floor(Math.random() * MOCK_LOCATIONS.length)],
      createdAt: new Date().toISOString(),
      platform,
      formName: MOCK_FORMS[Math.floor(Math.random() * MOCK_FORMS.length)],
      adName: MOCK_ADS[Math.floor(Math.random() * MOCK_ADS.length)],
      campaignName: campaign,
      propertyInterest: MOCK_PROPERTIES[Math.floor(Math.random() * MOCK_PROPERTIES.length)],
      status: "Attempted",
      requirements: MOCK_REQUIREMENTS[Math.floor(Math.random() * MOCK_REQUIREMENTS.length)],
      notes: [
        {
          id: `note-${Date.now()}`,
          text: "Lead manually generated by Executive Boss Console.",
          createdAt: new Date().toISOString(),
          author: "Boss Panel"
        }
      ],
      assignedTo
    };

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "leads", newLead.id), newLead);
      } catch (err) {
        console.error("Firestore mock insert error:", err);
      }
    } else {
      setLeads(prev => [newLead, ...prev]);
    }
    triggerToast(`Added mock lead: ${newLead.name}`);
  };

  // Add notes as Boss
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !newNoteText.trim()) return;

    const newNote: LeadNote = {
      id: `note-${Date.now()}`,
      text: newNoteText.trim(),
      createdAt: new Date().toISOString(),
      author: "Executive Admin (Boss)"
    };

    updateSingleLead(selectedLead.id, (lead) => ({
      ...lead,
      notes: [...lead.notes, newNote]
    }));

    setNewNoteText("");
    triggerToast("Note added as Boss.");
  };

  // Status Change
  const handleStatusChange = (leadId: string, newStatus: Lead["status"]) => {
    updateSingleLead(leadId, (lead) => {
      const newNote: LeadNote = {
        id: `note-${Date.now()}`,
        text: `Status updated by Boss from '${lead.status}' to '${newStatus}'.`,
        createdAt: new Date().toISOString(),
        author: "Boss Panel"
      };
      return {
        ...lead,
        status: newStatus,
        notes: [...lead.notes, newNote]
      };
    });

    triggerToast(`Lead status updated to ${newStatus}`);
  };

  // Single Lead Assignment Change
  const handleAssignLead = (leadId: string, assignee: string) => {
    let assignedToVal: any = undefined;
    let subAssignedToVal: string | undefined = undefined;

    if (assignee && assignee !== "unassigned") {
      if (assignee.includes("-staff")) {
        const parts = assignee.split("-");
        assignedToVal = parts[0];
        subAssignedToVal = assignee;
      } else {
        assignedToVal = assignee;
        subAssignedToVal = undefined;
      }
    }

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

    let logText = "";
    if (assignee && assignee !== "unassigned") {
      if (subAssignedToVal) {
        logText = `Lead assigned by Boss directly to Employee ${employeeNames[subAssignedToVal] || subAssignedToVal} (${assignedToVal.toUpperCase()} Branch).`;
      } else {
        logText = `Lead assigned by Boss to ${assignedToVal.toUpperCase()} Sales Head.`;
      }
    } else {
      logText = "Lead marked unassigned by Boss.";
    }

    updateSingleLead(leadId, (lead) => {
      const newNote: LeadNote = {
        id: `note-${Date.now()}`,
        text: logText,
        createdAt: new Date().toISOString(),
        author: "Boss Panel"
      };
      return {
        ...lead,
        assignedTo: assignedToVal,
        subAssignedTo: subAssignedToVal,
        notes: [...lead.notes, newNote]
      };
    });

    triggerToast(assignee && assignee !== "unassigned" ? `Lead assigned to ${subAssignedToVal ? (employeeNames[subAssignedToVal] || assignee) : assignee.toUpperCase()}` : "Lead marked unassigned");
  };

  const handleAssignCampaign = async (campaignName: string, salesHead: "boisar" | "saphale" | "palghar" | "virar" | "") => {
    const updated = { ...campaignAssignments };
    if (salesHead) {
      updated[campaignName] = salesHead;
    } else {
      delete updated[campaignName];
    }
    setCampaignAssignments(updated);
    localStorage.setItem("growmore_campaign_assignments", JSON.stringify(updated));

    if (isFirebaseConfigured && db) {
      try {
        if (salesHead) {
          await setDoc(doc(db, "campaign_assignments", campaignName), { assignedTo: salesHead });
        } else {
          await deleteDoc(doc(db, "campaign_assignments", campaignName));
        }
      } catch (err) {
        console.error("Firestore campaign assignment update failed:", err);
      }
    }

    // Auto-assign existing leads of this campaign to the selected sales head
    if (salesHead) {
      const leadsToReassign = leads.filter(l => (l.platform === "Facebook Ad" || l.platform === "Instagram Ad") && l.campaignName === campaignName);
      if (leadsToReassign.length > 0) {
        if (isFirebaseConfigured && db) {
          try {
            const batch = writeBatch(db);
            const nowStr = new Date().toISOString();
            leadsToReassign.forEach((lead) => {
              const newNote: LeadNote = {
                id: `note-${Date.now()}-${lead.id}`,
                text: `Auto-assigned by Boss to ${salesHead.toUpperCase()} based on Facebook Campaign assignment rule.`,
                createdAt: nowStr,
                author: "Boss Panel"
              };
              batch.update(doc(db, "leads", lead.id), {
                assignedTo: salesHead,
                notes: [...lead.notes, newNote]
              });
            });
            await batch.commit();
          } catch (err) {
            console.error("Firestore batch campaign reassign failed:", err);
          }
        } else {
          setLeads(prev => prev.map(l => {
            if ((l.platform === "Facebook Ad" || l.platform === "Instagram Ad") && l.campaignName === campaignName) {
              const newNote: LeadNote = {
                id: `note-${Date.now()}-${l.id}`,
                text: `Auto-assigned by Boss to ${salesHead.toUpperCase()} based on Facebook Campaign assignment rule.`,
                createdAt: new Date().toISOString(),
                author: "Boss Panel"
              };
              return {
                ...l,
                assignedTo: salesHead,
                notes: [...l.notes, newNote]
              };
            }
            return l;
          }));
        }
        triggerToast(`Campaign '${campaignName}' routed to ${salesHead.toUpperCase()}. Assigned ${leadsToReassign.length} leads.`);
      } else {
        triggerToast(`Campaign '${campaignName}' routed to ${salesHead.toUpperCase()}.`);
      }
    } else {
      triggerToast(`Campaign '${campaignName}' routing cleared.`);
    }
  };

  // Extract unique campaigns received from Facebook
  const fbCampaigns = useMemo(() => {
    const campaignsSet = new Set<string>();
    leads.forEach(l => {
      if ((l.platform === "Facebook Ad" || l.platform === "Instagram Ad") && l.campaignName) {
        campaignsSet.add(l.campaignName);
      }
    });
    // Add default mock campaigns to populate the router by default
    MOCK_CAMPAIGNS.forEach(c => campaignsSet.add(c));
    return Array.from(campaignsSet);
  }, [leads]);

  // Bulk Assignment Update
  const handleBulkAssign = async (assignee: string) => {
    if (selectedLeadIds.length === 0) return;
    const authorName = "Boss Panel";
    const nowStr = new Date().toISOString();

    if (isFirebaseConfigured && db) {
      try {
        const batch = writeBatch(db);
        selectedLeadIds.forEach((leadId) => {
          const lead = leads.find(l => l.id === leadId);
          if (lead) {
            const newNote: LeadNote = {
              id: `note-${Date.now()}-${leadId}`,
              text: assignee 
                ? `Bulk reassigned by Boss to ${assignee.toUpperCase()}.` 
                : `Bulk marked unassigned by Boss.`,
              createdAt: nowStr,
              author: authorName
            };
            batch.update(doc(db, "leads", leadId), {
              assignedTo: (assignee || null) as any,
              notes: [...lead.notes, newNote]
            });
          }
        });
        await batch.commit();
      } catch (err) {
        console.error("Firestore bulk assign error:", err);
      }
    } else {
      const updatedLeads = leads.map(l => {
        if (selectedLeadIds.includes(l.id)) {
          const newNote: LeadNote = {
            id: `note-${Date.now()}-${l.id}`,
            text: assignee 
              ? `Bulk reassigned by Boss to ${assignee.toUpperCase()}.` 
              : `Bulk marked unassigned by Boss.`,
            createdAt: nowStr,
            author: authorName
          };
          return {
            ...l,
            assignedTo: (assignee || undefined) as any,
            notes: [...l.notes, newNote]
          };
        }
        return l;
      });
      setLeads(updatedLeads);
      if (selectedLead && selectedLeadIds.includes(selectedLead.id)) {
        const updatedSel = updatedLeads.find(l => l.id === selectedLead.id);
        if (updatedSel) setSelectedLead(updatedSel);
      }
    }

    setSelectedLeadIds([]);
    triggerToast(`Bulk assigned ${selectedLeadIds.length} leads to ${assignee ? assignee.toUpperCase() : "Unassigned"}`);
  };

  // Bulk Deletion
  const handleBulkDelete = async () => {
    if (selectedLeadIds.length === 0) return;
    if (window.confirm(`Are you sure you want to delete ${selectedLeadIds.length} selected leads?`)) {
      if (isFirebaseConfigured && db) {
        try {
          const batch = writeBatch(db);
          selectedLeadIds.forEach((leadId) => {
            batch.delete(doc(db, "leads", leadId));
          });
          await batch.commit();
        } catch (err) {
          console.error("Firestore bulk delete error:", err);
        }
      } else {
        setLeads(prev => prev.filter(l => !selectedLeadIds.includes(l.id)));
      }
      
      if (selectedLead && selectedLeadIds.includes(selectedLead.id)) {
        setSelectedLead(null);
      }
      setSelectedLeadIds([]);
      triggerToast("Selected leads deleted successfully.");
    }
  };

  // Single Deletion
  const handleDeleteLead = async (leadId: string) => {
    if (window.confirm("Are you sure you want to delete this lead?")) {
      if (isFirebaseConfigured && db) {
        try {
          await deleteDoc(doc(db, "leads", leadId));
        } catch (err) {
          console.error("Firestore delete error:", err);
        }
      } else {
        setLeads(prev => prev.filter(l => l.id !== leadId));
      }
      if (selectedLead?.id === leadId) {
        setSelectedLead(null);
      }
      triggerToast("Lead deleted.");
    }
  };

  // Reset Database
  const handleResetDatabase = async () => {
    if (window.confirm("Reset entire leads database to seed defaults? This deletes all custom updates and notes.")) {
      if (isFirebaseConfigured && db) {
        try {
          const batch = writeBatch(db);
          leads.forEach(l => {
            batch.delete(doc(db, "leads", l.id));
          });
          INITIAL_LEADS.forEach(l => {
            batch.set(doc(db, "leads", l.id), l);
          });
          await batch.commit();
        } catch (err) {
          console.error("Firestore database reset error:", err);
        }
      } else {
        localStorage.setItem("growmore_leads", JSON.stringify(INITIAL_LEADS));
        setLeads(INITIAL_LEADS);
      }
      setSelectedLeadIds([]);
      setSelectedLead(null);
      triggerToast("Database reset to defaults.");
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = "ID,Name,Email,Phone,Location,Date,Platform,Campaign,Property Interest,Status,Assignee,Requirements\n";
    const rows = leads.map(l => 
      `"${l.id}","${l.name}","${l.email}","${l.phone}","${l.location}","${l.createdAt.split('T')[0]}","${l.platform}","${l.campaignName}","${l.propertyInterest}","${l.status}","${l.assignedTo || 'Unassigned'}","${l.requirements.replace(/"/g, '""')}"`
    ).join("\n");
    
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.setAttribute("href", url);
    a.setAttribute("download", `growmore_boss_leads_report_${new Date().toISOString().split('T')[0]}.csv`);
    a.click();
    
    triggerToast("Exported database successfully!");
  };

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      const matchSearch = 
        l.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.phone.includes(searchQuery) ||
        l.campaignName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        l.propertyInterest.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchStatus = statusFilter ? l.status === statusFilter : true;
      
      let matchAssignee = true;
      if (assigneeFilter) {
        if (assigneeFilter === "unassigned") {
          matchAssignee = !l.assignedTo;
        } else if (assigneeFilter.includes("-staff")) {
          matchAssignee = l.subAssignedTo === assigneeFilter;
        } else {
          matchAssignee = l.assignedTo === assigneeFilter && !l.subAssignedTo;
        }
      }

      return matchSearch && matchStatus && matchAssignee;
    });
  }, [leads, searchQuery, statusFilter, assigneeFilter]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, assigneeFilter, activeTab]);

  const paginatedLeads = useMemo(() => {
    const startIndex = (currentPage - 1) * 50;
    return filteredLeads.slice(startIndex, startIndex + 50);
  }, [filteredLeads, currentPage]);

  // CRM Pipeline Funnel Stages counts
  const funnelStagesSummary = useMemo(() => {
    const stages = [
      { key: "Attempted", label: "Attempted", color: "from-blue-500 to-indigo-500", desc: "First contact" },
      { key: "Details Sent", label: "Details Sent", color: "from-indigo-500 to-purple-500", desc: "Pricing shared" },
      { key: "Interested", label: "Interested", color: "from-purple-500 to-pink-500", desc: "Warm leads" },
      { key: "Visit Scheduled", label: "Visit Scheduled", color: "from-pink-500 to-rose-500", desc: "Date locked" },
      { key: "Post Visit", label: "Post Visit", color: "from-rose-500 to-amber-500", desc: "Feedback taken" },
      { key: "Negotiation", label: "Negotiation", color: "from-amber-500 to-orange-500", desc: "Pricing review" },
      { key: "Deal Closed", label: "Deal Closed", color: "from-emerald-500 to-teal-500", desc: "Token paid!" }
    ];

    const totalLeads = leads.length;
    return stages.map(stg => {
      const count = leads.filter(l => l.status === stg.key).length;
      const percentage = totalLeads > 0 ? Math.round((count / totalLeads) * 100) : 0;
      return {
        ...stg,
        count,
        percentage
      };
    });
  }, [leads]);

  const getLeadTemperature = (status: string) => {
    if (["Visit Scheduled", "Negotiation", "Post Visit", "Deal Closed"].includes(status)) {
      return { label: "HOT", style: "bg-rose-50 text-rose-600 border-rose-100" };
    }
    if (["Interested", "Details Sent", "Re-Nurture"].includes(status)) {
      return { label: "WARM", style: "bg-amber-50 text-amber-600 border-amber-100" };
    }
    return { label: "COLD", style: "bg-slate-50 text-slate-500 border-slate-100" };
  };

  // Executive Staff Statistics Summary
  const staffSummary = useMemo(() => {
    const users = ["boisar", "saphale", "palghar", "virar"] as const;
    const labels = {
      boisar: "Boisar Sales Head",
      saphale: "Saphale Sales Head",
      palghar: "Palghar Sales Head",
      virar: "Virar Sales Head"
    };
    const locationMapping = {
      boisar: "Boisar",
      saphale: "Saphale",
      palghar: "Palghar",
      virar: "Virar"
    };

    return users.map((u, i) => {
      const uLeads = leads.filter(l => l.assignedTo === u);
      const total = uLeads.length;
      const closedWon = uLeads.filter(l => l.status === "Deal Closed").length;
      const inProgress = uLeads.filter(l => 
        ["Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Re-Nurture"].includes(l.status)
      ).length;
      const newLeads = uLeads.filter(l => l.status === "Attempted").length;
      const closedLost = uLeads.filter(l => 
        ["Not Interested", "Dead / No Response", "Duplicates"].includes(l.status)
      ).length;
      const conversionRate = total > 0 ? Math.round((closedWon / total) * 100) : 0;
      
      // Calculate total notes/logs added by this user
      let noteCount = 0;
      uLeads.forEach(l => {
        noteCount += l.notes.filter(n => 
          n.author.toLowerCase().includes(u) || 
          n.author.toLowerCase().includes(labels[u].toLowerCase())
        ).length;
      });

      return {
        id: u,
        label: labels[u],
        location: locationMapping[u],
        total,
        closedWon,
        inProgress,
        newLeads,
        closedLost,
        conversionRate,
        noteCount
      };
    });
  }, [leads]);

  // Executive Employees Summary (all 16 employees across 4 locations)
  const allEmployeesSummary = useMemo(() => {
    const locations = ["boisar", "saphale", "palghar", "virar"] as const;
    const locationNames: Record<string, string> = {
      boisar: "Boisar",
      saphale: "Saphale",
      palghar: "Palghar",
      virar: "Virar"
    };
    const names: Record<string, string[]> = {
      boisar: ["Amit Mishra (Executive)", "Sneha Patil (Associate)", "Vikas Dubey (Consultant)", "Neha Sharma (Trainee)"],
      saphale: ["Rajesh Kundra (Executive)", "Kiran Rane (Associate)", "Aarti Gupta (Consultant)", "Piyush Jain (Trainee)"],
      palghar: ["Siddharth Malhotra (Executive)", "Priya Nair (Associate)", "Ganesh Hegde (Consultant)", "Divya Teja (Trainee)"],
      virar: ["Rohan Mehra (Executive)", "Anjali Deshmukh (Associate)", "Sameer Joshi (Consultant)", "Pooja Sawant (Trainee)"]
    };

    const list: Array<{
      id: string;
      name: string;
      locationId: string;
      locationName: string;
      total: number;
      closedWon: number;
      inProgress: number;
      newLeads: number;
      conversionRate: number;
    }> = [];

    locations.forEach(loc => {
      [1, 2, 3, 4].forEach(idx => {
        const id = `${loc}-staff${idx}`;
        const name = names[loc]?.[idx - 1] || `${loc.toUpperCase()} Staff ${idx}`;
        
        // Calculate leads assigned to this specific employee
        const staffLeads = leads.filter(l => {
          const normalizedAssigned = l.assignedTo === "user1" || l.assignedTo === "boisar" ? "boisar" :
                                    l.assignedTo === "user2" || l.assignedTo === "saphale" ? "saphale" :
                                    l.assignedTo === "user3" || l.assignedTo === "palghar" ? "palghar" :
                                    l.assignedTo === "user4" || l.assignedTo === "virar" ? "virar" : l.assignedTo;
          return normalizedAssigned === loc && l.subAssignedTo === id;
        });

        const total = staffLeads.length;
        const closedWon = staffLeads.filter(l => l.status === "Deal Closed").length;
        const inProgress = staffLeads.filter(l => 
          ["Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Re-Nurture"].includes(l.status)
        ).length;
        const newLeads = staffLeads.filter(l => l.status === "Attempted").length;
        const conversionRate = total > 0 ? Math.round((closedWon / total) * 100) : 0;

        list.push({
          id,
          name,
          locationId: loc,
          locationName: locationNames[loc],
          total,
          closedWon,
          inProgress,
          newLeads,
          conversionRate
        });
      });
    });

    return list;
  }, [leads]);

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    return allEmployeesSummary.filter(emp => {
      const matchSearch = emp.name.toLowerCase().includes(employeeSearchQuery.toLowerCase());
      const matchLocation = employeeLocationFilter ? emp.locationId === employeeLocationFilter : true;
      return matchSearch && matchLocation;
    });
  }, [allEmployeesSummary, employeeSearchQuery, employeeLocationFilter]);



  // Total DB Stats
  const databaseStats = useMemo(() => {
    const total = leads.length;
    const unassigned = leads.filter(l => !l.assignedTo).length;
    const closedWon = leads.filter(l => l.status === "Deal Closed").length;
    const conversionRate = total > 0 ? Math.round((closedWon / total) * 100) : 0;
    return { total, unassigned, closedWon, conversionRate };
  }, [leads]);

  // Lead selection checkboxes togglers
  const handleSelectLead = (leadId: string) => {
    setSelectedLeadIds(prev => 
      prev.includes(leadId) ? prev.filter(id => id !== leadId) : [...prev, leadId]
    );
  };

  const handleSelectAllLeads = () => {
    if (selectedLeadIds.length === filteredLeads.length) {
      setSelectedLeadIds([]);
    } else {
      setSelectedLeadIds(filteredLeads.map(l => l.id));
    }
  };

  // Color mappings
  const getStatusStyle = (status: Lead["status"]) => {
    switch (status) {
      case "Attempted": return "bg-blue-50 text-blue-700 border-blue-200";
      case "Details Sent": return "bg-sky-50 text-sky-700 border-sky-200";
      case "Interested": return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "Visit Scheduled": return "bg-violet-50 text-violet-700 border-violet-200";
      case "Post Visit": return "bg-purple-50 text-purple-700 border-purple-200";
      case "Negotiation": return "bg-amber-50 text-amber-700 border-amber-200";
      case "Documentation": return "bg-orange-50 text-orange-700 border-orange-200";
      case "Deal Closed": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Not Interested": return "bg-rose-50 text-rose-700 border-rose-200";
      case "Dead / No Response": return "bg-slate-50 text-slate-700 border-slate-200";
      case "Re-Nurture": return "bg-teal-50 text-teal-700 border-teal-200";
      case "Duplicates": return "bg-gray-100 text-gray-700 border-gray-200";
      default: return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  const getSourceIcon = (platform: Lead["platform"]) => {
    switch (platform) {
      case "Facebook Ad":
        return <div className="w-5 h-5 rounded-md bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-[10px]">FB</div>;
      case "Instagram Ad":
        return <div className="w-5 h-5 rounded-md bg-pink-100 flex items-center justify-center text-pink-600 font-bold text-[10px]">IG</div>;
      case "Website":
        return <div className="w-5 h-5 rounded-md bg-teal-100 flex items-center justify-center text-teal-600 font-bold text-[10px]">WS</div>;
      default:
        return <div className="w-5 h-5 rounded-md bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-[10px]">ORG</div>;
    }
  };

  const getSubAssignedName = (lead: Lead) => {
    if (!lead.subAssignedTo || !lead.assignedTo) return null;
    
    const loc = lead.assignedTo;
    const match = lead.subAssignedTo.match(/-staff(\d+)$/);
    if (!match) return lead.subAssignedTo;
    
    const idx = parseInt(match[1]) - 1;
    const names: Record<string, string[]> = {
      boisar: ["Amit Mishra (Executive)", "Sneha Patil (Associate)", "Vikas Dubey (Consultant)", "Neha Sharma (Trainee)"],
      saphale: ["Rajesh Kundra (Executive)", "Kiran Rane (Associate)", "Aarti Gupta (Consultant)", "Piyush Jain (Trainee)"],
      palghar: ["Siddharth Malhotra (Executive)", "Priya Nair (Associate)", "Ganesh Hegde (Consultant)", "Divya Teja (Trainee)"],
      virar: ["Rohan Mehra (Executive)", "Anjali Deshmukh (Associate)", "Sameer Joshi (Consultant)", "Pooja Sawant (Trainee)"]
    };
    
    return names[loc]?.[idx] || lead.subAssignedTo;
  };

  const getAssignmentSelectValue = (lead: Lead) => {
    if (!lead.assignedTo) return "";
    return lead.subAssignedTo || lead.assignedTo;
  };

  const getStaffBadgeColor = (staffId?: string) => {
    switch (staffId) {
      case "boisar":
      case "user1": return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "saphale":
      case "user2": return "bg-violet-50 text-violet-700 border-violet-200";
      case "palghar":
      case "user3": return "bg-teal-50 text-teal-700 border-teal-200";
      case "virar":
      case "user4": return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "user5": return "bg-amber-50 text-amber-700 border-amber-200";
      default: return "bg-slate-100 text-slate-500 border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Executive Dark Header Banner */}
      <div className="relative pt-32 pb-16 lg:pt-40 lg:pb-24 bg-gradient-to-r from-slate-900 to-indigo-950 overflow-hidden text-white">
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?q=80&w=2000&auto=format&fit=crop"
            alt="Dashboard"
            className="w-full h-full object-cover opacity-10 filter grayscale"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/90 to-transparent" />
        </div>
        
        <div className="container relative z-10 mx-auto px-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="text-indigo-400 font-bold uppercase tracking-widest text-xs mb-3 block flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                EXECUTIVE MANAGEMENT CONSOLE
              </span>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight">
                Boss <span className="text-indigo-400 italic">Control</span> Dashboard
              </h1>
              <p className="text-sm md:text-base text-slate-400 max-w-xl mt-3">
                Full-scale authority over lead assignments, staff performance monitoring, and CRM databases.
              </p>
            </motion.div>
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="flex flex-wrap items-center gap-3"
            >
              <div className="flex items-center gap-2 bg-slate-800 px-3.5 py-2.5 rounded-xl border border-slate-700 mr-2 text-white">
                <span className="text-slate-400 text-xs font-semibold">Workspace:</span>
                <select
                  value="boss"
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "admin") navigate("/leads");
                    else navigate(`/${val}`);
                  }}
                  className="bg-transparent text-white text-xs font-bold outline-none border-none cursor-pointer focus:ring-0"
                  style={{ colorScheme: 'dark' }}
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

              <button
                onClick={handleCreateMockLead}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center gap-2 border border-slate-700 text-sm"
              >
                <PlusCircle className="w-4 h-4 text-indigo-400" />
                Add Mock Lead
              </button>
              <button
                onClick={handleExportCSV}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center gap-2 border border-slate-700 text-sm"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                Export CSV
              </button>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Database Overview Cards */}
      <div className="container mx-auto px-4 -mt-8 relative z-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-5 rounded-2xl shadow-md border border-slate-100 flex flex-col justify-between"
          >
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block mb-1">Total Leads Ingested</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-sans font-black text-slate-900">{databaseStats.total}</span>
              <span className="text-xs font-semibold text-slate-500">records</span>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white p-5 rounded-2xl shadow-md border border-slate-100 flex flex-col justify-between"
          >
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block mb-1">Unassigned Queue</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-sans font-black text-amber-600">{databaseStats.unassigned}</span>
              <span className="text-xs font-semibold text-slate-500">leads</span>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white p-5 rounded-2xl shadow-md border border-slate-100 flex flex-col justify-between"
          >
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block mb-1">Won Conversions</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-sans font-black text-emerald-600">{databaseStats.closedWon}</span>
              <span className="text-xs font-semibold text-slate-500">leads</span>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white p-5 rounded-2xl shadow-md border border-slate-100 flex flex-col justify-between"
          >
            <span className="text-slate-400 text-xs font-bold uppercase tracking-wider block mb-1">Conversion Ratio</span>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-sans font-black text-slate-900">{databaseStats.conversionRate}%</span>
              <span className="text-xs font-semibold text-slate-500">ratio</span>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Main Boss Views Tabs */}
      <div className="container mx-auto px-4 mt-8">
        <div className="flex border-b border-slate-200 mb-6 gap-6">
          <button
            onClick={() => setActiveTab("performance")}
            className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${activeTab === "performance" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-400 hover:text-slate-600"}`}
          >
            <Users className="w-4 h-4" />
            Staff Performance Monitor
          </button>
          
          <button
            onClick={() => setActiveTab("campaign_router")}
            className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${activeTab === "campaign_router" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-400 hover:text-slate-600"}`}
          >
            <RefreshCw className="w-4 h-4" />
            Facebook Campaign Router
          </button>

          <button
            onClick={() => setActiveTab("leads_database")}
            className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${activeTab === "leads_database" ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-400 hover:text-slate-600"}`}
          >
            <Layers className="w-4 h-4" />
            Unified Leads Control
          </button>
        </div>

        {activeTab === "performance" ? (
          /* PERFORMANCE TAB */
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {staffSummary.map((staff, idx) => {
                // Color codes per staff member
                const themeColors = [
                  { border: "hover:border-indigo-300", accent: "text-indigo-600 bg-indigo-50", fill: "bg-indigo-600", dot: "bg-indigo-500" },
                  { border: "hover:border-violet-300", accent: "text-violet-600 bg-violet-50", fill: "bg-violet-600", dot: "bg-violet-500" },
                  { border: "hover:border-teal-300", accent: "text-teal-600 bg-teal-50", fill: "bg-teal-600", dot: "bg-teal-500" },
                  { border: "hover:border-emerald-300", accent: "text-emerald-600 bg-emerald-50", fill: "bg-emerald-600", dot: "bg-emerald-500" },
                ][idx];

                return (
                  <motion.div
                    key={staff.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    onClick={() => navigate(`/${staff.id}`)}
                    className={`bg-white rounded-2xl p-5 border border-slate-100 shadow-sm transition-all duration-300 cursor-pointer ${themeColors.border} flex flex-col justify-between h-[210px] group`}
                  >
                    <div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs font-black text-slate-805 truncate group-hover:text-indigo-650 transition-colors" title={staff.label}>
                          {staff.label}
                        </span>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-md shrink-0 border border-slate-100/50 shadow-2xs ${themeColors.accent}`}>
                          📍 {staff.location}
                        </span>
                      </div>
                      
                      <div className="mt-4 flex items-baseline gap-2">
                        <span className="text-3xl font-black text-slate-900">{staff.total}</span>
                        <span className="text-xs text-slate-400 font-semibold">Leads</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3 flex flex-wrap gap-2 justify-between items-center text-[10px] sm:text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-slate-400">New:</span>
                        <span className="font-bold text-indigo-600">{staff.newLeads}</span>
                        <span className="text-slate-300">|</span>
                        <span className="text-slate-400">Active:</span>
                        <span className="font-bold text-amber-600">{staff.inProgress}</span>
                      </div>
                      <div className="shrink-0">
                        <span className="bg-emerald-50 text-emerald-700 font-black px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] whitespace-nowrap">
                          {staff.conversionRate}% Win
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Branch Employees Roster Section */}
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-5">
                <div>
                  <h3 className="text-xl font-bold font-sans text-slate-800 flex items-center gap-2">
                    <Users className="w-5.5 h-5.5 text-indigo-600" />
                    Branch Employees Roster
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Performance stats of all 16 staff members across all 4 region locations.
                  </p>
                </div>
                
                {/* Search & Location Filter Controls */}
                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                  <div className="relative flex-grow md:flex-grow-0 md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search employee by name..."
                      value={employeeSearchQuery}
                      onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs transition-colors bg-slate-50/50"
                    />
                  </div>
                  
                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-1.5">Location</span>
                    <select
                      value={employeeLocationFilter}
                      onChange={(e) => setEmployeeLocationFilter(e.target.value)}
                      className="bg-transparent border-none outline-none py-1.5 pr-2 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <option value="">All Locations</option>
                      <option value="boisar">Boisar</option>
                      <option value="saphale">Saphale</option>
                      <option value="palghar">Palghar</option>
                      <option value="virar">Virar</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Employees Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-3 px-4">Employee Details</th>
                      <th className="py-3 px-4">Branch Location</th>
                      <th className="py-3 px-4 text-center">Total Assigned</th>
                      <th className="py-3 px-4 text-center">New Leads</th>
                      <th className="py-3 px-4 text-center">Active Leads</th>
                      <th className="py-3 px-4 text-center">Won Leads</th>
                      <th className="py-3 px-4 text-right">Conversion Ratio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredEmployees.length > 0 ? (
                      filteredEmployees.map((emp) => {
                        const locationColors: Record<string, string> = {
                          boisar: "bg-indigo-50 text-indigo-700 border-indigo-100",
                          saphale: "bg-violet-50 text-violet-700 border-violet-100",
                          palghar: "bg-teal-50 text-teal-700 border-teal-100",
                          virar: "bg-emerald-50 text-emerald-700 border-emerald-100"
                        };
                        return (
                          <tr key={emp.id} className="hover:bg-slate-50/30 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-800">{emp.name}</div>
                              <div className="text-[10px] text-slate-400 font-semibold mt-0.5 uppercase tracking-wide">ID: {emp.id}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`inline-flex items-center border text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${locationColors[emp.locationId] || 'bg-slate-100 text-slate-700'}`}>
                                {emp.locationName}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center font-bold text-slate-750">{emp.total}</td>
                            <td className="py-3.5 px-4 text-center">
                              <span className="font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md text-[10px]">
                                {emp.newLeads}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span className="font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-md text-[10px]">
                                {emp.inProgress}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md text-[10px]">
                                {emp.closedWon}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <div className="w-16 bg-slate-100 h-2 rounded-full overflow-hidden hidden sm:block">
                                  <div 
                                    className="bg-emerald-500 h-full rounded-full"
                                    style={{ width: `${emp.conversionRate}%` }}
                                  />
                                </div>
                                <span className="font-black text-emerald-650 text-[11px]">{emp.conversionRate}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400 font-semibold">
                          No employees found matching the filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* CRM Conversion Funnel */}
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm p-6 space-y-4">
              <div>
                <h3 className="text-lg font-bold font-sans text-slate-800 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-indigo-600" />
                  Interactive CRM Conversion Funnel
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Visualize the volume of active leads progressing through your real estate sales pipeline.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                {funnelStagesSummary.map((stage) => {
                  const totalLeads = leads.length;
                  const widthPercent = totalLeads > 0 ? (stage.count / totalLeads) * 100 : 0;
                  return (
                    <div key={stage.key} className="space-y-1">
                      <div className="flex justify-between items-center text-xs font-semibold text-slate-600">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-slate-350" />
                          {stage.label}
                          <span className="text-[10px] text-slate-400 font-normal">({stage.desc})</span>
                        </span>
                        <span className="font-bold text-slate-800">{stage.count} ({stage.percentage}%)</span>
                      </div>
                      <div className="w-full bg-slate-50 h-5 rounded-lg overflow-hidden border border-slate-100 relative">
                        <div 
                          className={`h-full bg-gradient-to-r ${stage.color} opacity-85 rounded-r-md transition-all duration-700`}
                          style={{ width: `${Math.max(widthPercent, 2)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Database Maintenance and Ingestion controls */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h4 className="text-md font-bold text-slate-800">Database Administration & Control Panel</h4>
                <p className="text-xs text-slate-400 mt-1">Configure CRM ingestion resets, download spreadsheet backups, or clear records.</p>
              </div>
              <div className="flex items-center gap-3">
                <Button 
                  onClick={handleResetDatabase}
                  variant="outline" 
                  className="border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold rounded-xl"
                >
                  Reset Database
                </Button>
                <Button 
                  onClick={handleCreateMockLead}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl"
                >
                  <PlusCircle className="w-4 h-4 mr-1.5" />
                  Simulate New Lead Influx
                </Button>
              </div>
            </div>
          </div>
        ) : activeTab === "campaign_router" ? (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                <div>
                  <h3 className="text-xl font-bold font-sans text-slate-800 flex items-center gap-2">
                    <Facebook className="w-6 h-6 text-blue-600" />
                    Facebook Campaign Assignment Matrix
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Route incoming Facebook Ads campaigns to specific location-based Sales Heads. Changing an assignment will automatically update existing and future Facebook leads of that campaign.
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-4 px-6">Facebook Campaign Name</th>
                      <th className="py-4 px-4">Leads count</th>
                      <th className="py-4 px-4">Assigned Sales Head (Location)</th>
                      <th className="py-4 px-6 text-right">Routing Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {fbCampaigns.map((campaignName) => {
                      const leadsCount = leads.filter(l => l.campaignName === campaignName).length;
                      const assignedSalesHead = campaignAssignments[campaignName] || "";
                      return (
                        <tr key={campaignName} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-4 px-6 font-semibold text-slate-800 flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
                              <Facebook className="w-4 h-4" />
                            </div>
                            <div>
                              <span>{campaignName}</span>
                              <span className="block text-[10px] text-slate-400 font-medium">Source: Facebook Lead Gen API</span>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span className="font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg text-xs">
                              {leadsCount} leads
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            <select
                              value={assignedSalesHead}
                              onChange={(e) => handleAssignCampaign(campaignName, e.target.value as any)}
                              className={`border text-xs font-semibold py-1.5 px-3 rounded-xl outline-none cursor-pointer ${
                                assignedSalesHead 
                                  ? getStaffBadgeColor(assignedSalesHead) 
                                  : "bg-slate-100 text-slate-500 border-slate-200"
                              }`}
                            >
                              <option value="">Select Location Sales Head...</option>
                              <option value="boisar">Boisar Sales Head</option>
                              <option value="saphale">Saphale Sales Head</option>
                              <option value="palghar">Palghar Sales Head</option>
                              <option value="virar">Virar Sales Head</option>
                            </select>
                          </td>
                          <td className="py-4 px-6 text-right">
                            {assignedSalesHead ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                                <CheckCircle className="w-3.5 h-3.5" />
                                Active Routing
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100">
                                <AlertCircle className="w-3.5 h-3.5 animate-pulse" />
                                Unassigned Campaign
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Visual routing flow illustration */}
            <div className="bg-slate-900 rounded-2xl p-6 text-white border border-slate-800">
              <h4 className="text-md font-bold text-slate-200 mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-400" />
                Active Routing Diagram
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 text-center">
                  <span className="text-xs text-blue-400 font-bold uppercase tracking-wider block mb-1">Incoming Stream</span>
                  <div className="text-xl font-bold flex items-center justify-center gap-2 mt-2">
                    <Facebook className="w-6 h-6 text-blue-500 fill-blue-500/20" />
                    FB Lead Ads API
                  </div>
                  <p className="text-[10px] text-slate-400 mt-2">Simulated webhook or real-time polling fetches leads instantly.</p>
                </div>
                
                <div className="flex flex-col items-center justify-center text-slate-500 text-xs py-2">
                  <div className="w-full h-px bg-slate-800 relative my-2">
                    <div className="absolute top-1/2 left-1/2 -translate-y-1/2 -translate-x-1/2 bg-slate-900 px-3 font-semibold text-indigo-400 text-[10px]">
                      ROUTING ENGINE
                    </div>
                  </div>
                  <ChevronRight className="w-6 h-6 text-indigo-400 animate-pulse hidden md:block" />
                </div>
                
                <div className="bg-slate-800 p-4 rounded-xl border border-slate-700 space-y-2.5">
                  <span className="text-xs text-emerald-400 font-bold uppercase tracking-wider block text-center mb-1">Target Sales Heads</span>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-850 text-center">
                      <span className="block font-bold text-white">Boisar SH</span>
                      <span className="text-[9px] text-slate-500">
                        {leads.filter(l => l.assignedTo === 'boisar').length} active leads
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-850 text-center">
                      <span className="block font-bold text-white">Saphale SH</span>
                      <span className="text-[9px] text-slate-500">
                        {leads.filter(l => l.assignedTo === 'saphale').length} active leads
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-850 text-center">
                      <span className="block font-bold text-white">Palghar SH</span>
                      <span className="text-[9px] text-slate-500">
                        {leads.filter(l => l.assignedTo === 'palghar').length} active leads
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-850 text-center">
                      <span className="block font-bold text-white">Virar SH</span>
                      <span className="text-[9px] text-slate-500">
                        {leads.filter(l => l.assignedTo === 'virar').length} active leads
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* UNIFIED LEADS TAB */
          <div className="space-y-4">
            {/* Filter controls */}
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
              <div className="relative flex-grow max-w-lg">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search lead by name, email, phone, location..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-sm transition-colors"
                />
              </div>

              <div className="flex flex-wrap gap-3 items-center">
                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5">
                  <span className="text-xs text-slate-400 font-bold pr-2 border-r border-slate-200 uppercase tracking-wider">Status</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-transparent py-2 pl-2 pr-4 outline-none text-xs font-semibold text-slate-700 cursor-pointer"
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
                    <option value="Re-Nurture">Re-Nurture</option>
                    <option value="Duplicates">Duplicates</option>
                  </select>
                </div>

                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5">
                  <span className="text-xs text-slate-400 font-bold pr-2 border-r border-slate-200 uppercase tracking-wider">Assignee</span>
                  <select
                    value={assigneeFilter}
                    onChange={(e) => setAssigneeFilter(e.target.value)}
                    className="bg-transparent py-2 pl-2 pr-4 outline-none text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value="">All Staff</option>
                    <option value="unassigned">Unassigned</option>
                    <optgroup label="Sales Heads (Branch Locations)">
                      <option value="boisar">Boisar Sales Head</option>
                      <option value="saphale">Saphale Sales Head</option>
                      <option value="palghar">Palghar Sales Head</option>
                      <option value="virar">Virar Sales Head</option>
                    </optgroup>
                    <optgroup label="Boisar Branch Staff">
                      <option value="boisar-staff1">Amit Mishra (Executive)</option>
                      <option value="boisar-staff2">Sneha Patil (Associate)</option>
                      <option value="boisar-staff3">Vikas Dubey (Consultant)</option>
                      <option value="boisar-staff4">Neha Sharma (Trainee)</option>
                    </optgroup>
                    <optgroup label="Saphale Branch Staff">
                      <option value="saphale-staff1">Rajesh Kundra (Executive)</option>
                      <option value="saphale-staff2">Kiran Rane (Associate)</option>
                      <option value="saphale-staff3">Aarti Gupta (Consultant)</option>
                      <option value="saphale-staff4">Piyush Jain (Trainee)</option>
                    </optgroup>
                    <optgroup label="Palghar Branch Staff">
                      <option value="palghar-staff1">Siddharth Malhotra (Executive)</option>
                      <option value="palghar-staff2">Priya Nair (Associate)</option>
                      <option value="palghar-staff3">Ganesh Hegde (Consultant)</option>
                      <option value="palghar-staff4">Divya Teja (Trainee)</option>
                    </optgroup>
                    <optgroup label="Virar Branch Staff">
                      <option value="virar-staff1">Rohan Mehra (Executive)</option>
                      <option value="virar-staff2">Anjali Deshmukh (Associate)</option>
                      <option value="virar-staff3">Sameer Joshi (Consultant)</option>
                      <option value="virar-staff4">Pooja Sawant (Trainee)</option>
                    </optgroup>
                  </select>
                </div>

                {(searchQuery || statusFilter || assigneeFilter) && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("");
                      setAssigneeFilter("");
                    }}
                    className="text-xs font-bold text-indigo-600 hover:text-indigo-700 py-2 hover:underline"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>

            {/* Unified Leads Table Card */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                      <th className="py-4 px-4 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={filteredLeads.length > 0 && selectedLeadIds.length === filteredLeads.length}
                          onChange={handleSelectAllLeads}
                          className="rounded border-slate-300 text-indigo-650 focus:ring-indigo-500 cursor-pointer"
                        />
                      </th>
                      <th className="py-4 px-4">Lead Details</th>
                      <th className="py-4 px-4">Property Interest</th>
                      <th className="py-4 px-4">Source Campaign</th>
                      <th className="py-4 px-4">Status</th>
                      <th className="py-4 px-4">Current Assignee</th>
                      <th className="py-4 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {paginatedLeads.length > 0 ? (
                      paginatedLeads.map((lead) => (
                        <tr 
                          key={lead.id}
                          onClick={() => setSelectedLead(lead)}
                          className={`hover:bg-slate-50/50 transition-colors cursor-pointer ${selectedLead?.id === lead.id ? 'bg-slate-50' : ''}`}
                        >
                          <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedLeadIds.includes(lead.id)}
                              onChange={() => handleSelectLead(lead.id)}
                              className="rounded border-slate-300 text-indigo-650 focus:ring-indigo-500 cursor-pointer"
                            />
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-800">{lead.name}</span>
                              {(() => {
                                const temp = getLeadTemperature(lead.status);
                                return (
                                  <span className={`text-[8px] font-extrabold px-1.5 py-0.5 rounded border tracking-wider shrink-0 ${temp.style}`}>
                                    {temp.label}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="text-xs text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>{lead.phone}</span>
                              <span>•</span>
                              <span>{lead.location}</span>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span className="font-medium text-slate-700 flex items-center gap-1.5">
                              <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {lead.propertyInterest}
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-1.5 text-slate-600 font-medium">
                              {getSourceIcon(lead.platform)}
                              <span className="truncate max-w-[150px]">{lead.campaignName}</span>
                            </div>
                          </td>
                          <td className="py-4 px-4">
                            <span className={`inline-flex items-center border text-[11px] font-bold px-2 py-0.5 rounded-full ${getStatusStyle(lead.status)}`}>
                              {lead.status}
                            </span>
                          </td>
                          <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                            <select
                              value={getAssignmentSelectValue(lead)}
                              onChange={(e) => handleAssignLead(lead.id, e.target.value)}
                              className={`border text-xs font-semibold py-1.5 px-2.5 rounded-lg outline-none cursor-pointer w-full max-w-[200px] ${
                                lead.subAssignedTo 
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200" 
                                  : getStaffBadgeColor(lead.assignedTo)
                              }`}
                            >
                              <option value="">Unassigned</option>
                              <optgroup label="Sales Heads (Branch Locations)">
                                <option value="boisar">Boisar Sales Head</option>
                                <option value="saphale">Saphale Sales Head</option>
                                <option value="palghar">Palghar Sales Head</option>
                                <option value="virar">Virar Sales Head</option>
                              </optgroup>
                              <optgroup label="Boisar Branch Staff">
                                <option value="boisar-staff1">Amit Mishra (Executive)</option>
                                <option value="boisar-staff2">Sneha Patil (Associate)</option>
                                <option value="boisar-staff3">Vikas Dubey (Consultant)</option>
                                <option value="boisar-staff4">Neha Sharma (Trainee)</option>
                              </optgroup>
                              <optgroup label="Saphale Branch Staff">
                                <option value="saphale-staff1">Rajesh Kundra (Executive)</option>
                                <option value="saphale-staff2">Kiran Rane (Associate)</option>
                                <option value="saphale-staff3">Aarti Gupta (Consultant)</option>
                                <option value="saphale-staff4">Piyush Jain (Trainee)</option>
                              </optgroup>
                              <optgroup label="Palghar Branch Staff">
                                <option value="palghar-staff1">Siddharth Malhotra (Executive)</option>
                                <option value="palghar-staff2">Priya Nair (Associate)</option>
                                <option value="palghar-staff3">Ganesh Hegde (Consultant)</option>
                                <option value="palghar-staff4">Divya Teja (Trainee)</option>
                              </optgroup>
                              <optgroup label="Virar Branch Staff">
                                <option value="virar-staff1">Rohan Mehra (Executive)</option>
                                <option value="virar-staff2">Anjali Deshmukh (Associate)</option>
                                <option value="virar-staff3">Sameer Joshi (Consultant)</option>
                                <option value="virar-staff4">Pooja Sawant (Trainee)</option>
                              </optgroup>
                            </select>
                          </td>
                          <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleDeleteLead(lead.id)}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg transition-colors"
                              title="Delete Lead"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-slate-400">
                          <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                          No leads matched your search or filters.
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
        )}
      </div>

      {/* Floating Bulk Action Bar */}
      <AnimatePresence>
        {selectedLeadIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 50, x: "-50%" }}
            className="fixed bottom-10 left-1/2 z-40 bg-slate-900 border border-slate-800 text-white px-6 py-4 rounded-2xl shadow-2xl flex flex-col sm:flex-row items-center gap-4 animate-in slide-in-from-bottom"
          >
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-indigo-400" />
              <span className="text-sm font-semibold">{selectedLeadIds.length} leads selected</span>
            </div>
            
            <div className="hidden sm:block h-6 w-px bg-slate-800 mx-2" />
            
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-slate-400">Bulk Reassign:</span>
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    handleBulkAssign(e.target.value);
                    e.target.value = "";
                  }
                }}
                className="bg-slate-800 text-white text-xs font-semibold py-1.5 px-3 rounded-xl border border-slate-700 outline-none cursor-pointer hover:bg-slate-750"
              >
                <option value="">Select Staff...</option>
                <option value="unassigned">Unassign Leads</option>
                <optgroup label="Sales Heads (Branch Locations)">
                  <option value="boisar">Boisar Sales Head</option>
                  <option value="saphale">Saphale Sales Head</option>
                  <option value="palghar">Palghar Sales Head</option>
                  <option value="virar">Virar Sales Head</option>
                </optgroup>
                <optgroup label="Boisar Branch Staff">
                  <option value="boisar-staff1">Amit Mishra (Executive)</option>
                  <option value="boisar-staff2">Sneha Patil (Associate)</option>
                  <option value="boisar-staff3">Vikas Dubey (Consultant)</option>
                  <option value="boisar-staff4">Neha Sharma (Trainee)</option>
                </optgroup>
                <optgroup label="Saphale Branch Staff">
                  <option value="saphale-staff1">Rajesh Kundra (Executive)</option>
                  <option value="saphale-staff2">Kiran Rane (Associate)</option>
                  <option value="saphale-staff3">Aarti Gupta (Consultant)</option>
                  <option value="saphale-staff4">Piyush Jain (Trainee)</option>
                </optgroup>
                <optgroup label="Palghar Branch Staff">
                  <option value="palghar-staff1">Siddharth Malhotra (Executive)</option>
                  <option value="palghar-staff2">Priya Nair (Associate)</option>
                  <option value="palghar-staff3">Ganesh Hegde (Consultant)</option>
                  <option value="palghar-staff4">Divya Teja (Trainee)</option>
                </optgroup>
                <optgroup label="Virar Branch Staff">
                  <option value="virar-staff1">Rohan Mehra (Executive)</option>
                  <option value="virar-staff2">Anjali Deshmukh (Associate)</option>
                  <option value="virar-staff3">Sameer Joshi (Consultant)</option>
                  <option value="virar-staff4">Pooja Sawant (Trainee)</option>
                </optgroup>
              </select>
              <button
                onClick={handleBulkDelete}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-1.5 px-4 rounded-xl transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Detailed Sidebar Drawer */}
      <AnimatePresence>
        {selectedLead && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLead(null)}
              className="fixed inset-0 bg-black z-45"
            />
            
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white shadow-2xl z-50 flex flex-col border-l border-slate-100"
            >
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-100 flex justify-between items-start bg-slate-900 text-white">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 font-bold py-0.5 px-2 rounded-full border border-indigo-500/20">
                      Lead ID: {selectedLead.id}
                    </span>
                    {selectedLead.platform && (
                      <span className="text-[10px] bg-white/10 text-white/80 font-medium py-0.5 px-2 rounded-full">
                        {selectedLead.platform}
                      </span>
                    )}
                  </div>
                  <h3 className="text-xl font-bold mt-2 tracking-tight">{selectedLead.name}</h3>
                </div>
                <button
                  onClick={() => setSelectedLead(null)}
                  className="text-slate-400 hover:text-white transition-colors p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scrollable Content */}
              <div className="flex-grow overflow-y-auto p-5 space-y-6">
                {/* Status Selector Card */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Lead Status Pipeline</div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {([
                      "Attempted",
                      "Details Sent",
                      "Interested",
                      "Visit Scheduled",
                      "Post Visit",
                      "Negotiation",
                      "Documentation",
                      "Deal Closed",
                      "Not Interested",
                      "Dead / No Response",
                      "Re-Nurture",
                      "Duplicates"
                    ] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => handleStatusChange(selectedLead.id, st)}
                        className={`text-xs px-3 py-1.5 rounded-lg border font-bold transition-all ${
                          selectedLead.status === st
                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Assignment Selector Card */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Assign Lead to Sales Head or Employee</div>
                  <select
                    value={getAssignmentSelectValue(selectedLead)}
                    onChange={(e) => handleAssignLead(selectedLead.id, e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none text-xs font-semibold text-slate-700 bg-white"
                  >
                    <option value="">Unassigned</option>
                    <optgroup label="Sales Heads (Branch Locations)">
                      <option value="boisar">Boisar Sales Head</option>
                      <option value="saphale">Saphale Sales Head</option>
                      <option value="palghar">Palghar Sales Head</option>
                      <option value="virar">Virar Sales Head</option>
                    </optgroup>
                    <optgroup label="Boisar Branch Staff">
                      <option value="boisar-staff1">Amit Mishra (Executive)</option>
                      <option value="boisar-staff2">Sneha Patil (Associate)</option>
                      <option value="boisar-staff3">Vikas Dubey (Consultant)</option>
                      <option value="boisar-staff4">Neha Sharma (Trainee)</option>
                    </optgroup>
                    <optgroup label="Saphale Branch Staff">
                      <option value="saphale-staff1">Rajesh Kundra (Executive)</option>
                      <option value="saphale-staff2">Kiran Rane (Associate)</option>
                      <option value="saphale-staff3">Aarti Gupta (Consultant)</option>
                      <option value="saphale-staff4">Piyush Jain (Trainee)</option>
                    </optgroup>
                    <optgroup label="Palghar Branch Staff">
                      <option value="palghar-staff1">Siddharth Malhotra (Executive)</option>
                      <option value="palghar-staff2">Priya Nair (Associate)</option>
                      <option value="palghar-staff3">Ganesh Hegde (Consultant)</option>
                      <option value="palghar-staff4">Divya Teja (Trainee)</option>
                    </optgroup>
                    <optgroup label="Virar Branch Staff">
                      <option value="virar-staff1">Rohan Mehra (Executive)</option>
                      <option value="virar-staff2">Anjali Deshmukh (Associate)</option>
                      <option value="virar-staff3">Sameer Joshi (Consultant)</option>
                      <option value="virar-staff4">Pooja Sawant (Trainee)</option>
                    </optgroup>
                  </select>
                </div>

                {/* Contact Information */}
                <div className="space-y-3.5">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Contact details</h4>
                  
                  <div className="bg-white border border-slate-100 rounded-xl p-3.5 space-y-3 text-sm">
                    <div className="flex items-center justify-between group">
                      <div className="flex items-center gap-2 text-slate-600">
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

                    <div className="flex items-center justify-between group border-t border-slate-50 pt-2.5">
                      <div className="flex items-center gap-2 text-slate-600">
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

                    <div className="flex items-center gap-2 text-slate-600 border-t border-slate-50 pt-2.5">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                      <span className="font-medium">City Location: {selectedLead.location}</span>
                    </div>
                  </div>
                </div>

                {/* Communication Trigger */}
                <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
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
                      "Interested": `Hello ${selectedLead.name}, thank you for your interest in ${selectedLead.propertyInterest}. We have multiple units available in Boisar/Virar. When can we plan a quick call?`,
                      "Visit Scheduled": `Hello ${selectedLead.name}, your site visit is scheduled at ${selectedLead.propertyInterest}. Our sales executive will guide you. See you soon!`,
                      "Post Visit": `Hello ${selectedLead.name}, thank you for visiting ${selectedLead.propertyInterest}. We would love to know your feedback on the property.`,
                      "Negotiation": `Hello ${selectedLead.name}, regarding ${selectedLead.propertyInterest}, we have processed your special pricing request. Let's close the booking.`,
                      "Deal Closed": `Hello ${selectedLead.name}, congratulations on booking your dream home at ${selectedLead.propertyInterest}! Our team will coordinate the documentation.`,
                    };
                    const text = templates[selectedLead.status] || `Hello ${selectedLead.name}, this is Growmore India Housing regarding your interest in ${selectedLead.propertyInterest}. How can we assist you today?`;
                    const waUrl = `https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`;
                    
                    return (
                      <div className="space-y-2.5 pt-1">
                        <div className="bg-white p-2.5 rounded-lg border border-emerald-100/60 text-slate-655 italic text-xs leading-relaxed">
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

                {/* Requirements details */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Property & Requirements</h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3.5 text-xs text-slate-700">
                    <div>
                      <span className="block text-slate-400 font-medium mb-1">Ingested Campaign Name</span>
                      <span className="text-sm font-bold text-slate-800 flex items-center gap-1">
                        <Building className="w-4 h-4 text-indigo-600 shrink-0" />
                        {selectedLead.campaignName || "Organic Search"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400 font-medium mb-1">Target Development Interest</span>
                      <span className="text-sm font-bold text-slate-800">{selectedLead.propertyInterest}</span>
                    </div>
                    {selectedLead.formName && (
                      <div>
                        <span className="block text-slate-400 font-medium mb-1">Facebook Lead Form</span>
                        <span className="text-slate-800 font-semibold">{selectedLead.formName}</span>
                      </div>
                    )}
                    {selectedLead.adName && (
                      <div>
                        <span className="block text-slate-400 font-medium mb-1">Facebook Ad Piece</span>
                        <span className="text-slate-800 font-semibold">{selectedLead.adName}</span>
                      </div>
                    )}
                    <div className="border-t border-slate-200/50 pt-3">
                      <span className="block text-slate-400 font-medium mb-1">Staff Requirements Log</span>
                      <p className="text-slate-600 leading-relaxed text-sm bg-white p-3 rounded-lg border border-slate-100">
                        {selectedLead.requirements || "No specific requirement details logged."}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Activity log / Notes */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                    <span>Activity History & Notes</span>
                    <Badge variant="outline" className="text-[10px] text-slate-500 font-medium">
                      {selectedLead.notes.length} logs
                    </Badge>
                  </h4>

                  {/* Add note input */}
                  <form onSubmit={handleAddNote} className="space-y-2">
                    <textarea
                      placeholder="Add an executive note or memo on this lead..."
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-3 outline-none text-xs focus:border-indigo-500 resize-none h-20"
                    />
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" className="bg-slate-900 text-white font-bold hover:bg-slate-800 rounded-lg text-xs">
                        Add Note
                      </Button>
                    </div>
                  </form>

                  {/* Notes stack */}
                  <div className="space-y-2.5 pt-2">
                    {selectedLead.notes.length > 0 ? (
                      selectedLead.notes.slice().reverse().map((note) => (
                        <div key={note.id} className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 text-xs">
                          <div className="flex justify-between items-center text-[10px] font-bold text-slate-400 mb-1.5">
                            <span className="text-slate-700 bg-slate-200/60 py-0.5 px-2 rounded-full uppercase tracking-wider">{note.author}</span>
                            <span>
                              {new Date(note.createdAt).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed font-medium">{note.text}</p>
                        </div>
                      ))
                    ) : (
                      <div className="text-center text-xs text-slate-400 py-6 border border-dashed border-slate-200 rounded-xl">
                        No notes or activities recorded for this lead yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Toast Notification HUD */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 bg-slate-900 border border-slate-800 text-white px-4.5 py-3 rounded-xl shadow-2xl text-xs font-bold z-50 flex items-center gap-2"
          >
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
