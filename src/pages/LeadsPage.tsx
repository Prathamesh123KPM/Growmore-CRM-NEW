import { useState, useMemo, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Database,
  RefreshCw,
  PlusCircle,
  FileSpreadsheet,
  CheckCircle,
  Clock,
  X,
  Facebook,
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
  ChevronRight,
  ExternalLink,
  Shield,
  ArrowRight,
  Info,
  Layers,
  ArrowUpRight,
  Zap,
  Filter,
  BarChart3,
  PieChart,
  UserCheck
} from "lucide-react";
import { db, isFirebaseConfigured } from "../firebase";
import realFacebookLeads from "../../public/real_facebook_leads.json";
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDocs
} from "firebase/firestore";

// Interfaces
export interface LeadNote {
  id: string;
  text: string;
  createdAt: string;
  author: string;
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  createdAt: string;
  platform: "Facebook Ad" | "Instagram Ad" | "Website" | "Organic" | "Google Search";
  formName?: string;
  adName?: string;
  campaignName: string;
  propertyInterest: string;
  status:
    | "New"
    | "In Progress"
    | "Attempted"
    | "Details Sent"
    | "Interested"
    | "Visit Scheduled"
    | "Post Visit"
    | "Negotiation"
    | "Documentation"
    | "Deal Closed"
    | "Not Interested"
    | "Dead / No Response"
    | "Re-Nurture"
    | "Duplicates";
  requirements: string;
  notes: LeadNote[];
  assignedTo?: "boisar" | "saphale" | "palghar" | "virar" | "user1" | "user2" | "user3" | "user4" | "user5";
  subAssignedTo?: string;
  source?: string;
  // Custom Attributes
  leadScore?: number;
  projectUnit?: string;
  subSource?: string;
  mediumType?: string;
  bhk?: string;
  bathrooms?: number;
}

export const SOURCE_OPTIONS = [
  "99 Acres",
  "Broker",
  "Direct Call",
  "Facebook",
  "Google",
  "Growmore Website",
  "Hoarding",
  "Housing",
  "India Property",
  "Instagram",
  "OLX",
  "Old Data",
  "Reference",
  "Acres Project Pusher",
  "Housing Pusher",
  "Magicbricks Pusher",
  "Paramount Website",
  "Walking",
  "YouTube"
];

// Initial default database seeds
export function generateFullMockLeads(): Lead[] {
  const list: Lead[] = [];
  const branches = ["boisar", "saphale", "palghar", "virar"] as const;
  
  const requirementsTemplates = [
    "Looking for a budget friendly 1 BHK flat close to the railway station. Immediate purchase.",
    "Interested in a premium 2 BHK villa with modern amenities and parking space.",
    "Seeking a spacious 3 BHK apartment with balcony views. Requesting home loan assistance.",
    "Enquiring about commercial shops/office spaces for investment purposes.",
    "Requires a 1 BHK smart home with automated lighting and modern fittings.",
    "Looking for residential plots for custom villa construction. Budget around 30 Lakhs.",
    "Needs 1.5 BHK or 2 BHK ready-to-move-in apartment. Prefer lower floors.",
    "Looking for investment options in upcoming residential projects with good ROI.",
    "Requires a 2 BHK flat. Prefers gated community with children's play area and gym.",
    "Interested in a rental or buy-to-rent property. Budget is flexible."
  ];

  const firstNames = ["Amit", "Sneha", "Vikas", "Neha", "Rajesh", "Kiran", "Aarti", "Piyush", "Siddharth", "Priya", "Ganesh", "Divya", "Rohan", "Anjali", "Sameer", "Pooja", "Vikram", "Sunita", "Deepak", "Ritu", "Karan", "Sanjay", "Meera", "Abhishek", "Aditi", "Rahul", "Nisha", "Manish", "Shalini", "Vivek"];
  const lastNames = ["Mishra", "Patil", "Dubey", "Sharma", "Kundra", "Rane", "Gupta", "Jain", "Malhotra", "Nair", "Hegde", "Teja", "Mehra", "Deshmukh", "Joshi", "Sawant", "Singh", "Rao", "Kumar", "Sen", "Johar", "Jadhav", "Bose", "Verma", "Trivedi", "Chawla", "Desai", "Shinde", "Pandey", "Iyer"];

  const properties = {
    boisar: ["Rajlaxxmi Park", "Thakur Galaxy", "Ostwal Empire", "Sagaon Heights"],
    saphale: ["Vasant Vihar", "Sadguru Dham", "Saphale Meadows", "Royal Residency"],
    palghar: ["Shiv Shrushti", "AV Smart City", "Navali Hills", "Palghar Heights"],
    virar: ["Yashwant Smart City", "Global City", "Joyville Virar", "Evershine Homes"]
  };

  const platforms = ["Facebook Ad", "Instagram Ad", "Google Search", "Website"];
  const statuses: Lead["status"][] = ["New", "Attempted", "In Progress", "Visit Scheduled", "Negotiation", "Deal Closed", "Not Interested"];

  let leadCounter = 10000;

  branches.forEach((branch) => {
    for (let staffIdx = 1; staffIdx <= 4; staffIdx++) {
      const staffId = `${branch}-staff${staffIdx}`;
      
      for (let i = 0; i < 10; i++) {
        leadCounter++;
        const id = `LD-${leadCounter}`;
        
        const nameIdx = (branch.charCodeAt(0) + staffIdx * 7 + i * 13) % firstNames.length;
        const lastNameIdx = (branch.charCodeAt(1) + staffIdx * 9 + i * 17) % lastNames.length;
        const name = `${firstNames[nameIdx]} ${lastNames[lastNameIdx]}`;
        const email = `${firstNames[nameIdx].toLowerCase()}.${lastNames[lastNameIdx].toLowerCase()}${i}@gmail.com`;
        
        const phone = `+91 9${(staffIdx * 2 + i * 7) % 10}${Math.floor(1000 + Math.random() * 9000)} ${Math.floor(10000 + Math.random() * 90000)}`;
        
        const platform = platforms[(i + staffIdx) % platforms.length] as any;
        const status = statuses[(i * 3 + staffIdx) % statuses.length];
        
        const propList = properties[branch];
        const propertyInterest = propList[(i + staffIdx) % propList.length];
        
        const day = 1 + (i % 9);
        const createdAt = `2026-06-0${day}T${10 + (i % 8)}:${10 + (i * 4) % 50}:00Z`;
        
        const requirements = requirementsTemplates[i % requirementsTemplates.length];
        
        const notes = [
          {
            id: `note-${id}-1`,
            text: `Lead automatically ingested via ${platform} integration.`,
            createdAt,
            author: platform.includes("Ad") ? `${platform.split(" ")[0]} System` : "Website Server"
          }
        ];
        
        if (status !== "New") {
          notes.push({
            id: `note-${id}-2`,
            text: `Called the client. Expressed interest in ${propertyInterest}. Requirements: ${requirements}`,
            createdAt: `2026-06-0${day}T${12 + (i % 6)}:30:00Z`,
            author: "System Agent"
          });
        }

        if (status === "Deal Closed") {
          notes.push({
            id: `note-${id}-3`,
            text: `Token amount received, transaction processed successfully! Deal closed.`,
            createdAt: `2026-06-0${day}T17:00:00Z`,
            author: "System Agent"
          });
        }
        
        let source = "Direct Call";
        if (platform === "Facebook Ad") source = "Facebook";
        else if (platform === "Instagram Ad") source = "Instagram";
        else if (platform === "Website") source = "Growmore Website";
        else if (platform === "Google Search") source = "Google";
        else {
          source = SOURCE_OPTIONS[(i + staffIdx) % SOURCE_OPTIONS.length];
        }

        // Custom attributes logic
        const leadScore = Math.floor(30 + ((i * 7 + staffIdx * 13) % 71));
        const units = ["Flat 102", "Flat 205", "Flat 303", "Villa 8", "Villa 15", "Rowhouse 4", "Penthouse 2"];
        const projectUnit = units[(i + staffIdx) % units.length];
        const subSources = ["Meta Lead Gen", "Google Search Ads", "Organic SEO", "Housing.com Listing", "99Acres Listing", "Direct Walk-in", "Broker Referral"];
        const subSource = subSources[(i * 3 + staffIdx) % subSources.length];
        const mediumTypes = ["Paid Social", "Paid Search", "Organic", "Paid Portal", "Offline", "Referral"];
        const mediumType = mediumTypes[(i * 3 + staffIdx) % mediumTypes.length];
        const bhks = ["1 BHK", "1.5 BHK", "2 BHK", "3 BHK", "Studio"];
        const bhk = bhks[(i * 2 + staffIdx) % bhks.length];
        const bathrooms = ((i + staffIdx) % 2 === 0) ? 1 : 2;
        
        list.push({
          id,
          name,
          email,
          phone,
          location: branch.charAt(0).toUpperCase() + branch.slice(1),
          createdAt,
          platform,
          campaignName: `${propertyInterest} Campaign`,
          propertyInterest,
          status,
          requirements,
          notes,
          assignedTo: branch,
          subAssignedTo: staffId,
          source,
          // Custom properties
          leadScore,
          projectUnit,
          subSource,
          mediumType,
          bhk,
          bathrooms
        });
      }
    }
  });

  return list;
}

export const INITIAL_LEADS: Lead[] = realFacebookLeads as Lead[];

// Mock database data for random generation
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

export default function LeadsPage({ staffId }: { staffId?: string }) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Leads state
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

  // UI state
  const [subTab, setSubTab] = useState<"database" | "staff_allocation" | "sync_config">("database");
  const [currentPage, setCurrentPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [platformFilter, setPlatformFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [newNoteText, setNewNoteText] = useState("");

  // Advanced Filters State
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [filterDateStart, setFilterDateStart] = useState("");
  const [filterDateEnd, setFilterDateEnd] = useState("");
  const [filterProjectName, setFilterProjectName] = useState("");
  const [filterProjectUnit, setFilterProjectUnit] = useState("");
  const [filterPipelineStage, setFilterPipelineStage] = useState("");
  const [filterLeadScoreMin, setFilterLeadScoreMin] = useState<number>(0);
  const [filterLeadScoreMax, setFilterLeadScoreMax] = useState<number>(100);
  const [filterCampaign, setFilterCampaign] = useState("");
  const [filterSubSource, setFilterSubSource] = useState("");
  const [filterMediumType, setFilterMediumType] = useState("");
  const [filterSortBy, setFilterSortBy] = useState("Newest");
  const [filterTouchedLeads, setFilterTouchedLeads] = useState("All");
  const [filterStageChangeReason, setFilterStageChangeReason] = useState("");
  const [filterMediumValue, setFilterMediumValue] = useState("");
  const [filterCountry, setFilterCountry] = useState("");
  const [activeFilterCategory, setActiveFilterCategory] = useState("Date Range");

  // Columns visibility Modal State
  const [isColumnModalOpen, setIsColumnModalOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    "name",
    "requirements",
    "campaign",
    "timestamp",
    "status",
    "salesperson",
    "leadScore",
    "projectUnit"
  ]);

  const ALL_COLUMNS = useMemo(() => [
    { id: "name", label: "Client Lead Profile", defaultVisible: true },
    { id: "requirements", label: "Requirement / Interest", defaultVisible: true },
    { id: "campaign", label: "Ingestion Campaign", defaultVisible: true },
    { id: "timestamp", label: "Date Received / Timestamp", defaultVisible: true },
    { id: "status", label: "Pipeline Stage / Status", defaultVisible: true },
    { id: "salesperson", label: "Salesperson Name / Assignee", defaultVisible: true },
    { id: "leadScore", label: "Lead Score", defaultVisible: false },
    { id: "projectUnit", label: "Project Unit", defaultVisible: false },
    { id: "subSource", label: "Sub-Source", defaultVisible: false },
    { id: "mediumType", label: "Medium Type", defaultVisible: false },
    { id: "bhk", label: "BHK Size", defaultVisible: false },
    { id: "bathrooms", label: "Bathrooms Count", defaultVisible: false }
  ], []);

  // Manual Lead Dialog/Form State
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);
  const [newLeadForm, setNewLeadForm] = useState({
    name: "",
    email: "",
    phone: "",
    location: "",
    propertyInterest: "",
    requirements: "",
    source: "Direct Call",
    assignedTo: ""
  });

  // Graph API credentials (loaded from real Facebook integration parameters)
  const [metaAppId, setMetaAppId] = useState("2545137705970548");
  const [facebookPageId, setFacebookPageId] = useState("113459704990648");
  const [pageAccessToken, setPageAccessToken] = useState(
    "EAAkKygzea3QBRvXzhyOjWDktrVZBEZBrcdjxWfHR9BZCzodsFjejlMgZCJzFoBHvjlwyAyq49fcqZBsgdZAClC0RaZBLrDNGnZCCsolC71dPFZB9prYZAD7YoNUl2P9KZATz7kjcFH87dbm2gZC1qFGwEavkLzqgOTZAbUwxNLZCiwm3hqn0h4qeoMMeLRvqz0dnRnoI3SDLpOLZC5SStFXV8gTyPhtpgPpyff3AsmO5T72r2QZD"
  );
  const [showToken, setShowToken] = useState(false);
  const [facebookPageTarget, setFacebookPageTarget] = useState("Growmore India Housing Pvt Ltd");
  const [leadAdFormSource, setLeadAdFormSource] = useState("all_forms");
  const [isSyncing, setIsSyncing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState("2026-06-16 13:00");

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeChartTooltip, setActiveChartTooltip] = useState<number | null>(null);

  // Firestore Realtime Subscription Effect
  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;

    const unsubscribe = onSnapshot(
      collection(db, "leads"),
      async (snapshot) => {
        if (snapshot.empty) {
          console.log("Firestore leads collection is empty. Seeding initial leads...");
          const batch = writeBatch(db);
          INITIAL_LEADS.forEach((lead) => {
            let assignedTo = lead.assignedTo;
            if (assignedTo === "user1" || assignedTo === "user5") assignedTo = "boisar";
            else if (assignedTo === "user2") assignedTo = "saphale";
            else if (assignedTo === "user3") assignedTo = "palghar";
            else if (assignedTo === "user4") assignedTo = "virar";
            
            const migrated = { ...lead, assignedTo };
            const docRef = doc(db, "leads", lead.id);
            batch.set(docRef, migrated);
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
            if (assignedTo === "user1" || assignedTo === "user5") assignedTo = "boisar";
            else if (assignedTo === "user2") assignedTo = "saphale";
            else if (assignedTo === "user3") assignedTo = "palghar";
            else if (assignedTo === "user4") assignedTo = "virar";
            loadedLeads.push({ ...data, assignedTo });
          });
          // Sort leads by date descending
          loadedLeads.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          setLeads(loadedLeads);
        }
      },
      (error) => {
        console.error("Firestore leads subscription error:", error);
      }
    );

    return () => unsubscribe();
  }, []);

  // Save to localStorage (fallback mode only)
  useEffect(() => {
    if (!isFirebaseConfigured) {
      localStorage.setItem("growmore_leads", JSON.stringify(leads));
    }
  }, [leads]);

  // Keep currently viewed lead detailed drawer synced
  useEffect(() => {
    if (selectedLead) {
      const current = leads.find((l) => l.id === selectedLead.id);
      if (current && JSON.stringify(current) !== JSON.stringify(selectedLead)) {
        setSelectedLead(current);
      }
    }
  }, [leads, selectedLead]);

  // Toast Helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Copy helper
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    triggerToast("Copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Update helper
  const updateSingleLead = async (leadId: string, updater: (lead: Lead) => Lead) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    const updated = updater(lead);

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "leads", leadId), updated);
      } catch (err) {
        console.error("Firestore update error:", err);
      }
    } else {
      setLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
    }

    if (selectedLead?.id === leadId) {
      setSelectedLead(updated);
    }
  };

  const handleCreateMockLead = async () => {
    const idx = Math.floor(Math.random() * MOCK_NAMES.length);
    const newLead: Lead = {
      id: `LD-${Math.floor(10000 + Math.random() * 90000)}`,
      name: MOCK_NAMES[idx],
      email: MOCK_EMAILS[idx],
      phone: MOCK_PHONES[idx],
      location: MOCK_LOCATIONS[Math.floor(Math.random() * MOCK_LOCATIONS.length)],
      createdAt: new Date().toISOString(),
      platform: ["Facebook Ad", "Instagram Ad", "Website", "Organic"][Math.floor(Math.random() * 4)] as any,
      formName: MOCK_FORMS[Math.floor(Math.random() * MOCK_FORMS.length)],
      adName: MOCK_ADS[Math.floor(Math.random() * MOCK_ADS.length)],
      campaignName: MOCK_CAMPAIGNS[Math.floor(Math.random() * MOCK_CAMPAIGNS.length)],
      propertyInterest: MOCK_PROPERTIES[Math.floor(Math.random() * MOCK_PROPERTIES.length)],
      status: "Attempted",
      requirements: MOCK_REQUIREMENTS[Math.floor(Math.random() * MOCK_REQUIREMENTS.length)],
      notes: [
        {
          id: `note-${Date.now()}`,
          text: "Lead manually generated to test CRM ingest pipeline.",
          createdAt: new Date().toISOString(),
          author: "Admin Portal"
        }
      ],
      assignedTo: ["boisar", "saphale", "palghar", "virar"][Math.floor(Math.random() * 4)] as any,
      // Custom attributes
      leadScore: Math.floor(40 + Math.random() * 60),
      projectUnit: `Flat ${Math.floor(100 + Math.random() * 400)}`,
      subSource: ["Meta Lead Gen", "Google Search Ads", "Organic SEO", "Housing.com Listing", "99Acres Listing", "Direct Walk-in", "Broker Referral"][Math.floor(Math.random() * 7)],
      mediumType: ["Paid Social", "Paid Search", "Organic", "Paid Portal", "Offline", "Referral"][Math.floor(Math.random() * 6)],
      bhk: ["1 BHK", "1.5 BHK", "2 BHK", "3 BHK", "Studio"][Math.floor(Math.random() * 5)],
      bathrooms: Math.random() > 0.5 ? 2 : 1
    };

    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "leads", newLead.id), newLead);
      } catch (err) {
        console.error("Firestore mock insert error:", err);
      }
    } else {
      setLeads((prev) => [newLead, ...prev]);
    }
    triggerToast(`Added mock lead: ${newLead.name}`);
  };

  // Sync Facebook Leads
  const handleFacebookSync = async () => {
    if (!pageAccessToken || !facebookPageId) {
      triggerToast("Error: Missing Facebook credentials in config tab!");
      return;
    }
    setIsSyncing(true);
    try {
      // Fetch campaign assignments
      let campaignAssignments: Record<string, string> = {};
      if (isFirebaseConfigured && db) {
        try {
          const querySnapshot = await getDocs(collection(db, "campaign_assignments"));
          querySnapshot.forEach((doc) => {
            campaignAssignments[doc.id] = doc.data().assignedTo;
          });
        } catch (err) {
          console.error("Failed to fetch campaign assignments from Firestore:", err);
        }
      } else {
        const savedAssignments = localStorage.getItem("growmore_campaign_assignments");
        campaignAssignments = savedAssignments ? JSON.parse(savedAssignments) : {};
      }

      // 1. Fetch lead forms
      const formsUrl = `https://graph.facebook.com/v20.0/${facebookPageId}/leadgen_forms?access_token=${pageAccessToken}&limit=50`;
      const formsResponse = await fetch(formsUrl);
      const formsData = await formsResponse.json();

      if (!formsResponse.ok) {
        throw new Error(formsData.error?.message || "Failed to fetch Facebook forms");
      }

      const forms = formsData.data || [];
      const newFetchedLeads: Lead[] = [];

      // Fetch from the top 15 forms (most recent) to avoid rate limits
      const formsToFetch = forms.slice(0, 15);
      
      for (const form of formsToFetch) {
        try {
          const leadsUrl = `https://graph.facebook.com/v20.0/${form.id}/leads?access_token=${pageAccessToken}&fields=id,created_time,field_data,form_id,campaign_name,ad_name,platform&limit=100`;
          const leadsResponse = await fetch(leadsUrl);
          const leadsData = await leadsResponse.json();

          if (!leadsResponse.ok) {
            console.error(`Error fetching leads for form ${form.id}:`, leadsData.error);
            continue;
          }

          const rawLeads = leadsData.data || [];
          for (const rawLead of rawLeads) {
            // Parse field data
            let name = "Facebook User";
            let email = "";
            let phone = "";
            let city = "Unknown";
            let bhk = "";
            let preferredLocation = "";
            let constructionStatus = "";
            const extra: string[] = [];

            if (rawLead.field_data) {
              for (const field of rawLead.field_data) {
                const fName = field.name;
                const val = field.values ? field.values[0] : "";
                if (!val) continue;

                if (fName === "full_name") name = val;
                else if (fName === "email") email = val;
                else if (fName === "phone_number") phone = val;
                else if (fName === "city") city = val;
                else if (fName === "what_configuration_are_you_looking_for?") {
                  bhk = val.replace(/_/g, " ");
                  extra.push(`BHK: ${bhk}`);
                } else if (fName === "what_is_your_preferred_construction_status?") {
                  constructionStatus = val.replace(/_/g, " ");
                  extra.push(`Status: ${constructionStatus}`);
                } else if (fName === "which_location_do_you_prefer?") {
                  preferredLocation = val.replace(/_/g, " ");
                  extra.push(`Preferred Location: ${preferredLocation}`);
                } else {
                  extra.push(`${fName.replace(/_/g, " ")}: ${val}`);
                }
              }
            }

            let cleanBhk = "1 BHK";
            if (bhk.includes("2")) cleanBhk = "2 BHK";
            else if (bhk.includes("3")) cleanBhk = "3 BHK";
            else if (bhk.includes("1.5")) cleanBhk = "1.5 BHK";
            else if (bhk.includes("studio")) cleanBhk = "Studio";

            // Campaign assignments assignment matching
            let assignedTo = "palghar";
            const campaignName = rawLead.campaign_name || "Facebook Lead Campaign";
            
            if (campaignAssignments[campaignName]) {
              assignedTo = campaignAssignments[campaignName];
            } else {
              const lowerLoc = (preferredLocation + " " + city).toLowerCase();
              if (lowerLoc.includes("boisar")) assignedTo = "boisar";
              else if (lowerLoc.includes("saphale")) assignedTo = "saphale";
              else if (lowerLoc.includes("virar")) assignedTo = "virar";
              else if (lowerLoc.includes("palghar")) assignedTo = "palghar";
            }

            const requirements = extra.length > 0
              ? `Facebook Lead Info:\n${extra.join("\n")}`
              : `Interested in property advertised on Facebook. Location: ${city}`;

            newFetchedLeads.push({
              id: rawLead.id,
              name,
              email,
              phone,
              location: city.charAt(0).toUpperCase() + city.slice(1),
              createdAt: rawLead.created_time,
              platform: rawLead.platform === "ig" ? "Instagram Ad" : "Facebook Ad",
              formName: form.name,
              adName: rawLead.ad_name || form.name,
              campaignName: rawLead.campaign_name || "Facebook Lead Campaign",
              propertyInterest: preferredLocation || "Fair Township / Jeevika Heights",
              status: "New",
              requirements,
              notes: [
                {
                  id: `note-${rawLead.id}-init`,
                  text: `Lead automatically ingested via real Facebook Graph API. Form: "${form.name}" (${form.id}), Ad: "${rawLead.ad_name || "N/A"}", Campaign: "${rawLead.campaign_name || "N/A"}".`,
                  createdAt: new Date().toISOString(),
                  author: "Meta Graph API v20.0"
                }
              ],
              assignedTo: assignedTo as any,
              leadScore: Math.floor(60 + Math.random() * 30),
              subSource: "Meta Lead Gen",
              mediumType: "Paid Social",
              bhk: cleanBhk,
              bathrooms: cleanBhk.includes("3") ? 2 : 1
            });
          }
        } catch (formErr) {
          console.error(`Error querying form ${form.name}:`, formErr);
        }
      }

      // Check unique (by id or phone)
      const existingIds = new Set(leads.map((l) => l.id));
      const existingPhones = new Set(leads.map((l) => l.phone));
      const uniqueNew = newFetchedLeads.filter(
        (l) => !existingIds.has(l.id) && !existingPhones.has(l.phone)
      );

      if (uniqueNew.length === 0) {
        triggerToast("Sync Complete. Checked Live FB API: No new unique leads found.");
      } else {
        if (isFirebaseConfigured && db) {
          const batch = writeBatch(db);
          uniqueNew.forEach((l) => {
            batch.set(doc(db, "leads", l.id), l);
          });
          await batch.commit();
        } else {
          setLeads((prev) => [...uniqueNew, ...prev]);
        }
        triggerToast(`Successfully fetched ${uniqueNew.length} new Leads from live Facebook API!`);
      }
      
      const se = new Date();
      setLastSyncTime(
        `${se.getFullYear()}-${String(se.getMonth() + 1).padStart(2, "0")}-${String(
          se.getDate()
        ).padStart(2, "0")} ${String(se.getHours()).padStart(2, "0")}:${String(
          se.getMinutes()
        ).padStart(2, "0")}`
      );
    } catch (err: any) {
      console.error(err);
      triggerToast(`Facebook Sync Error: ${err.message || "Failed to sync"}`);
    } finally {
      setIsSyncing(false);
    }
  };

  // Load pre-fetched leads from local file
  const handleImportPreFetchedLeads = async () => {
    setIsImporting(true);
    try {
      const response = await fetch("/real_facebook_leads.json");
      if (!response.ok) {
        throw new Error("Could not find pre-fetched leads JSON file");
      }
      const data = await response.json() as Lead[];
      
      const existingIds = new Set(leads.map((l) => l.id));
      const existingPhones = new Set(leads.map((l) => l.phone));
      const uniqueNew = data.filter(
        (l) => !existingIds.has(l.id) && !existingPhones.has(l.phone)
      );

      if (uniqueNew.length === 0) {
        triggerToast("Pre-fetched Leads: All leads already imported.");
      } else {
        if (isFirebaseConfigured && db) {
          let count = 0;
          for (let i = 0; i < uniqueNew.length; i += 400) {
            const batch = writeBatch(db);
            const chunk = uniqueNew.slice(i, i + 400);
            chunk.forEach((l) => {
              batch.set(doc(db, "leads", l.id), l);
            });
            await batch.commit();
            count += chunk.length;
          }
          triggerToast(`Successfully imported ${count} leads to Firestore!`);
        } else {
          setLeads((prev) => [...uniqueNew, ...prev]);
          triggerToast(`Successfully loaded ${uniqueNew.length} pre-fetched Facebook leads!`);
        }
      }
    } catch (err: any) {
      console.error(err);
      triggerToast(`Import Error: ${err.message || "Failed to import"}`);
    } finally {
      setIsImporting(false);
    }
  };

  // Remove all dummy & custom leads from the system
  const handleRemoveDummyAndCustomLeads = async () => {
    if (!window.confirm("This will permanently delete all mock/dummy and manually added custom leads, leaving ONLY real Facebook leads. Proceed?")) {
      return;
    }
    setIsClearing(true);
    try {
      // Dummy leads have IDs starting with "LD-"
      // Custom leads created manually also have "LD-" prefix IDs.
      // Real Facebook leads have numeric IDs.
      const toDelete = leads.filter((l) => l.id.startsWith("LD-") || !/^\d+$/.test(l.id));
      const toKeep = leads.filter((l) => !l.id.startsWith("LD-") && /^\d+$/.test(l.id));

      if (toDelete.length === 0) {
        triggerToast("No dummy or custom leads found to remove.");
        return;
      }

      if (isFirebaseConfigured && db) {
        let count = 0;
        for (let i = 0; i < toDelete.length; i += 400) {
          const batch = writeBatch(db);
          const chunk = toDelete.slice(i, i + 400);
          chunk.forEach((l) => {
            batch.delete(doc(db, "leads", l.id));
          });
          await batch.commit();
          count += chunk.length;
        }
        setLeads(toKeep);
        triggerToast(`Successfully deleted ${count} dummy & custom leads from Firestore!`);
      } else {
        localStorage.setItem("growmore_leads", JSON.stringify(toKeep));
        setLeads(toKeep);
        triggerToast(`Successfully removed ${toDelete.length} dummy & custom leads!`);
      }
    } catch (err: any) {
      console.error(err);
      triggerToast(`Error removing leads: ${err.message || "Failed to delete"}`);
    } finally {
      setIsClearing(false);
    }
  };

  // Add notes
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !newNoteText.trim()) return;

    const author = staffId
      ? `User ${staffId.replace("user", "")} (Regional Head)`
      : "Sandeep Sharma (Consultant)";

    const newNote: LeadNote = {
      id: `note-${Date.now()}`,
      text: newNoteText.trim(),
      createdAt: new Date().toISOString(),
      author
    };

    updateSingleLead(selectedLead.id, (lead) => ({
      ...lead,
      notes: [...lead.notes, newNote]
    }));

    setNewNoteText("");
    triggerToast("Note added to activity history");
  };

  // Change Lead Status
  const handleUpdateStatus = (leadId: string, newStatus: Lead["status"]) => {
    const author = staffId ? `User ${staffId.replace("user", "")}` : "Sandeep Sharma";
    updateSingleLead(leadId, (lead) => {
      const statusNote: LeadNote = {
        id: `note-status-${Date.now()}`,
        text: `Status changed from '${lead.status}' to '${newStatus}'.`,
        createdAt: new Date().toISOString(),
        author
      };
      return {
        ...lead,
        status: newStatus,
        notes: [...lead.notes, statusNote]
      };
    });
    triggerToast(`Status updated to ${newStatus}`);
  };

  // Change Lead Assignee (Branch)
  const handleUpdateAssignee = (leadId: string, newAssignee: string) => {
    const author = staffId ? `User ${staffId.replace("user", "")}` : "Sandeep Sharma";
    updateSingleLead(leadId, (lead) => {
      const assignNote: LeadNote = {
        id: `note-assign-${Date.now()}`,
        text: newAssignee ? `Lead assigned to ${newAssignee.toUpperCase()}.` : "Lead unassigned.",
        createdAt: new Date().toISOString(),
        author
      };
      return {
        ...lead,
        assignedTo: (newAssignee || undefined) as any,
        subAssignedTo: undefined, // Clear sub-assignee on branch reassignment
        notes: [...lead.notes, assignNote]
      };
    });
    triggerToast(newAssignee ? `Lead assigned to ${newAssignee.toUpperCase()}` : "Lead unassigned");
  };

  // Delegate sub-assignment to branch staff
  const handleUpdateSubAssignee = (leadId: string, newSubAssignee: string) => {
    const branchHead =
      staffId === "boisar" || staffId === "user1" || staffId === "user5"
        ? "Boisar Sales Head"
        : staffId === "saphale" || staffId === "user2"
        ? "Saphale Sales Head"
        : staffId === "palghar" || staffId === "user3"
        ? "Palghar Sales Head"
        : staffId === "virar" || staffId === "user4"
        ? "Virar Sales Head"
        : "Sandeep Sharma";

    const branch =
      staffId === "user1" || staffId === "boisar" || staffId === "user5"
        ? "boisar"
        : staffId === "user2" || staffId === "saphale"
        ? "saphale"
        : staffId === "user3" || staffId === "palghar"
        ? "palghar"
        : staffId === "user4" || staffId === "virar"
        ? "virar"
        : "";

    const staffNamesMap = {
      boisar: ["Amit Mishra (Executive)", "Sneha Patil (Associate)", "Vikas Dubey (Consultant)", "Neha Sharma (Trainee)"],
      saphale: ["Rajesh Kundra (Executive)", "Kiran Rane (Associate)", "Aarti Gupta (Consultant)", "Piyush Jain (Trainee)"],
      palghar: ["Siddharth Malhotra (Executive)", "Priya Nair (Associate)", "Ganesh Hegde (Consultant)", "Divya Teja (Trainee)"],
      virar: ["Rohan Mehra (Executive)", "Anjali Deshmukh (Associate)", "Sameer Joshi (Consultant)", "Pooja Sawant (Trainee)"]
    };

    let staffName = newSubAssignee;
    if (newSubAssignee && branch) {
      const match = newSubAssignee.match(/-staff(\d+)$/);
      if (match) {
        const idx = parseInt(match[1]) - 1;
        staffName = staffNamesMap[branch as keyof typeof staffNamesMap]?.[idx] || newSubAssignee;
      }
    }

    updateSingleLead(leadId, (lead) => {
      const delegateNote: LeadNote = {
        id: `note-delegate-${Date.now()}`,
        text: newSubAssignee ? `Lead sub-assigned to employee ${staffName}.` : "Lead sub-assignment cleared.",
        createdAt: new Date().toISOString(),
        author: branchHead
      };
      return {
        ...lead,
        subAssignedTo: newSubAssignee || undefined,
        notes: [...lead.notes, delegateNote]
      };
    });
    triggerToast(newSubAssignee ? `Lead delegated to ${staffName}` : "Lead sub-assignment cleared");
  };

  // Delete Lead
  const handleDeleteLead = async (leadId: string) => {
    if (window.confirm("Are you sure you want to delete this lead?")) {
      if (isFirebaseConfigured && db) {
        try {
          await deleteDoc(doc(db, "leads", leadId));
        } catch (err) {
          console.error("Firestore delete error:", err);
        }
      } else {
        setLeads((prev) => prev.filter((l) => l.id !== leadId));
      }
      if (selectedLead?.id === leadId) setSelectedLead(null);
      triggerToast("Lead deleted.");
    }
  };

  // Reset Database to Seeds
  const handleResetDatabase = async () => {
    if (window.confirm("This will clear all current database leads and restore the default Facebook leads database. Proceed?")) {
      if (isFirebaseConfigured && db) {
        try {
          const batch = writeBatch(db);
          // Delete all current
          leads.forEach((l) => {
            batch.delete(doc(db, "leads", l.id));
          });
          // Seed defaults
          INITIAL_LEADS.forEach((l) => {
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
      setSelectedLead(null);
      triggerToast("Database restored to Facebook leads.");
    }
  };

  // CSV Import Parser
  const handleCSVImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target?.result;
      if (typeof text !== "string") return;

      const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (lines.length < 2) return;

      const headers = lines[0].toLowerCase().split(",").map((h) => h.trim().replace(/"/g, ""));
      const parsedLeads: Lead[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cells = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
        const newLead: any = {
          id: `LD-${Math.floor(10000 + Math.random() * 90000)}`,
          notes: [
            {
              id: `note-${Date.now()}-${i}`,
              text: "Lead imported via CSV.",
              createdAt: new Date().toISOString(),
              author: "Admin Portal"
            }
          ],
          createdAt: new Date().toISOString()
        };

        headers.forEach((h, idx) => {
          const val = cells[idx] || "";
          if (h === "name") newLead.name = val;
          else if (h === "email") newLead.email = val;
          else if (h === "phone") newLead.phone = val;
          else if (h === "location") newLead.location = val;
          else if (h === "campaign") newLead.campaignName = val;
          else if (h === "property interest" || h === "propertyinterest") newLead.propertyInterest = val;
          else if (h === "requirements") newLead.requirements = val;
          else if (h === "platform") newLead.platform = val;
          else if (h === "formname") newLead.formName = val;
          else if (h === "adname") newLead.adName = val;
          else if (h === "status") newLead.status = val;
        });

        if (!newLead.name || !newLead.phone) continue;

        newLead.campaignName = newLead.campaignName || "CSV Import";
        newLead.propertyInterest = newLead.propertyInterest || "General Enquiry";
        newLead.platform = newLead.platform || "Website";

        const validStatuses = [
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
        ];
        if (!newLead.status || !validStatuses.includes(newLead.status)) {
          newLead.status = "Attempted";
        }
        parsedLeads.push(newLead);
      }

      if (parsedLeads.length > 0) {
        if (isFirebaseConfigured && db) {
          try {
            const batch = writeBatch(db);
            parsedLeads.forEach((pl) => {
              batch.set(doc(db, "leads", pl.id), pl);
            });
            await batch.commit();
          } catch (err) {
            console.error("Firestore CSV import batch error:", err);
            triggerToast("Error: Failed to save to database.");
            return;
          }
        } else {
          setLeads((prev) => [...parsedLeads, ...prev]);
        }
        triggerToast(`Successfully imported ${parsedLeads.length} leads!`);
      } else {
        triggerToast("No valid leads found in CSV.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const filteredLeads = useMemo(() => {
    let result = leads.filter((lead) => {
      // If regional workspace, only show leads matching that branch
      if (staffId) {
        let targetBranch = staffId;
        if (staffId === "user1" || staffId === "user5") targetBranch = "boisar";
        else if (staffId === "user2") targetBranch = "saphale";
        else if (staffId === "user3") targetBranch = "palghar";
        else if (staffId === "user4") targetBranch = "virar";

        let leadBranch = lead.assignedTo;
        if (leadBranch === "user1" || leadBranch === "user5") leadBranch = "boisar";
        else if (leadBranch === "user2") leadBranch = "saphale";
        else if (leadBranch === "user3") leadBranch = "palghar";
        else if (leadBranch === "user4") leadBranch = "virar";

        if (leadBranch !== targetBranch) return false;
      }

      const matchesSearch =
        lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.phone.includes(searchQuery) ||
        lead.campaignName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        lead.propertyInterest.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter ? lead.status === statusFilter : true;
      const matchesPlatform = platformFilter ? lead.platform === platformFilter : true;
      const matchesSource = sourceFilter ? lead.source === sourceFilter : true;

      // Date Range filter
      if (filterDateStart) {
        if (new Date(lead.createdAt) < new Date(filterDateStart)) return false;
      }
      if (filterDateEnd) {
        const endDateInclusive = new Date(filterDateEnd);
        endDateInclusive.setHours(23, 59, 59, 999);
        if (new Date(lead.createdAt) > endDateInclusive) return false;
      }

      // Project Name filter
      if (filterProjectName && lead.propertyInterest !== filterProjectName) return false;

      // Project Unit filter
      if (filterProjectUnit && (!lead.projectUnit || !lead.projectUnit.toLowerCase().includes(filterProjectUnit.toLowerCase()))) return false;

      // Pipeline Stage filter
      if (filterPipelineStage && lead.status !== filterPipelineStage) return false;

      // Lead Score filter
      const score = lead.leadScore ?? 0;
      if (score < filterLeadScoreMin || score > filterLeadScoreMax) return false;

      // Campaign filter
      if (filterCampaign && lead.campaignName !== filterCampaign) return false;

      // Sub-Source filter
      if (filterSubSource && (!lead.subSource || !lead.subSource.toLowerCase().includes(filterSubSource.toLowerCase()))) return false;

      // Medium Type filter
      if (filterMediumType && lead.mediumType !== filterMediumType) return false;

      // Touched Leads filter
      if (filterTouchedLeads === "Touched") {
        if (!lead.notes || lead.notes.length <= 1) return false;
      } else if (filterTouchedLeads === "Untouched") {
        if (lead.notes && lead.notes.length > 1) return false;
      }

      // Country filter
      if (filterCountry === "NRI") {
        const isInternational = lead.phone.startsWith("+1") || lead.phone.startsWith("+971") || lead.location.toLowerCase().includes("nri");
        if (!isInternational) return false;
      } else if (filterCountry === "India") {
        const isInternational = lead.phone.startsWith("+1") || lead.phone.startsWith("+971") || lead.location.toLowerCase().includes("nri");
        if (isInternational) return false;
      }

      // Stage change reason / Medium value mock evaluation
      if (filterStageChangeReason && (!lead.requirements || !lead.requirements.toLowerCase().includes(filterStageChangeReason.toLowerCase()))) {
        // Evaluate if reason keyword exists in notes/requirements as mock evaluation
        const noteMatch = lead.notes && lead.notes.some(n => n.text.toLowerCase().includes(filterStageChangeReason.toLowerCase()));
        if (!noteMatch) return false;
      }

      return matchesSearch && matchesStatus && matchesPlatform && matchesSource;
    });

    // Sort operations
    if (filterSortBy === "Newest") {
      result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (filterSortBy === "Oldest") {
      result.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (filterSortBy === "Highest Score") {
      result.sort((a, b) => (b.leadScore ?? 0) - (a.leadScore ?? 0));
    } else if (filterSortBy === "Lowest Score") {
      result.sort((a, b) => (a.leadScore ?? 0) - (b.leadScore ?? 0));
    } else if (filterSortBy === "Name A-Z") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    }

    return result;
  }, [
    leads,
    searchQuery,
    statusFilter,
    platformFilter,
    sourceFilter,
    staffId,
    filterDateStart,
    filterDateEnd,
    filterProjectName,
    filterProjectUnit,
    filterPipelineStage,
    filterLeadScoreMin,
    filterLeadScoreMax,
    filterCampaign,
    filterSubSource,
    filterMediumType,
    filterSortBy,
    filterTouchedLeads,
    filterStageChangeReason,
    filterMediumValue,
    filterCountry
  ]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    statusFilter,
    platformFilter,
    sourceFilter,
    filterDateStart,
    filterDateEnd,
    filterProjectName,
    filterProjectUnit,
    filterPipelineStage,
    filterLeadScoreMin,
    filterLeadScoreMax,
    filterCampaign,
    filterSubSource,
    filterMediumType,
    filterSortBy,
    filterTouchedLeads,
    filterStageChangeReason,
    filterMediumValue,
    filterCountry,
    subTab
  ]);

  const paginatedLeads = useMemo(() => {
    const startIndex = (currentPage - 1) * 50;
    return filteredLeads.slice(startIndex, startIndex + 50);
  }, [filteredLeads, currentPage]);

  const uniqueProjects = useMemo(() => {
    const set = new Set(leads.map((l) => l.propertyInterest).filter(Boolean));
    return Array.from(set).sort();
  }, [leads]);

  const uniqueCampaigns = useMemo(() => {
    const set = new Set(leads.map((l) => l.campaignName).filter(Boolean));
    return Array.from(set).sort();
  }, [leads]);

  const uniqueMediumTypes = useMemo(() => {
    const set = new Set(leads.map((l) => l.mediumType).filter(Boolean));
    return Array.from(set).sort();
  }, [leads]);

  const apiPayload = useMemo(() => {
    return {
      filters: {
        dateRange: {
          start: filterDateStart || null,
          end: filterDateEnd || null
        },
        projectName: filterProjectName || null,
        projectUnit: filterProjectUnit || null,
        pipelineStage: filterPipelineStage || statusFilter || null,
        leadScore: {
          min: filterLeadScoreMin,
          max: filterLeadScoreMax
        },
        campaign: filterCampaign || null,
        subSource: filterSubSource || null,
        mediumType: filterMediumType || null,
        searchQuery: searchQuery || null
      },
      visibleColumns: visibleColumns,
      meta: {
        timestamp: new Date().toISOString(),
        requestedBy: staffId || "admin",
        limit: 100,
        offset: 0
      }
    };
  }, [
    filterDateStart,
    filterDateEnd,
    filterProjectName,
    filterProjectUnit,
    filterPipelineStage,
    statusFilter,
    filterLeadScoreMin,
    filterLeadScoreMax,
    filterCampaign,
    filterSubSource,
    filterMediumType,
    searchQuery,
    visibleColumns,
    staffId
  ]);

  const leadsStats = useMemo(() => {
    const regionalLeads = staffId
      ? leads.filter((lead) => {
          let leadBranch = lead.assignedTo;
          if (leadBranch === "user1" || leadBranch === "user5") leadBranch = "boisar";
          else if (leadBranch === "user2") leadBranch = "saphale";
          else if (leadBranch === "user3") leadBranch = "palghar";
          else if (leadBranch === "user4") leadBranch = "virar";

          let targetBranch = staffId;
          if (staffId === "user1" || staffId === "user5") targetBranch = "boisar";
          else if (staffId === "user2") targetBranch = "saphale";
          else if (staffId === "user3") targetBranch = "palghar";
          else if (staffId === "user4") targetBranch = "virar";

          return leadBranch === targetBranch;
        })
      : leads;

    const total = regionalLeads.length;
    const fbLeads = regionalLeads.filter((l) => l.platform === "Facebook Ad").length;
    const instaLeads = regionalLeads.filter((l) => l.platform === "Instagram Ad").length;
    const webLeads = regionalLeads.filter((l) => l.platform === "Website").length;
    const organicLeads = regionalLeads.filter((l) => l.platform === "Organic").length;
    const newLeads = regionalLeads.filter((l) => l.status === "Attempted").length;
    const inProgress = regionalLeads.filter((l) =>
      ["Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Re-Nurture"].includes(l.status)
    ).length;
    const closedWon = regionalLeads.filter((l) => l.status === "Deal Closed").length;
    const conversionRate = total > 0 ? Math.round((closedWon / total) * 100) : 0;

    return {
      total,
      fbLeads,
      instaLeads,
      webLeads,
      organicLeads,
      newLeads,
      inProgress,
      closedWon,
      conversionRate
    };
  }, [leads, staffId]);

  // SVG Chart: Ingestion Timeline (Last 5 Days)
  const timelineChartData = useMemo(() => {
    const dates = Array.from({ length: 5 }).map((_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (4 - i));
      return d;
    });

    const counts = dates.map((date) => {
      const dateString = date.toDateString();
      return leads.filter((lead) => {
        if (staffId) {
          let targetBranch = staffId;
          if (staffId === "user1" || staffId === "user5") targetBranch = "boisar";
          else if (staffId === "user2") targetBranch = "saphale";
          else if (staffId === "user3") targetBranch = "palghar";
          else if (staffId === "user4") targetBranch = "virar";

          let leadBranch = lead.assignedTo;
          if (leadBranch === "user1" || leadBranch === "user5") leadBranch = "boisar";
          else if (leadBranch === "user2") leadBranch = "saphale";
          else if (leadBranch === "user3") leadBranch = "palghar";
          else if (leadBranch === "user4") leadBranch = "virar";

          if (leadBranch !== targetBranch) return false;
        }
        return new Date(lead.createdAt).toDateString() === dateString;
      }).length;
    });

    const maxVal = Math.max(...counts, 4);
    const chartHeight = 140;
    const chartWidth = 500;
    const paddingLeft = 40;
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 30;

    const usableWidth = chartWidth - paddingLeft - paddingRight;
    const usableHeight = chartHeight - paddingTop - paddingBottom;

    const points = counts.map((count, idx) => {
      const x = paddingLeft + (idx / 4) * usableWidth;
      const y = paddingTop + usableHeight - (count / maxVal) * usableHeight;
      return {
        x,
        y,
        count,
        label: dates[idx].toLocaleDateString("en-IN", { month: "short", day: "numeric" })
      };
    });

    let path = "";
    if (points.length > 0) {
      path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 1; i < points.length; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        const cpX1 = p0.x + (p1.x - p0.x) / 2;
        const cpY1 = p0.y;
        const cpX2 = p1.x - (p1.x - p0.x) / 2;
        const cpY2 = p1.y;
        path += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${p1.x} ${p1.y}`;
      }
    }

    const areaPath = path
      ? `${path} L ${points[points.length - 1].x} ${paddingTop + usableHeight} L ${points[0].x} ${paddingTop + usableHeight} Z`
      : "";

    return { points, path, areaPath, maxVal, chartHeight, chartWidth, paddingLeft, paddingTop, usableHeight, usableWidth };
  }, [leads, staffId]);

  // SVG Chart: Donut Allocations
  const donutChartData = useMemo(() => {
    const total = filteredLeads.length;
    const newCount = filteredLeads.filter((l) => l.status === "Attempted").length;
    const progressCount = filteredLeads.filter((l) =>
      ["Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Re-Nurture"].includes(l.status)
    ).length;
    const closedCount = filteredLeads.filter((l) => l.status === "Deal Closed").length;
    const lostCount = total - (newCount + progressCount + closedCount);

    const segments = [
      { name: "New", count: newCount, color: "stroke-indigo-500", fill: "bg-indigo-500" },
      { name: "In Progress", count: progressCount, color: "stroke-sky-500", fill: "bg-sky-500" },
      { name: "Closed Won", count: closedCount, color: "stroke-emerald-500", fill: "bg-emerald-500" },
      { name: "Lost/Other", count: lostCount, color: "stroke-slate-400", fill: "bg-slate-400" }
    ];

    let accumulatedOffset = 0;
    const processedSegments = segments.map((seg) => {
      const percentage = total > 0 ? (seg.count / total) * 100 : 0;
      const strokeDashoffset = accumulatedOffset;
      accumulatedOffset += percentage;
      return {
        ...seg,
        percentage: Math.round(percentage),
        strokeDashoffset
      };
    });

    return { total, segments: processedSegments };
  }, [filteredLeads]);

  const employeeStats = useMemo(() => {
    if (!staffId) return [];
    let branch = staffId;
    if (staffId === "user1" || staffId === "user5") branch = "boisar";
    else if (staffId === "user2") branch = "saphale";
    else if (staffId === "user3") branch = "palghar";
    else if (staffId === "user4") branch = "virar";

    const staffNames = {
      boisar: ["Amit Mishra (Executive)", "Sneha Patil (Associate)", "Vikas Dubey (Consultant)", "Neha Sharma (Trainee)"],
      saphale: ["Rajesh Kundra (Executive)", "Kiran Rane (Associate)", "Aarti Gupta (Consultant)", "Piyush Jain (Trainee)"],
      palghar: ["Siddharth Malhotra (Executive)", "Priya Nair (Associate)", "Ganesh Hegde (Consultant)", "Divya Teja (Trainee)"],
      virar: ["Rohan Mehra (Executive)", "Anjali Deshmukh (Associate)", "Sameer Joshi (Consultant)", "Pooja Sawant (Trainee)"]
    };

    return [1, 2, 3, 4].map((num) => {
      const empId = `${branch}-staff${num}`;
      const name = staffNames[branch as keyof typeof staffNames]?.[num - 1] || `${branch.toUpperCase()} Staff ${num}`;

      const staffLeads = leads.filter((lead) => {
        let leadBranch = lead.assignedTo;
        if (leadBranch === "user1" || leadBranch === "user5") leadBranch = "boisar";
        else if (leadBranch === "user2") leadBranch = "saphale";
        else if (leadBranch === "user3") leadBranch = "palghar";
        else if (leadBranch === "user4") leadBranch = "virar";

        return leadBranch === branch && lead.subAssignedTo === empId;
      });

      const total = staffLeads.length;
      const closedWon = staffLeads.filter((l) => l.status === "Deal Closed").length;
      const inProgress = staffLeads.filter((l) =>
        ["Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Re-Nurture"].includes(l.status)
      ).length;
      const conversionRate = total > 0 ? Math.round((closedWon / total) * 100) : 0;

      return {
        id: empId,
        name,
        total,
        closedWon,
        inProgress,
        conversionRate
      };
    });
  }, [leads, staffId]);

  const workspaceConfig = useMemo(() => {
    switch (staffId) {
      case "user1":
      case "boisar":
        return {
          title: "Boisar Sales Head Workspace",
          subtitle: "Manage, track, and delegate leads matching the Boisar West/East region.",
          badgeBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
          accentColor: "text-indigo-600",
          primaryColor: "bg-indigo-50",
          name: "Boisar Sales Head"
        };
      case "user2":
      case "saphale":
        return {
          title: "Saphale Sales Head Workspace",
          subtitle: "Manage, track, and delegate leads matching the Saphale region.",
          badgeBg: "bg-violet-50 text-violet-700 border-violet-200",
          accentColor: "text-violet-600",
          primaryColor: "bg-violet-50",
          name: "Saphale Sales Head"
        };
      case "user3":
      case "palghar":
        return {
          title: "Palghar Sales Head Workspace",
          subtitle: "Manage, track, and delegate leads matching the Vevoor/Palghar region.",
          badgeBg: "bg-teal-50 text-teal-700 border-teal-200",
          accentColor: "text-teal-600",
          primaryColor: "bg-teal-50",
          name: "Palghar Sales Head"
        };
      case "user4":
      case "virar":
        return {
          title: "Virar Sales Head Workspace",
          subtitle: "Manage, track, and delegate leads matching the Virar region.",
          badgeBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
          accentColor: "text-emerald-600",
          primaryColor: "bg-emerald-50",
          name: "Virar Sales Head"
        };
      case "user5":
        return {
          title: "Boisar Sales Head Workspace (User 5)",
          subtitle: "Manage, track, and delegate leads matching the Boisar West/East region.",
          badgeBg: "bg-amber-50 text-amber-700 border-amber-200",
          accentColor: "text-amber-600",
          primaryColor: "bg-amber-50",
          name: "Boisar Sales Head"
        };
      default:
        return {
          title: "Unified Leads Control Console",
          subtitle: "Ingest, router allocation, and real-time syncing pipelines for all regional branches.",
          badgeBg: "bg-slate-100 text-slate-700 border-slate-200",
          accentColor: "text-indigo-600",
          primaryColor: "bg-slate-50",
          name: "Admin Master Console"
        };
    }
  }, [staffId]);

  const getStatusStyle = (status: Lead["status"]) => {
    switch (status) {
      case "Attempted":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Details Sent":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "Interested":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "Visit Scheduled":
        return "bg-purple-50 text-purple-700 border-purple-200";
      case "Post Visit":
        return "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200";
      case "Negotiation":
        return "bg-orange-50 text-orange-700 border-orange-200";
      case "Documentation":
        return "bg-violet-50 text-violet-700 border-violet-200";
      case "Deal Closed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200 shadow-sm";
      case "Not Interested":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "Dead / No Response":
        return "bg-slate-100 text-slate-700 border-slate-200";
      case "Re-Nurture":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "Duplicates":
        return "bg-zinc-100 text-zinc-700 border-zinc-200";
      default:
        return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  const getPlatformBadge = (platform: Lead["platform"]) => {
    switch (platform) {
      case "Facebook Ad":
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
            <Facebook className="w-2.5 h-2.5" /> FB Ads
          </span>
        );
      case "Instagram Ad":
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-pink-700 bg-pink-50 border border-pink-200 px-2 py-0.5 rounded-full">
            <span className="w-2 h-2 rounded-full bg-gradient-to-tr from-yellow-400 to-pink-600 block shrink-0" /> IG Ads
          </span>
        );
      case "Website":
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-cyan-700 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-full">
            <Database className="w-2.5 h-2.5" /> Web Form
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-full">
            <Search className="w-2.5 h-2.5" /> Organic
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 font-sans antialiased pb-20">
      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-8 space-y-8 relative z-10">
        
        {/* Header Block */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm shadow-slate-100/40">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className={`text-[10px] font-bold tracking-wider uppercase px-3 py-1 rounded-full border ${workspaceConfig.badgeBg}`}>
                {staffId ? `${staffId} region` : "master admin"}
              </span>
              <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync Active
              </div>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 font-sans mt-2">
              {workspaceConfig.title}
            </h1>
            <p className="text-xs text-slate-400 font-medium">
              {workspaceConfig.subtitle}
            </p>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <button
              onClick={() => {
                let defaultBranch = "";
                if (staffId) {
                  if (staffId === "user1" || staffId === "user5" || staffId === "boisar") defaultBranch = "boisar";
                  else if (staffId === "user2" || staffId === "saphale") defaultBranch = "saphale";
                  else if (staffId === "user3" || staffId === "palghar") defaultBranch = "palghar";
                  else if (staffId === "user4" || staffId === "virar") defaultBranch = "virar";
                }
                setNewLeadForm({
                  name: "",
                  email: "",
                  phone: "",
                  location: "",
                  propertyInterest: "",
                  requirements: "",
                  source: "Direct Call",
                  assignedTo: defaultBranch
                });
                setIsAddLeadModalOpen(true);
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-sm shadow-indigo-500/10 text-xs cursor-pointer transition-all flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              Create Lead
            </button>

            {staffId ? (
              <button
                onClick={() => navigate("/boss")}
                className="bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold py-2.5 px-5 rounded-xl border border-slate-200 shadow-sm text-xs cursor-pointer transition-all flex items-center gap-1.5"
              >
                Boss Portal <ArrowRight className="w-4 h-4 text-slate-400" />
              </button>
            ) : (
              <>
                <input
                  type="file"
                  accept=".csv"
                  ref={fileInputRef}
                  onChange={handleCSVImport}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-white hover:bg-slate-50 text-slate-700 font-bold py-2.5 px-5 rounded-xl border border-slate-200 shadow-sm text-xs cursor-pointer transition-all flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4 text-indigo-500" />
                  Import CSV
                </button>
                <button
                  onClick={handleFacebookSync}
                  disabled={isSyncing}
                  className="bg-teal-600 hover:bg-teal-700 text-white font-bold py-2.5 px-5 rounded-xl transition-all flex items-center gap-2 shadow-sm shadow-teal-500/10 text-xs disabled:opacity-75 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                  {isSyncing ? "Syncing Live..." : "Sync Live FB Leads"}
                </button>
                <button
                  onClick={handleImportPreFetchedLeads}
                  disabled={isImporting}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-5 rounded-xl transition-all flex items-center gap-2 shadow-sm shadow-indigo-500/10 text-xs disabled:opacity-75 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  {isImporting ? "Importing..." : "Import FB Leads (2,654)"}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Dashboard Analytics & Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          
          {/* Card 1: Total Leads */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col justify-between group">
            <div className="flex justify-between items-start mb-2">
              <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Total Leads Ingested
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center border border-indigo-100">
                <Layers className="w-4 h-4 text-indigo-600" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-900 tracking-tight">{leadsStats.total}</span>
              <span className="text-[10px] text-indigo-600 font-bold block mt-1 flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" /> +100% database match
              </span>
            </div>
            {/* Sparkline Visual representation */}
            <div className="h-6 w-full mt-4 flex items-end gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
              <div className="bg-indigo-100 h-2/5 w-full rounded" />
              <div className="bg-indigo-200 h-3/5 w-full rounded" />
              <div className="bg-indigo-100 h-2/5 w-full rounded" />
              <div className="bg-indigo-300 h-4/5 w-full rounded" />
              <div className="bg-indigo-500 h-full w-full rounded shadow-sm" />
            </div>
          </div>

          {/* Card 2: Meta Ads Traffic */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col justify-between group">
            <div className="flex justify-between items-start mb-2">
              <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Meta Ads Pipeline
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                <Facebook className="w-4 h-4 text-blue-600" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-900 tracking-tight">
                {leadsStats.fbLeads + leadsStats.instaLeads}
              </span>
              <span className="text-[10px] text-blue-600 font-bold block mt-1">
                {leadsStats.total > 0
                  ? `${Math.round(((leadsStats.fbLeads + leadsStats.instaLeads) / leadsStats.total) * 100)}% of total leads`
                  : "0% of total leads"}
              </span>
            </div>
            {/* Progress bar visual */}
            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                <span>Facebook ({leadsStats.fbLeads})</span>
                <span>Instagram ({leadsStats.instaLeads})</span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
                <div
                  className="bg-blue-500 h-full transition-all duration-500"
                  style={{
                    width: `${leadsStats.fbLeads + leadsStats.instaLeads > 0 ? (leadsStats.fbLeads / (leadsStats.fbLeads + leadsStats.instaLeads)) * 100 : 50}%`
                  }}
                />
                <div
                  className="bg-pink-500 h-full transition-all duration-500"
                  style={{
                    width: `${leadsStats.fbLeads + leadsStats.instaLeads > 0 ? (leadsStats.instaLeads / (leadsStats.fbLeads + leadsStats.instaLeads)) * 100 : 50}%`
                  }}
                />
              </div>
            </div>
          </div>

          {/* Card 3: Pending Action */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col justify-between group">
            <div className="flex justify-between items-start mb-2">
              <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Pending Triage
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center border border-amber-100">
                <Clock className="w-4 h-4 text-amber-600 animate-pulse" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-900 tracking-tight">{leadsStats.newLeads}</span>
              <span className="text-[10px] text-amber-600 font-bold block mt-1 flex items-center gap-1">
                <Zap className="w-3 h-3 text-amber-500" /> Action required
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-4 overflow-hidden">
              <div
                className="bg-amber-400 h-full rounded-full"
                style={{
                  width: `${leadsStats.total > 0 ? (leadsStats.newLeads / leadsStats.total) * 100 : 0}%`
                }}
              />
            </div>
          </div>

          {/* Card 4: Conversion Rate */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col justify-between group">
            <div className="flex justify-between items-start mb-2">
              <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                Sales Closing Rate
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center border border-emerald-100">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
            </div>
            <div>
              <span className="text-3xl font-bold text-slate-900 tracking-tight">
                {leadsStats.conversionRate}%
              </span>
              <span className="text-[10px] text-emerald-600 font-bold block mt-1">
                {leadsStats.closedWon} Closed Won deals
              </span>
            </div>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-4 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full"
                style={{ width: `${leadsStats.conversionRate}%` }}
              />
            </div>
          </div>
        </div>

        {/* Charts & Interactive Data Analytics Block */}
        {subTab === "database" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Left Chart: Timeline spline area chart */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm lg:col-span-7 space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-indigo-500" />
                    Leads Ingestion Trend
                  </h3>
                  <p className="text-[10px] text-slate-400 font-medium">
                    Daily lead registrations captured across all forms & channels.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Leads Count</span>
                </div>
              </div>

              {/* Dynamic SVG Area Spline Chart */}
              <div className="relative pt-4">
                <svg
                  viewBox={`0 0 ${timelineChartData.chartWidth} ${timelineChartData.chartHeight}`}
                  className="w-full h-[180px] overflow-visible"
                >
                  <defs>
                    <linearGradient id="chartGlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
                    const y =
                      timelineChartData.paddingTop +
                      ratio * (timelineChartData.chartHeight - timelineChartData.paddingTop - 30);
                    return (
                      <line
                        key={index}
                        x1={timelineChartData.paddingLeft}
                        y1={y}
                        x2={timelineChartData.chartWidth - 20}
                        y2={y}
                        className="stroke-slate-100"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                    );
                  })}

                  {/* Bezier Area Fill */}
                  {timelineChartData.areaPath && (
                    <path d={timelineChartData.areaPath} fill="url(#chartGlow)" />
                  )}

                  {/* Bezier Line */}
                  {timelineChartData.path && (
                    <path
                      d={timelineChartData.path}
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="2.5"
                    />
                  )}

                  {/* Points & Interactive Tooltip zones */}
                  {timelineChartData.points.map((pt, idx) => (
                    <g key={idx} className="cursor-pointer">
                      {/* Gridline to bottom */}
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.x}
                        y2={timelineChartData.chartHeight - 30}
                        className={`stroke-indigo-500/20 transition-all ${
                          activeChartTooltip === idx ? "opacity-100" : "opacity-0"
                        }`}
                        strokeWidth="1"
                      />
                      {/* Active glow circle */}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="8"
                        className={`fill-indigo-500/20 transition-all ${
                          activeChartTooltip === idx ? "scale-100" : "scale-0"
                        }`}
                      />
                      {/* Point dot */}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        fill="#6366f1"
                        stroke="#ffffff"
                        strokeWidth="2"
                        onMouseEnter={() => setActiveChartTooltip(idx)}
                        onMouseLeave={() => setActiveChartTooltip(null)}
                      />
                      {/* Labels at bottom */}
                      <text
                        x={pt.x}
                        y={timelineChartData.chartHeight - 10}
                        textAnchor="middle"
                        fill="#64748b"
                        className="text-[9px] font-bold font-mono"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>

                {/* Float HTML Tooltip */}
                {activeChartTooltip !== null && (
                  <div
                    className="absolute bg-white border border-slate-200 p-2.5 rounded-xl shadow-lg text-[10px] text-slate-600 font-bold space-y-1 z-20 pointer-events-none"
                    style={{
                      left: `${
                        ((timelineChartData.points[activeChartTooltip].x - timelineChartData.paddingLeft) /
                          timelineChartData.usableWidth) *
                          80 +
                        5
                      }%`,
                      top: `${Math.max(
                        0,
                        (timelineChartData.points[activeChartTooltip].y / timelineChartData.chartHeight) *
                          100 -
                          45
                      )}%`
                    }}
                  >
                    <div className="text-slate-800">
                      {timelineChartData.points[activeChartTooltip].label}
                    </div>
                    <div className="text-indigo-600">
                      Leads Captured:{" "}
                      <span className="text-slate-800">
                        {timelineChartData.points[activeChartTooltip].count}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Chart: Donut circular allocation chart */}
            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm lg:col-span-5 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <PieChart className="w-4 h-4 text-teal-500" />
                  Status Distribution
                </h3>
                <p className="text-[10px] text-slate-400 font-medium">
                  Workspace leads categorized by pipeline stage.
                </p>
              </div>

              <div className="flex items-center gap-6 py-2">
                {/* SVG Circular Donut Chart */}
                <div className="relative w-28 h-28 shrink-0">
                  <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f1f5f9" strokeWidth="8" />
                    {donutChartData.segments.map((seg, idx) => (
                      <circle
                        key={idx}
                        cx="50"
                        cy="50"
                        r="40"
                        fill="transparent"
                        className={`${seg.color} transition-all duration-700`}
                        strokeWidth="8"
                        strokeDasharray={`${seg.percentage} 100`}
                        strokeDashoffset={-seg.strokeDashoffset}
                        strokeLinecap="round"
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col justify-center items-center">
                    <span className="text-xl font-bold text-slate-800">{donutChartData.total}</span>
                    <span className="text-[8px] uppercase font-bold text-slate-400">Leads</span>
                  </div>
                </div>

                {/* Legends */}
                <div className="grid grid-cols-1 gap-2 flex-grow">
                  {donutChartData.segments.map((seg, idx) => (
                    <div key={idx} className="flex justify-between items-center text-[10px] font-bold">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <span className={`w-2 h-2 rounded-full ${seg.fill}`} />
                        <span>{seg.name}</span>
                      </div>
                      <span className="text-slate-400 font-mono">
                        {seg.count} ({seg.percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Channels performance bars */}
              <div className="border-t border-slate-100 pt-4 space-y-2 text-[10px] font-bold text-slate-400">
                <span className="block text-[9px] uppercase tracking-wider text-slate-500 mb-1">
                  Ingestion Source Ratios
                </span>
                <div className="grid grid-cols-4 gap-2">
                  <div className="bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                    <span className="block text-slate-700 font-mono">{leadsStats.fbLeads}</span>
                    <span className="text-[8px] text-blue-600 font-medium">FB Ads</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                    <span className="block text-slate-700 font-mono">{leadsStats.instaLeads}</span>
                    <span className="text-[8px] text-pink-600 font-medium">IG Ads</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                    <span className="block text-slate-700 font-mono">{leadsStats.webLeads}</span>
                    <span className="text-[8px] text-cyan-600 font-medium">Website</span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-lg text-center border border-slate-100">
                    <span className="block text-slate-700 font-mono">{leadsStats.organicLeads}</span>
                    <span className="text-[8px] text-slate-500 font-medium">Organic</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Workspace Navigation Subtabs */}
        <div className="space-y-6">
          <div className="flex border-b border-slate-200 mb-6 gap-6 relative">
            <button
              onClick={() => setSubTab("database")}
              className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                subTab === "database"
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              <Database className="w-4 h-4" />
              Leads Queue ({filteredLeads.length})
            </button>

            {staffId && (
              <button
                onClick={() => setSubTab("staff_allocation")}
                className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                  subTab === "staff_allocation"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-400 hover:text-slate-600"
                }`}
              >
                <Users className="w-4 h-4" />
                Employee Roster & Allocation
              </button>
            )}

            {!staffId && (
              <button
                onClick={() => setSubTab("sync_config")}
                className={`pb-3.5 font-bold text-xs flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
                  subTab === "sync_config"
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-400 hover:text-slate-600"
                }`}
              >
                <Facebook className="w-4 h-4" />
                Facebook API Setup
              </button>
            )}
          </div>

          {/* Database Tab */}
          {subTab === "database" && (
            <div className="space-y-6">
              
              {/* Toolbar filters block */}
              <div className="bg-white p-4 rounded-2xl border border-slate-100 flex flex-col xl:flex-row gap-4 items-stretch xl:items-center justify-between shadow-sm">
                <div className="relative flex-grow max-w-xl">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by client name, email, phone, location interest..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-800 transition-all"
                  />
                </div>

                <div className="flex flex-wrap gap-3 items-center">
                  {/* Advanced Filters Button */}
                  <button
                    onClick={() => setIsFilterDrawerOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-250 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm hover:border-indigo-250"
                  >
                    <Filter className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Filters</span>
                    {(filterDateStart || filterDateEnd || filterProjectName || filterProjectUnit || filterPipelineStage || filterLeadScoreMin > 0 || filterLeadScoreMax < 100 || filterCampaign || filterSubSource || filterMediumType) ? (
                      <span className="inline-flex items-center justify-center w-5 h-5 bg-indigo-650 text-white rounded-full text-[10px] font-bold">
                        {[
                          filterDateStart || filterDateEnd,
                          filterProjectName,
                          filterProjectUnit,
                          filterPipelineStage,
                          filterLeadScoreMin > 0 || filterLeadScoreMax < 100,
                          filterCampaign,
                          filterSubSource,
                          filterMediumType
                        ].filter(Boolean).length}
                      </span>
                    ) : null}
                  </button>

                  {/* Columns Checklist Modal Button */}
                  <button
                    onClick={() => setIsColumnModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-250 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm hover:border-indigo-250"
                  >
                    <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Columns</span>
                    <span className="inline-flex items-center justify-center bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded text-[10px] font-bold">
                      {visibleColumns.length}
                    </span>
                  </button>

                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mr-2">
                      Channel
                    </span>
                    <select
                      value={platformFilter}
                      onChange={(e) => setPlatformFilter(e.target.value)}
                      className="bg-transparent border-none outline-none py-1 text-xs font-bold text-slate-700"
                    >
                      <option value="">All Channels</option>
                      <option value="Facebook Ad">Facebook Ads</option>
                      <option value="Instagram Ad">Instagram Ads</option>
                      <option value="Website">Website Forms</option>
                      <option value="Organic">Organic Inbound</option>
                    </select>
                  </div>

                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mr-2">
                      Source
                    </span>
                    <select
                      value={sourceFilter}
                      onChange={(e) => setSourceFilter(e.target.value)}
                      className="bg-transparent border-none outline-none py-1 text-xs font-bold text-slate-700"
                    >
                      <option value="">All Sources</option>
                      {SOURCE_OPTIONS.map((src) => (
                        <option key={src} value={src}>{src}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-3 py-1">
                    <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mr-2">
                      Pipeline
                    </span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-transparent border-none outline-none py-1 text-xs font-bold text-slate-700"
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

                  {(searchQuery || statusFilter || platformFilter || sourceFilter || filterDateStart || filterDateEnd || filterProjectName || filterProjectUnit || filterPipelineStage || filterLeadScoreMin > 0 || filterLeadScoreMax < 100 || filterCampaign || filterSubSource || filterMediumType) && (
                    <button
                      onClick={() => {
                        setSearchQuery("");
                        setStatusFilter("");
                        setPlatformFilter("");
                        setSourceFilter("");
                        setFilterDateStart("");
                        setFilterDateEnd("");
                        setFilterProjectName("");
                        setFilterProjectUnit("");
                        setFilterPipelineStage("");
                        setFilterLeadScoreMin(0);
                        setFilterLeadScoreMax(100);
                        setFilterCampaign("");
                        setFilterSubSource("");
                        setFilterMediumType("");
                      }}
                      className="text-xs text-indigo-650 font-bold hover:underline py-1.5 px-3 rounded-lg bg-indigo-50 border border-indigo-100 cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}

                  <button
                    onClick={handleResetDatabase}
                    className="text-xs text-rose-600 hover:text-rose-700 transition-colors border border-rose-100 hover:bg-rose-50 py-1.5 px-3.5 rounded-xl font-bold bg-white cursor-pointer"
                  >
                    Reset Seed Data
                  </button>
                  <button
                    onClick={handleRemoveDummyAndCustomLeads}
                    disabled={isClearing}
                    className="text-xs text-rose-700 hover:text-rose-800 hover:bg-rose-100 transition-colors border border-rose-200 py-1.5 px-3.5 rounded-xl font-bold bg-rose-50 cursor-pointer disabled:opacity-50"
                  >
                    {isClearing ? "Removing..." : "Remove Dummy & Custom Leads"}
                  </button>
                </div>
              </div>

              {/* Data Table Grid */}
              <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm">
                <div className="overflow-x-auto font-sans">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        {visibleColumns.includes("name") && <th className="py-4 px-6">Client Lead Profile</th>}
                        {visibleColumns.includes("requirements") && <th className="py-4 px-4">Requirement</th>}
                        {visibleColumns.includes("campaign") && <th className="py-4 px-4">Ingestion Campaign</th>}
                        {visibleColumns.includes("timestamp") && <th className="py-4 px-4">Timestamp</th>}
                        {visibleColumns.includes("status") && <th className="py-4 px-4">Status</th>}
                        {visibleColumns.includes("salesperson") && <th className="py-4 px-4">{staffId ? "Delegated Employee" : "Regional Assignee"}</th>}
                        {visibleColumns.includes("leadScore") && <th className="py-4 px-4">Lead Score</th>}
                        {visibleColumns.includes("projectUnit") && <th className="py-4 px-4">Unit</th>}
                        {visibleColumns.includes("subSource") && <th className="py-4 px-4">Sub-Source</th>}
                        {visibleColumns.includes("mediumType") && <th className="py-4 px-4">Medium</th>}
                        {visibleColumns.includes("bhk") && <th className="py-4 px-4">BHK</th>}
                        {visibleColumns.includes("bathrooms") && <th className="py-4 px-4">Baths</th>}
                        <th className="py-4 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {paginatedLeads.length > 0 ? (
                        paginatedLeads.map((lead) => (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLead(lead)}
                            className={`hover:bg-slate-50/50 transition-all cursor-pointer ${
                              selectedLead?.id === lead.id ? "bg-slate-50/70" : ""
                            }`}
                          >
                            {visibleColumns.includes("name") && (
                              <td className="py-4 px-6">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center font-bold text-slate-700 border border-slate-100 shrink-0">
                                    {lead.name.split(" ").map((w) => w[0]).join("").toUpperCase()}
                                  </div>
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-800 hover:text-indigo-600 transition-colors">
                                      {lead.name}
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 font-medium">
                                      <span>{lead.phone}</span>
                                      <span>•</span>
                                      <span className="flex items-center gap-0.5"><MapPin className="w-2.5 h-2.5 text-slate-400" /> {lead.location}</span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            )}
                            {visibleColumns.includes("requirements") && (
                              <td className="py-4 px-4">
                                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                                  <Building className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                  {lead.propertyInterest}
                                </span>
                                <div className="text-[10px] text-slate-400 max-w-[200px] truncate mt-0.5">
                                  {lead.requirements}
                                </div>
                              </td>
                            )}
                            {visibleColumns.includes("campaign") && (
                              <td className="py-4 px-4">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 font-bold">
                                    {getPlatformBadge(lead.platform)}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-[180px] font-medium">
                                    {lead.campaignName}
                                  </div>
                                </div>
                              </td>
                            )}
                            {visibleColumns.includes("timestamp") && (
                              <td className="py-4 px-4 text-slate-500 font-mono text-[10px]">
                                <span className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                  {new Date(lead.createdAt).toLocaleDateString("en-IN", {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit"
                                  })}
                                </span>
                              </td>
                            )}
                            {visibleColumns.includes("status") && (
                              <td className="py-4 px-4">
                                <span
                                  className={`inline-flex items-center border text-[9px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full ${getStatusStyle(
                                    lead.status
                                  )}`}
                                >
                                  {lead.status}
                                </span>
                              </td>
                            )}
                            {visibleColumns.includes("salesperson") && (
                              <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                                {staffId ? (
                                  <select
                                    value={lead.subAssignedTo || ""}
                                    onChange={(e) => handleUpdateSubAssignee(lead.id, e.target.value)}
                                    className={`border text-[10px] font-bold py-1.5 px-2.5 rounded-xl outline-none cursor-pointer bg-slate-50 border-slate-200 transition-colors ${
                                      lead.subAssignedTo ? "text-emerald-700" : "text-slate-500"
                                    }`}
                                  >
                                    <option value="">Unassigned</option>
                                    {employeeStats.map((emp) => (
                                      <option key={emp.id} value={emp.id}>
                                        {emp.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <select
                                    value={lead.assignedTo || ""}
                                    onChange={(e) => handleUpdateAssignee(lead.id, e.target.value)}
                                    className={`border text-[10px] font-bold py-1.5 px-2.5 rounded-xl outline-none cursor-pointer bg-slate-50 border-slate-200 transition-colors ${
                                      lead.assignedTo === "boisar"
                                        ? "text-indigo-700"
                                        : lead.assignedTo === "saphale"
                                        ? "text-violet-700"
                                        : lead.assignedTo === "palghar"
                                        ? "text-teal-700"
                                        : lead.assignedTo === "virar"
                                        ? "text-emerald-700"
                                        : "text-slate-500"
                                    }`}
                                  >
                                    <option value="">Unassigned</option>
                                    <option value="boisar">Boisar Head</option>
                                    <option value="saphale">Saphale Head</option>
                                    <option value="palghar">Palghar Head</option>
                                    <option value="virar">Virar Head</option>
                                  </select>
                                )}
                              </td>
                            )}
                            {visibleColumns.includes("leadScore") && (
                              <td className="py-4 px-4">
                                <span className={`inline-flex items-center border text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                  (lead.leadScore ?? 0) >= 80 ? "bg-emerald-50 text-emerald-700 border-emerald-100" :
                                  (lead.leadScore ?? 0) >= 55 ? "bg-amber-50 text-amber-700 border-amber-100" :
                                  "bg-rose-50 text-rose-700 border-rose-100"
                                }`}>
                                  {lead.leadScore ?? 0}
                                </span>
                              </td>
                            )}
                            {visibleColumns.includes("projectUnit") && (
                              <td className="py-4 px-4 text-slate-650 font-bold font-mono text-[10px]">
                                {lead.projectUnit || "—"}
                              </td>
                            )}
                            {visibleColumns.includes("subSource") && (
                              <td className="py-4 px-4 text-slate-500 font-semibold">
                                {lead.subSource || "—"}
                              </td>
                            )}
                            {visibleColumns.includes("mediumType") && (
                              <td className="py-4 px-4">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                  {lead.mediumType || "—"}
                                </span>
                              </td>
                            )}
                            {visibleColumns.includes("bhk") && (
                              <td className="py-4 px-4 text-slate-650 font-semibold">
                                {lead.bhk || "—"}
                              </td>
                            )}
                            {visibleColumns.includes("bathrooms") && (
                              <td className="py-4 px-4 text-slate-650 font-medium">
                                {lead.bathrooms ? `${lead.bathrooms} Baths` : "—"}
                              </td>
                            )}
                            <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="flex justify-end gap-2.5">
                                <button
                                  onClick={() => setSelectedLead(lead)}
                                  className="text-[10px] text-indigo-600 font-bold hover:text-indigo-700 py-1.5 px-3 rounded-lg hover:bg-indigo-50 transition-all border border-transparent hover:border-indigo-100"
                                >
                                  View profile
                                </button>
                                <button
                                  onClick={() => handleDeleteLead(lead.id)}
                                  className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-2 rounded-lg transition-all border border-transparent hover:border-rose-100"
                                  title="Delete Lead"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={visibleColumns.length + 1} className="text-center py-20 bg-slate-50/30">
                            <Database className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <h3 className="font-bold text-slate-700 text-lg">No matching leads found</h3>
                            <p className="text-slate-400 text-xs max-w-xs mx-auto mt-1">
                              Try adjusting your query or filter tags, or ingestion sync to pull new Meta leads.
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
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
          )}

          {/* Sync Config Tab (for Admin) */}
          {subTab === "sync_config" && !staffId && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-100 lg:col-span-2 space-y-6 shadow-sm">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 mb-1">
                    Facebook Graph API Credentials
                  </h3>
                  <p className="text-slate-400 text-xs">
                    Link your CRM directly to the Meta Developers lead retrieval webhook pipeline.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Meta App ID
                    </label>
                    <input
                      type="text"
                      value={metaAppId}
                      onChange={(e) => setMetaAppId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-800"
                      placeholder="Enter App ID"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Facebook Page ID
                    </label>
                    <input
                      type="text"
                      value={facebookPageId}
                      onChange={(e) => setFacebookPageId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-800"
                      placeholder="Enter Page ID"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Page Access Token
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      className="text-xs text-indigo-600 font-bold hover:underline"
                    >
                      {showToken ? "Hide Token" : "Show Token"}
                    </button>
                  </div>
                  <input
                    type={showToken ? "text" : "password"}
                    value={pageAccessToken}
                    onChange={(e) => setPageAccessToken(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-800 font-mono"
                    placeholder="EAAG..."
                  />
                  <span className="text-[9px] text-slate-400 mt-1 block">
                    Page system permissions required: <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-600">pages_show_list</code>, <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-600">leads_retrieval</code>.
                  </span>
                </div>

                <div className="border-t border-slate-100 pt-6 space-y-4">
                  <h4 className="font-bold text-sm text-slate-700">Filter Ingest Settings</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Facebook Page Target
                      </label>
                      <select
                        value={facebookPageTarget}
                        onChange={(e) => setFacebookPageTarget(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs text-slate-700 bg-white"
                      >
                        <option value="Growmore India Housing Pvt Ltd">
                          Growmore India Housing Pvt. Ltd. (Official)
                        </option>
                        <option value="Growmore Realtors Palghar">Growmore Realtors Palghar</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Lead Ad Form Source
                      </label>
                      <select
                        value={leadAdFormSource}
                        onChange={(e) => setLeadAdFormSource(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs text-slate-700 bg-white"
                      >
                        <option value="all_forms">All Active Lead Forms</option>
                        <option value="villas">Palghar Premium Villas Enquiry</option>
                        <option value="boisar_1bhk">Boisar Affordable 1BHK Promo</option>
                        <option value="smart_city">AV Smart City Brochure Request</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => triggerToast("API configuration saved successfully.")}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 px-6 rounded-xl transition-all text-xs border border-slate-200 cursor-pointer"
                  >
                    Save Config
                  </button>
                  <button
                    type="button"
                    onClick={handleFacebookSync}
                    disabled={isSyncing}
                    className="bg-teal-600 hover:bg-teal-700 text-white font-bold py-2.5 px-6 rounded-xl transition-all flex items-center gap-2 text-xs disabled:opacity-70 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
                    {isSyncing ? "Syncing Live..." : "Sync Live FB Leads"}
                  </button>
                  <button
                    type="button"
                    onClick={handleImportPreFetchedLeads}
                    disabled={isImporting}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 px-6 rounded-xl transition-all flex items-center gap-2 text-xs disabled:opacity-70 cursor-pointer"
                  >
                    <Database className="w-4 h-4" />
                    {isImporting ? "Importing..." : "Import FB Leads (2,654)"}
                  </button>
                </div>
              </div>

              <div className="space-y-6">
                <div className="bg-slate-900 p-6 rounded-2xl text-white shadow-sm border border-slate-800 relative overflow-hidden">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-indigo-500/10 rounded-xl flex items-center justify-center border border-indigo-500/20">
                      <Facebook className="w-6 h-6 text-indigo-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Meta Graph API</h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400 mt-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Live Connection Active
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-400 text-xs leading-relaxed">
                    Graph API is fully integrated to authenticate tokens, read form schemas, and fetch live campaign leads.
                  </p>
                  <div className="mt-6 pt-6 border-t border-slate-800 space-y-3 text-[11px] font-bold">
                    <div className="flex justify-between">
                      <span className="text-slate-500">API Status:</span>
                      <span className="font-mono text-emerald-400">ONLINE (200 OK)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Last Webhook Sync:</span>
                      <span className="font-mono text-slate-300">{lastSyncTime}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Subscription endpoint:</span>
                      <span className="text-indigo-400 font-mono">/api/webhooks/fb_leads</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 space-y-4">
                  <h4 className="font-bold text-xs text-slate-700 flex items-center gap-2 uppercase tracking-wider">
                    <Shield className="w-4.5 h-4.5 text-teal-600" />
                    Production Integration
                  </h4>
                  <ol className="text-[11px] text-slate-500 space-y-3 list-decimal pl-4 leading-relaxed font-medium">
                    <li>
                      Create a Meta Developer app at{" "}
                      <a
                        href="https://developers.facebook.com"
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 font-semibold hover:underline"
                      >
                        developers.facebook.com
                      </a>
                      .
                    </li>
                    <li>Add the **Lead Ads Access** product.</li>
                    <li>Configure Live Webhooks subscribing to leads event.</li>
                    <li>Input the Production Page Access Token to finalize connection.</li>
                  </ol>
                </div>
              </div>
            </motion.div>
          )}

          {/* Staff Allocation Tab */}
          {subTab === "staff_allocation" && staffId && (
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                      <Users className="w-5.5 h-5.5 text-indigo-500 shrink-0" />
                      {staffId.toUpperCase()} Regional Employee Performance
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Monitor lead load ratios and closing rate targets for executive staff in the {staffId.toUpperCase()} branch.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-6">
                  {employeeStats.map((emp, idx) => {
                    const style = [
                      {
                        border: "hover:border-indigo-500/30",
                        accent: "text-indigo-600 bg-indigo-50 border-indigo-100",
                        fill: "bg-indigo-600",
                        dot: "bg-indigo-400"
                      },
                      {
                        border: "hover:border-violet-500/30",
                        accent: "text-violet-600 bg-violet-50 border-violet-100",
                        fill: "bg-violet-600",
                        dot: "bg-violet-400"
                      },
                      {
                        border: "hover:border-teal-500/30",
                        accent: "text-teal-600 bg-teal-50 border-teal-100",
                        fill: "bg-teal-600",
                        dot: "bg-teal-400"
                      },
                      {
                        border: "hover:border-emerald-500/30",
                        accent: "text-emerald-600 bg-emerald-50 border-emerald-100",
                        fill: "bg-emerald-600",
                        dot: "bg-emerald-400"
                      }
                    ][idx % 4];

                    return (
                      <div
                        key={emp.id}
                        className={`bg-white rounded-2xl p-5 border border-slate-100 shadow-sm transition-all duration-300 ${style.border} flex flex-col justify-between h-[300px] group`}
                      >
                        <div>
                          <div className="flex justify-between items-start">
                            <span className={`text-[9px] font-black uppercase tracking-widest py-1 px-2.5 rounded-full ${style.accent} border`}>
                              Executive #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-semibold">
                              <span className={`w-2 h-2 rounded-full ${style.dot} animate-pulse`} />
                              Online
                            </div>
                          </div>

                          <h3 className="text-sm font-bold text-slate-800 mt-4 flex items-center justify-between group-hover:text-indigo-600 transition-colors">
                            {emp.name}
                            <ChevronRight className="w-4 h-4 text-slate-300" />
                          </h3>

                          <div className="mt-4 space-y-3">
                            <div className="flex justify-between text-[11px] font-bold text-slate-400">
                              <span>Active Backlog</span>
                              <span className="text-slate-800">{emp.total} leads</span>
                            </div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${style.fill} rounded-full transition-all duration-500`}
                                style={{
                                  width: `${leadsStats.total > 0 ? (emp.total / leadsStats.total) * 100 : 0}%`
                                }}
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-2 text-[9px] font-bold text-slate-500 uppercase">
                              <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 text-center">
                                <span className="block text-xs font-bold text-indigo-600">{emp.inProgress}</span>
                                In Action
                              </div>
                              <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 text-center">
                                <span className="block text-xs font-bold text-emerald-600">{emp.closedWon}</span>
                                Won Deals
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-3 mt-4 flex justify-between items-center text-[10px] font-bold">
                          <span className="text-slate-400">Closing Target</span>
                          <span className="text-emerald-600 font-mono">{emp.conversionRate}%</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-sm border border-slate-800">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1">
                  <Info className="w-4 h-4 text-indigo-400" />
                  Regional Allocation Guidelines
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed font-medium">
                  Leads generated from regional Meta campaigns are automatically routed to the corresponding sales head folder. Sub-assignment must be manually delegated using the Leads Queue dropdown selectors.
                </p>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Detailed Side Panel Drawer */}
      <AnimatePresence>
        {selectedLead && (
          <>
            {/* Backdrop filter blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedLead(null)}
              className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs"
            />

            {/* Slider container */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-white border-l border-slate-200/80 shadow-2xl flex flex-col h-full overflow-hidden"
            >
              {/* Header profile */}
              <div className="bg-slate-50 border-b border-slate-100 p-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center font-sans text-lg font-bold text-indigo-600">
                    {selectedLead.name.split(" ").map((w) => w[0]).join("").toUpperCase()}
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                      <span>{selectedLead.id}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-indigo-600 font-bold">
                        {selectedLead.platform}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mt-1">
                      {selectedLead.name}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedLead(null)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-400 rounded-xl transition-all border border-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Scrollable Content */}
              <div className="flex-grow overflow-y-auto p-6 space-y-6">
                
                {/* Pipeline stage */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2.5">
                  <div className="text-[9px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <CheckSquare className="w-3.5 h-3.5 text-indigo-500" /> Lead Pipeline Status
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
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
                    ].map((st) => (
                      <button
                        key={st}
                        onClick={() => handleUpdateStatus(selectedLead.id, st as any)}
                        className={`text-[9px] px-2.5 py-1 rounded-lg border font-bold transition-all ${
                          selectedLead.status === st
                            ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                            : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Assignment folder */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-2">
                  <div className="text-[9px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-teal-500" />
                    {staffId ? "Delegate Lead to Staff" : "Assign Regional Folder"}
                  </div>
                  {staffId ? (
                    <select
                      value={selectedLead.subAssignedTo || ""}
                      onChange={(e) => handleUpdateSubAssignee(selectedLead.id, e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl outline-none text-xs font-bold text-slate-700"
                    >
                      <option value="">Unassigned</option>
                      {employeeStats.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={selectedLead.assignedTo || ""}
                      onChange={(e) => handleUpdateAssignee(selectedLead.id, e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl outline-none text-xs font-bold text-slate-700"
                    >
                      <option value="">Unassigned</option>
                      <option value="boisar">Boisar Sales Head</option>
                      <option value="saphale">Saphale Sales Head</option>
                      <option value="palghar">Palghar Sales Head</option>
                      <option value="virar">Virar Sales Head</option>
                    </select>
                  )}
                </div>

                {/* Contact metadata */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Contact Information
                  </h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3.5 text-xs">
                    <div className="flex items-center justify-between group">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Phone className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="font-mono">{selectedLead.phone}</span>
                      </div>
                      <button
                        onClick={() => copyToClipboard(selectedLead.phone, "phone")}
                        className="text-[10px] text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === "phone" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy
                      </button>
                    </div>

                    <div className="flex items-center justify-between group border-t border-slate-200 pt-3">
                      <div className="flex items-center gap-2 text-slate-600">
                        <Mail className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span className="truncate max-w-[200px]">{selectedLead.email}</span>
                      </div>
                      <button
                        onClick={() => copyToClipboard(selectedLead.email, "email")}
                        className="text-[10px] text-indigo-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === "email" ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copy
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-slate-600 border-t border-slate-200 pt-3">
                      <MapPin className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span>City Location: <strong className="text-slate-800">{selectedLead.location}</strong></span>
                    </div>
                  </div>
                </div>

                {/* Client request summary */}
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Customer Requirements
                  </h4>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 text-xs text-slate-600 leading-relaxed font-semibold">
                    {selectedLead.requirements}
                  </div>
                </div>

                {/* Meta details */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Campaign Metadata
                  </h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 space-y-3 text-xs text-slate-500 font-medium">
                    <div className="flex justify-between items-center">
                      <span>Property Target:</span>
                      <span className="font-bold text-slate-800">{selectedLead.propertyInterest}</span>
                    </div>
                    <div className="flex justify-between items-center border-t border-slate-200 pt-2.5">
                      <span>Source Ad Campaign:</span>
                      <span className="text-slate-700">{selectedLead.campaignName}</span>
                    </div>
                    {selectedLead.formName && (
                      <div className="flex justify-between items-center border-t border-slate-200 pt-2.5">
                        <span>Lead Form Name:</span>
                        <span className="text-slate-700 truncate max-w-[180px]">{selectedLead.formName}</span>
                      </div>
                    )}
                    {selectedLead.adName && (
                      <div className="flex justify-between items-center border-t border-slate-200 pt-2.5">
                        <span>Creative / Ad ID:</span>
                        <span className="text-slate-700 truncate max-w-[180px]">{selectedLead.adName}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center border-t border-slate-200 pt-2.5">
                      <span>Ingestion Timestamp:</span>
                      <span className="text-slate-700 font-mono">
                        {new Date(selectedLead.createdAt).toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Log history / Activity */}
                <div className="space-y-4 border-t border-slate-200 pt-6">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                    Consultant logs ({selectedLead.notes.length})
                  </h4>

                  <div className="relative pl-4 border-l border-slate-200 ml-2 space-y-5">
                    {selectedLead.notes.map((note) => (
                      <div key={note.id} className="relative text-xs">
                        <span className="absolute -left-[21px] top-0.5 w-2.5 h-2.5 rounded-full bg-indigo-600 border-2 border-white ring-4 ring-indigo-50" />
                        <div className="font-bold text-slate-700">{note.author}</div>
                        <div className="text-[9px] text-slate-450 mt-0.5">
                          {new Date(note.createdAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </div>
                        <p className="text-slate-600 mt-1.5 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed font-semibold">
                          {note.text}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Add note text field */}
                  <form onSubmit={handleAddNote} className="space-y-2 pt-2">
                    <textarea
                      placeholder="Add an internal log note or customer follow-up note..."
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 text-xs text-slate-700 h-20 resize-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!newNoteText.trim()}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-4 rounded-lg text-xs transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        Add Log
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Create Lead Modal */}
      <AnimatePresence>
        {isAddLeadModalOpen && (
          <>
            {/* Backdrop overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddLeadModalOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            >
              {/* Modal Card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl shadow-xl border border-slate-100 max-w-lg w-full overflow-hidden flex flex-col"
              >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm">Create New Lead</h3>
                    <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                      Manually add a prospective buyer to the CRM records.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsAddLeadModalOpen(false)}
                    className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newLeadForm.name.trim() || !newLeadForm.phone.trim()) {
                      triggerToast("Error: Name and Phone are required!");
                      return;
                    }

                    // Create lead structure
                    const newId = `LD-${Math.floor(10000 + Math.random() * 90000)}`;
                    const finalEmail = newLeadForm.email.trim() || `${newLeadForm.name.trim().toLowerCase().replace(/\s+/g, ".")}@gmail.com`;
                    const newLead: Lead = {
                      id: newId,
                      name: newLeadForm.name.trim(),
                      email: finalEmail,
                      phone: newLeadForm.phone.trim(),
                      location: newLeadForm.location.trim() || "Mumbai",
                      createdAt: new Date().toISOString(),
                      platform: (newLeadForm.source === "Facebook") 
                        ? "Facebook Ad" 
                        : newLeadForm.source === "Instagram" 
                        ? "Instagram Ad" 
                        : (newLeadForm.source === "Growmore Website" || newLeadForm.source === "Paramount Website") 
                        ? "Website" 
                        : "Organic",
                      campaignName: `${newLeadForm.propertyInterest.trim() || "General"} Campaign`,
                      propertyInterest: newLeadForm.propertyInterest.trim() || "General Enquiry",
                      status: "Attempted",
                      requirements: newLeadForm.requirements.trim() || "Manual ingestion via agent console.",
                      source: newLeadForm.source,
                      notes: [
                        {
                          id: `note-${Date.now()}`,
                          text: `Lead manually ingested via Agent Console. Source: ${newLeadForm.source}.`,
                          createdAt: new Date().toISOString(),
                          author: staffId ? `Regional Head (${staffId})` : "Sandeep Sharma"
                        }
                      ],
                      assignedTo: (newLeadForm.assignedTo as any) || undefined
                    };

                    // Save lead
                    if (isFirebaseConfigured && db) {
                      try {
                        await setDoc(doc(db, "leads", newLead.id), newLead);
                      } catch (err) {
                        console.error("Firestore manual lead insert error:", err);
                        triggerToast("Error: Failed to save to database");
                        return;
                      }
                    } else {
                      setLeads((prev) => [newLead, ...prev]);
                    }

                    setIsAddLeadModalOpen(false);
                    triggerToast(`Successfully created lead: ${newLead.name}`);
                  }}
                  className="p-6 space-y-4 overflow-y-auto max-h-[75vh]"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Name */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Client Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newLeadForm.name}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, name: e.target.value })}
                        placeholder="e.g. Rahul Verma"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all"
                      />
                    </div>

                    {/* Phone */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={newLeadForm.phone}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, phone: e.target.value })}
                        placeholder="e.g. +91 98765 43210"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Email */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={newLeadForm.email}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, email: e.target.value })}
                        placeholder="e.g. rahul@example.com"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all"
                      />
                    </div>

                    {/* Location */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Client Location
                      </label>
                      <input
                        type="text"
                        value={newLeadForm.location}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, location: e.target.value })}
                        placeholder="e.g. Mumbai, Virar"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Property Interest */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Property / Project Interest
                      </label>
                      <input
                        type="text"
                        value={newLeadForm.propertyInterest}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, propertyInterest: e.target.value })}
                        placeholder="e.g. AV Smart City"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all"
                      />
                    </div>

                    {/* Source Dropdown */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Lead Source *
                      </label>
                      <select
                        value={newLeadForm.source}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, source: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all font-semibold"
                      >
                        {SOURCE_OPTIONS.map((src) => (
                          <option key={src} value={src}>
                            {src}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Branch Assignment */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Branch Office Route
                      </label>
                      <select
                        disabled={!!staffId}
                        value={newLeadForm.assignedTo}
                        onChange={(e) => setNewLeadForm({ ...newLeadForm, assignedTo: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 transition-all font-semibold disabled:opacity-75"
                      >
                        <option value="">Unassigned</option>
                        <option value="boisar">Boisar Office</option>
                        <option value="saphale">Saphale Office</option>
                        <option value="palghar">Palghar Office</option>
                        <option value="virar">Virar Office</option>
                      </select>
                    </div>

                    {/* Quick Mock Filler Helper */}
                    <div className="flex items-end pb-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          const randIdx = Math.floor(Math.random() * MOCK_NAMES.length);
                          const randLoc = MOCK_LOCATIONS[Math.floor(Math.random() * MOCK_LOCATIONS.length)];
                          const randProp = MOCK_PROPERTIES[Math.floor(Math.random() * MOCK_PROPERTIES.length)].split(" (")[0];
                          const randReq = MOCK_REQUIREMENTS[Math.floor(Math.random() * MOCK_REQUIREMENTS.length)];
                          const randSrc = SOURCE_OPTIONS[Math.floor(Math.random() * SOURCE_OPTIONS.length)];
                          const randBranch = staffId ? newLeadForm.assignedTo : ["boisar", "saphale", "palghar", "virar", ""][Math.floor(Math.random() * 5)];
                          setNewLeadForm({
                            name: MOCK_NAMES[randIdx],
                            email: MOCK_EMAILS[randIdx],
                            phone: MOCK_PHONES[randIdx],
                            location: randLoc,
                            propertyInterest: randProp,
                            requirements: randReq,
                            source: randSrc,
                            assignedTo: randBranch
                          });
                        }}
                        className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-800 font-bold rounded-xl text-[10px] tracking-wider uppercase transition-all border border-slate-200 cursor-pointer"
                      >
                        ⚡ Auto-Fill Mock Data
                      </button>
                    </div>
                  </div>

                  {/* Requirements */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Client Requirements / Notes
                    </label>
                    <textarea
                      value={newLeadForm.requirements}
                      onChange={(e) => setNewLeadForm({ ...newLeadForm, requirements: e.target.value })}
                      placeholder="Specify size, budget, timeframes, or specific requests..."
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-xs text-slate-700 h-20 resize-none transition-all"
                    />
                  </div>

                  {/* Submit Button */}
                  <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsAddLeadModalOpen(false)}
                      className="px-5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs transition-colors shadow-sm shadow-indigo-500/10 cursor-pointer"
                    >
                      Save Lead
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Advanced Filter Drawer */}
      <AnimatePresence>
        {isFilterDrawerOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFilterDrawerOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full max-w-xl bg-white shadow-2xl z-50 flex flex-col border-l border-slate-100 font-sans"
            >
              {/* Header */}
              <div className="p-5 border-b border-slate-100 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-650">
                    <Filter className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm">Filter All Leads By</h3>
                    <p className="text-[10px] text-slate-400">Refine lead search results</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsFilterDrawerOpen(false)}
                  className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/60 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Two Column Layout Body */}
              <div className="flex-1 flex min-h-0">
                {/* Left Panel - Categories */}
                <div className="w-2/5 bg-slate-50 border-r border-slate-100 overflow-y-auto">
                  {[
                    "Date Range",
                    "Sort By",
                    "Project",
                    "Project Unit",
                    "Touched Leads",
                    "Pipeline Stage",
                    "Stage Change Reason",
                    "Campaign",
                    "Source",
                    "Sub Source",
                    "Medium Type",
                    "Medium Value",
                    "Country"
                  ].map((category) => {
                    const isSelected = activeFilterCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => setActiveFilterCategory(category)}
                        className={`w-full text-left px-5 py-3.5 text-xs font-bold transition-all border-l-4 ${
                          isSelected
                            ? "bg-white text-indigo-600 border-indigo-650"
                            : "text-slate-500 border-transparent hover:bg-slate-100"
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                {/* Right Panel - Options */}
                <div className="w-3/5 p-6 overflow-y-auto space-y-4">
                  {activeFilterCategory === "Date Range" && (
                    <div className="space-y-4">
                      <div className="space-y-1">
                        {[
                          { label: "Today", value: "today" },
                          { label: "Yesterday", value: "yesterday" },
                          { label: "Last 7 Days", value: "7days" },
                          { label: "Last 30 Days", value: "30days" },
                          { label: "This Month", value: "this_month" },
                          { label: "Last Month", value: "last_month" },
                          { label: "Last 6 Months", value: "6months" }
                        ].map((range) => (
                          <button
                            key={range.value}
                            type="button"
                            onClick={() => {
                              const start = new Date();
                              const end = new Date();
                              if (range.value === "today") {
                                start.setHours(0,0,0,0);
                              } else if (range.value === "yesterday") {
                                start.setDate(start.getDate() - 1);
                                start.setHours(0,0,0,0);
                                end.setDate(end.getDate() - 1);
                                end.setHours(23,59,59,999);
                              } else if (range.value === "7days") {
                                start.setDate(start.getDate() - 7);
                              } else if (range.value === "30days") {
                                start.setDate(start.getDate() - 30);
                              } else if (range.value === "this_month") {
                                start.setDate(1);
                              } else if (range.value === "last_month") {
                                start.setMonth(start.getMonth() - 1);
                                start.setDate(1);
                                end.setDate(0);
                              } else if (range.value === "6months") {
                                start.setMonth(start.getMonth() - 6);
                              }
                              setFilterDateStart(start.toISOString().split("T")[0]);
                              setFilterDateEnd(end.toISOString().split("T")[0]);
                            }}
                            className="w-full text-left py-2.5 px-3 hover:bg-slate-50 text-xs font-semibold rounded-lg text-slate-700 hover:text-indigo-650 flex items-center justify-between"
                          >
                            <span>{range.label}</span>
                          </button>
                        ))}
                      </div>

                      <div className="border-t border-slate-100 pt-4 space-y-3">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Custom Range</span>
                        <div>
                          <span className="text-[9px] text-slate-400 font-semibold mb-1 block">From</span>
                          <input
                            type="date"
                            value={filterDateStart}
                            onChange={(e) => setFilterDateStart(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs focus:border-indigo-500 focus:bg-white text-slate-700"
                          />
                        </div>
                        <div>
                          <span className="text-[9px] text-slate-400 font-semibold mb-1 block">To</span>
                          <input
                            type="date"
                            value={filterDateEnd}
                            onChange={(e) => setFilterDateEnd(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs focus:border-indigo-500 focus:bg-white text-slate-700"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {activeFilterCategory === "Sort By" && (
                    <div className="space-y-2">
                      {[
                        "Newest",
                        "Oldest",
                        "Highest Score",
                        "Lowest Score",
                        "Name A-Z"
                      ].map((opt) => (
                        <label key={opt} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="sortby"
                            checked={filterSortBy === opt}
                            onChange={() => setFilterSortBy(opt)}
                            className="accent-indigo-600"
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Project" && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="project"
                          checked={filterProjectName === ""}
                          onChange={() => setFilterProjectName("")}
                          className="accent-indigo-600"
                        />
                        All Projects
                      </label>
                      {uniqueProjects.map((p) => (
                        <label key={p} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="project"
                            checked={filterProjectName === p}
                            onChange={() => setFilterProjectName(p)}
                            className="accent-indigo-600"
                          />
                          {p}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Project Unit" && (
                    <div className="space-y-2.5">
                      <span className="text-[10px] text-slate-450 font-bold block mb-1">Search specific unit code</span>
                      <input
                        type="text"
                        placeholder="e.g. Flat 102, Villa 8"
                        value={filterProjectUnit}
                        onChange={(e) => setFilterProjectUnit(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs focus:border-indigo-500 focus:bg-white text-slate-700 font-medium"
                      />
                    </div>
                  )}

                  {activeFilterCategory === "Touched Leads" && (
                    <div className="space-y-2">
                      {[
                        { label: "All Leads", value: "All" },
                        { label: "Touched (With Notes)", value: "Touched" },
                        { label: "Untouched (No Notes)", value: "Untouched" }
                      ].map((opt) => (
                        <label key={opt.value} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="touched"
                            checked={filterTouchedLeads === opt.value}
                            onChange={() => setFilterTouchedLeads(opt.value)}
                            className="accent-indigo-600"
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Pipeline Stage" && (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      <label className="flex items-center gap-3 p-2 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="stage"
                          checked={filterPipelineStage === ""}
                          onChange={() => setFilterPipelineStage("")}
                          className="accent-indigo-600"
                        />
                        All Stages
                      </label>
                      {[
                        "New", "Attempted", "In Progress", "Details Sent", "Interested", "Visit Scheduled", "Post Visit", "Negotiation", "Documentation", "Deal Closed", "Not Interested", "Dead / No Response", "Re-Nurture", "Duplicates"
                      ].map((stage) => (
                        <label key={stage} className="flex items-center gap-3 p-2 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="stage"
                            checked={filterPipelineStage === stage}
                            onChange={() => setFilterPipelineStage(stage)}
                            className="accent-indigo-600"
                          />
                          {stage}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Stage Change Reason" && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="changereason"
                          checked={filterStageChangeReason === ""}
                          onChange={() => setFilterStageChangeReason("")}
                          className="accent-indigo-600"
                        />
                        Any Reason
                      </label>
                      {[
                        "Price too high", "Location issues", "Bought elsewhere", "No response", "Delayed plan", "Budget constraints"
                      ].map((reason) => (
                        <label key={reason} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="changereason"
                            checked={filterStageChangeReason === reason}
                            onChange={() => setFilterStageChangeReason(reason)}
                            className="accent-indigo-600"
                          />
                          {reason}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Campaign" && (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="campaign"
                          checked={filterCampaign === ""}
                          onChange={() => setFilterCampaign("")}
                          className="accent-indigo-600"
                        />
                        All Campaigns
                      </label>
                      {uniqueCampaigns.map((c) => (
                        <label key={c} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="campaign"
                            checked={filterCampaign === c}
                            onChange={() => setFilterCampaign(c)}
                            className="accent-indigo-600"
                          />
                          {c}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Source" && (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="source"
                          checked={sourceFilter === ""}
                          onChange={() => setSourceFilter("")}
                          className="accent-indigo-600"
                        />
                        All Sources
                      </label>
                      {SOURCE_OPTIONS.map((src) => (
                        <label key={src} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="source"
                            checked={sourceFilter === src}
                            onChange={() => setSourceFilter(src)}
                            className="accent-indigo-600"
                          />
                          {src}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Sub Source" && (
                    <div className="space-y-2">
                      <span className="text-[10px] text-slate-450 font-bold block mb-1">Enter sub-source keyword</span>
                      <input
                        type="text"
                        placeholder="e.g. Meta Lead Gen, Direct Walk-in"
                        value={filterSubSource}
                        onChange={(e) => setFilterSubSource(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-xs focus:border-indigo-500 focus:bg-white text-slate-700 font-medium"
                      />
                    </div>
                  )}

                  {activeFilterCategory === "Medium Type" && (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="mediumtype"
                          checked={filterMediumType === ""}
                          onChange={() => setFilterMediumType("")}
                          className="accent-indigo-600"
                        />
                        All Medium Types
                      </label>
                      {uniqueMediumTypes.map((m) => (
                        <label key={m} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="mediumtype"
                            checked={filterMediumType === m}
                            onChange={() => setFilterMediumType(m)}
                            className="accent-indigo-600"
                          />
                          {m}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Medium Value" && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="mediumval"
                          checked={filterMediumValue === ""}
                          onChange={() => setFilterMediumValue("")}
                          className="accent-indigo-600"
                        />
                        Any Value
                      </label>
                      {["High Value", "Standard Value", "Low Value"].map((val) => (
                        <label key={val} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="mediumval"
                            checked={filterMediumValue === val}
                            onChange={() => setFilterMediumValue(val)}
                            className="accent-indigo-600"
                          />
                          {val}
                        </label>
                      ))}
                    </div>
                  )}

                  {activeFilterCategory === "Country" && (
                    <div className="space-y-2">
                      <label className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                        <input
                          type="radio"
                          name="country"
                          checked={filterCountry === ""}
                          onChange={() => setFilterCountry("")}
                          className="accent-indigo-600"
                        />
                        All Countries
                      </label>
                      {[
                        { label: "India (Domestic)", value: "India" },
                        { label: "NRI / International", value: "NRI" }
                      ].map((opt) => (
                        <label key={opt.value} className="flex items-center gap-3 p-3 bg-slate-50 hover:bg-slate-100/70 border border-slate-150/70 rounded-xl cursor-pointer text-xs font-bold text-slate-700">
                          <input
                            type="radio"
                            name="country"
                            checked={filterCountry === opt.value}
                            onChange={() => setFilterCountry(opt.value)}
                            className="accent-indigo-600"
                          />
                          {opt.label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Footer */}
              <div className="p-5 border-t border-slate-100 bg-slate-50/50 flex gap-3 shrink-0">
                <button
                  onClick={() => {
                    setFilterDateStart("");
                    setFilterDateEnd("");
                    setFilterProjectName("");
                    setFilterProjectUnit("");
                    setFilterPipelineStage("");
                    setFilterLeadScoreMin(0);
                    setFilterLeadScoreMax(100);
                    setFilterCampaign("");
                    setFilterSubSource("");
                    setFilterMediumType("");
                    setFilterSortBy("Newest");
                    setFilterTouchedLeads("All");
                    setFilterStageChangeReason("");
                    setFilterMediumValue("");
                    setFilterCountry("");
                    triggerToast("Reset all filter variables");
                  }}
                  className="flex-1 py-2.5 text-xs font-bold text-slate-500 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all cursor-pointer text-center"
                >
                  Reset All
                </button>
                <button
                  onClick={() => {
                    setIsFilterDrawerOpen(false);
                    triggerToast(`Applied filters. Showing ${filteredLeads.length} leads.`);
                  }}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer text-center"
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Select Lead Properties Checklist Modal */}
      <AnimatePresence>
        {isColumnModalOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsColumnModalOpen(false)}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            >
              {/* Modal Card */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl shadow-2xl border border-slate-105 w-full max-w-md overflow-hidden flex flex-col font-sans"
              >
                {/* Header */}
                <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-650">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">Select Lead Properties</h3>
                      <p className="text-[10px] text-slate-400">Choose columns to show/hide in data grid</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setIsColumnModalOpen(false)}
                    className="w-8 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/60 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Checklist Content */}
                <div className="p-6 space-y-3 max-h-[360px] overflow-y-auto">
                  <div className="grid grid-cols-1 gap-2">
                    {ALL_COLUMNS.map((col) => {
                      const isChecked = visibleColumns.includes(col.id);
                      return (
                        <label
                          key={col.id}
                          className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                            isChecked
                              ? "bg-indigo-50/30 border-indigo-100 text-slate-800"
                              : "bg-white border-slate-150 hover:bg-slate-50/30 text-slate-500"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                if (isChecked) {
                                  // Must keep at least name column visible
                                  if (visibleColumns.length === 1 && visibleColumns[0] === col.id) {
                                    triggerToast("Cannot hide all columns!");
                                    return;
                                  }
                                  setVisibleColumns(visibleColumns.filter((id) => id !== col.id));
                                } else {
                                  setVisibleColumns([...visibleColumns, col.id]);
                                }
                              }}
                              className="accent-indigo-600 h-4 w-4 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
                            />
                            <span className="text-xs font-semibold">{col.label}</span>
                          </div>
                          {col.id.startsWith("leadScore") || col.id === "bhk" || col.id === "bathrooms" || col.id === "projectUnit" || col.id === "subSource" || col.id === "mediumType" ? (
                            <span className="text-[9px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                              Custom Attribute
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                              Core Info
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex gap-2.5 justify-end">
                  <button
                    onClick={() => {
                      setVisibleColumns(ALL_COLUMNS.map((col) => col.id));
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    onClick={() => {
                      setVisibleColumns(ALL_COLUMNS.filter((col) => col.defaultVisible).map((col) => col.id));
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-slate-500 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all cursor-pointer"
                  >
                    Default
                  </button>
                  <button
                    onClick={() => setIsColumnModalOpen(false)}
                    className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-md shadow-indigo-100 transition-all cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Floating success notifications */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 bg-[#e6f4f1] text-[#0d9488] py-3.5 px-6 rounded-2xl shadow-xl flex items-center gap-3 border border-[#ccfbf1]"
          >
            <CheckCircle className="w-5 h-5 text-teal-600 shrink-0" />
            <span className="text-xs font-bold tracking-wider uppercase">{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
