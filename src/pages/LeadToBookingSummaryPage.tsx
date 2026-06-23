import { useState, useMemo, useEffect } from "react";
import { motion } from "motion/react";
import { 
  TrendingUp, 
  Briefcase, 
  Calendar, 
  MapPin, 
  Users, 
  Building,
  CheckCircle,
  Clock,
  ArrowUpRight,
  TrendingDown,
  Award,
  ChevronRight,
  RefreshCw,
  Search,
  Filter
} from "lucide-react";
import { db, isFirebaseConfigured } from "../firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { Lead, INITIAL_LEADS } from "./LeadsPage";

export default function LeadToBookingSummaryPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedBranch, setSelectedBranch] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Sync leads from Firestore/localStorage
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      const unsubscribe = onSnapshot(collection(db, "leads"), (snapshot) => {
        const loadedLeads: Lead[] = [];
        snapshot.forEach((d) => {
          loadedLeads.push(d.data() as Lead);
        });
        setLeads(loadedLeads);
        setLoading(false);
      }, (error) => {
        console.error("Firestore loading error:", error);
        setLoading(false);
      });
      return () => unsubscribe();
    } else {
      const saved = localStorage.getItem("growmore_leads");
      if (saved) {
        const parsed = JSON.parse(saved) as Lead[];
        const realOnly = parsed.filter((l) => !l.id.startsWith("LD-") && /^\d+$/.test(l.id));
        if (realOnly.length !== parsed.length) {
          const finalInitial = realOnly.length > 0 ? realOnly : INITIAL_LEADS;
          localStorage.setItem("growmore_leads", JSON.stringify(finalInitial));
          setLeads(finalInitial);
        } else {
          setLeads(parsed);
        }
      } else {
        setLeads(INITIAL_LEADS);
        localStorage.setItem("growmore_leads", JSON.stringify(INITIAL_LEADS));
      }
      setLoading(false);
    }
  }, []);

  // Filter leads based on Branch & Search Query
  const filteredLeads = useMemo(() => {
    return leads.filter(lead => {
      const matchBranch = selectedBranch === "all" || lead.assignedTo === selectedBranch;
      const matchSearch = searchQuery === "" || 
        lead.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (lead.propertyInterest && lead.propertyInterest.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchBranch && matchSearch;
    });
  }, [leads, selectedBranch, searchQuery]);

  // Aggregate MTD Bookings by Sales & Projects
  const bookingsData = useMemo(() => {
    // A lead is booked if status is "Deal Closed"
    const bookedLeads = filteredLeads.filter(l => l.status === "Deal Closed");
    const groups: Record<string, {
      salesRepName: string;
      projectName: string;
      branch: string;
      totalBookings: number;
      totalBookingValue: number;
    }> = {};

    const staffNamesMap: Record<string, string> = {
      "boisar-staff1": "Amit Mishra",
      "boisar-staff2": "Sneha Patil",
      "boisar-staff3": "Vikas Dubey",
      "boisar-staff4": "Neha Sharma",
      "saphale-staff1": "Rajesh Kundra",
      "saphale-staff2": "Kiran Rane",
      "saphale-staff3": "Aarti Gupta",
      "saphale-staff4": "Piyush Jain",
      "palghar-staff1": "Siddharth Malhotra",
      "palghar-staff2": "Priya Nair",
      "palghar-staff3": "Ganesh Hegde",
      "palghar-staff4": "Divya Teja",
      "virar-staff1": "Rohan Mehra",
      "virar-staff2": "Anjali Deshmukh",
      "virar-staff3": "Sameer Joshi",
      "virar-staff4": "Pooja Sawant"
    };

    bookedLeads.forEach(lead => {
      const repId = lead.subAssignedTo || "Unassigned";
      const repName = staffNamesMap[repId] || (lead.assignedTo ? `${lead.assignedTo.toUpperCase()} Head` : "Unassigned Rep");
      const project = lead.propertyInterest || "General Inquiry";
      const branch = lead.assignedTo || "unassigned";
      
      const key = `${repId}-${project}`;
      
      // Assume a default booking value based on property size/type or mock values
      let estimatedValue = 2500000; // 25 Lakhs default
      if (lead.requirements.toLowerCase().includes("villa") || lead.requirements.toLowerCase().includes("3 bhk")) {
        estimatedValue = 4500000; // 45 Lakhs
      } else if (lead.requirements.toLowerCase().includes("commercial") || lead.requirements.toLowerCase().includes("50l")) {
        estimatedValue = 6000000; // 60 Lakhs
      } else if (lead.requirements.toLowerCase().includes("under 20") || lead.requirements.toLowerCase().includes("smart home")) {
        estimatedValue = 1800000; // 18 Lakhs
      }

      if (groups[key]) {
        groups[key].totalBookings += 1;
        groups[key].totalBookingValue += estimatedValue;
      } else {
        groups[key] = {
          salesRepName: repName,
          projectName: project,
          branch,
          totalBookings: 1,
          totalBookingValue: estimatedValue
        };
      }
    });

    return Object.values(groups).sort((a, b) => b.totalBookings - a.totalBookings);
  }, [filteredLeads]);

  // Aggregate MTD Site Visits by Sales & Projects
  const visitsData = useMemo(() => {
    // Generate site visits statistics based on leads status
    // Conducted = Post Visit, Negotiation, Deal Closed
    // Pending = Visit Scheduled
    // Scheduled = Interested, Details Sent (where follow-up exists)
    const groups: Record<string, {
      salesRepName: string;
      projectName: string;
      branch: string;
      conducted: number;
      pending: number;
      scheduled: number;
      total: number;
    }> = {};

    const staffNamesMap: Record<string, string> = {
      "boisar-staff1": "Amit Mishra",
      "boisar-staff2": "Sneha Patil",
      "boisar-staff3": "Vikas Dubey",
      "boisar-staff4": "Neha Sharma",
      "saphale-staff1": "Rajesh Kundra",
      "saphale-staff2": "Kiran Rane",
      "saphale-staff3": "Aarti Gupta",
      "saphale-staff4": "Piyush Jain",
      "palghar-staff1": "Siddharth Malhotra",
      "palghar-staff2": "Priya Nair",
      "palghar-staff3": "Ganesh Hegde",
      "palghar-staff4": "Divya Teja",
      "virar-staff1": "Rohan Mehra",
      "virar-staff2": "Anjali Deshmukh",
      "virar-staff3": "Sameer Joshi",
      "virar-staff4": "Pooja Sawant"
    };

    filteredLeads.forEach(lead => {
      const repId = lead.subAssignedTo || "Unassigned";
      const repName = staffNamesMap[repId] || (lead.assignedTo ? `${lead.assignedTo.toUpperCase()} Head` : "Unassigned Rep");
      const project = lead.propertyInterest || "General Inquiry";
      const branch = lead.assignedTo || "unassigned";
      const key = `${repId}-${project}`;

      let conducted = 0;
      let pending = 0;
      let scheduled = 0;

      if (["Post Visit", "Negotiation", "Deal Closed", "Documentation"].includes(lead.status)) {
        conducted = 1;
      } else if (lead.status === "Visit Scheduled") {
        pending = 1;
      } else if (["Interested", "Details Sent", "In Progress"].includes(lead.status)) {
        scheduled = 1;
      } else {
        return; // Ignore other states for visit metrics
      }

      if (groups[key]) {
        groups[key].conducted += conducted;
        groups[key].pending += pending;
        groups[key].scheduled += scheduled;
        groups[key].total += (conducted + pending + scheduled);
      } else {
        groups[key] = {
          salesRepName: repName,
          projectName: project,
          branch,
          conducted,
          pending,
          scheduled,
          total: conducted + pending + scheduled
        };
      }
    });

    return Object.values(groups).sort((a, b) => b.total - a.total);
  }, [filteredLeads]);

  // Aggregate Lead Stage Stats by Project
  const projectStatsData = useMemo(() => {
    const groups: Record<string, {
      projectName: string;
      branch: string;
      totalLeads: number;
      stages: {
        new: number;
        inProgress: number;
        interested: number;
        visitScheduled: number;
        negotiation: number;
        won: number;
        lost: number;
      }
    }> = {};

    filteredLeads.forEach(lead => {
      const project = lead.propertyInterest || "General Inquiry";
      const branch = lead.assignedTo || "unassigned";

      if (!groups[project]) {
        groups[project] = {
          projectName: project,
          branch,
          totalLeads: 0,
          stages: {
            new: 0,
            inProgress: 0,
            interested: 0,
            visitScheduled: 0,
            negotiation: 0,
            won: 0,
            lost: 0
          }
        };
      }

      groups[project].totalLeads += 1;
      
      if (lead.status === "New") groups[project].stages.new += 1;
      else if (["In Progress", "Attempted", "Details Sent"].includes(lead.status)) groups[project].stages.inProgress += 1;
      else if (lead.status === "Interested") groups[project].stages.interested += 1;
      else if (lead.status === "Visit Scheduled") groups[project].stages.visitScheduled += 1;
      else if (["Negotiation", "Documentation", "Post Visit"].includes(lead.status)) groups[project].stages.negotiation += 1;
      else if (lead.status === "Deal Closed") groups[project].stages.won += 1;
      else if (["Not Interested", "Dead / No Response"].includes(lead.status)) groups[project].stages.lost += 1;
    });

    return Object.values(groups).sort((a, b) => b.totalLeads - a.totalLeads);
  }, [filteredLeads]);

  // Format currency helper (Indian Numbering System)
  const formatINR = (val: number) => {
    if (val >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)} L`;
    }
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val);
  };

  // Branch statistics cards data
  const summaryCards = useMemo(() => {
    const booked = filteredLeads.filter(l => l.status === "Deal Closed");
    const totalVisits = filteredLeads.filter(l => ["Visit Scheduled", "Post Visit", "Negotiation", "Deal Closed"].includes(l.status)).length;
    
    let totalRevenue = 0;
    booked.forEach(l => {
      let val = 2500000;
      if (l.requirements.toLowerCase().includes("villa") || l.requirements.toLowerCase().includes("3 bhk")) val = 4500000;
      else if (l.requirements.toLowerCase().includes("commercial") || l.requirements.toLowerCase().includes("50l")) val = 6000000;
      else if (l.requirements.toLowerCase().includes("under 20") || l.requirements.toLowerCase().includes("smart home")) val = 1800000;
      totalRevenue += val;
    });

    return [
      {
        title: "MTD Booking Revenue",
        value: formatINR(totalRevenue),
        icon: TrendingUp,
        color: "text-emerald-600 bg-emerald-50 border-emerald-100",
        description: `${booked.length} Confirmed Bookings`
      },
      {
        title: "MTD Site Visits",
        value: totalVisits.toString(),
        icon: MapPin,
        color: "text-indigo-600 bg-indigo-50 border-indigo-100",
        description: `${filteredLeads.filter(l => l.status === "Visit Scheduled").length} Scheduled / Pending`
      },
      {
        title: "Active MTD Leads",
        value: filteredLeads.length.toString(),
        icon: Users,
        color: "text-amber-600 bg-amber-50 border-amber-100",
        description: `${filteredLeads.filter(l => l.status === "New").length} Unattempted Leads`
      }
    ];
  }, [filteredLeads]);

  return (
    <div className="min-h-screen bg-slate-50/50 pt-20 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header Block */}
        <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
          <div className="space-y-2 relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-violet-50 text-violet-750 rounded-full text-[10px] font-bold border border-violet-100 uppercase tracking-wider">
              <Calendar className="w-3.5 h-3.5" /> Month-To-Date Report
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">
              Lead To Booking Summary
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Performance analysis showing aggregated bookings, site visits, and project-wise lead interest ranking during the current month cycle.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 relative z-10 shrink-0">
            {/* Branch Filter dropdown */}
            <div className="flex items-center bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2">
              <Filter className="w-4 h-4 text-slate-400 mr-2" />
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
              >
                <option value="all">All Branches</option>
                <option value="boisar">Boisar</option>
                <option value="saphale">Saphale</option>
                <option value="palghar">Palghar</option>
                <option value="virar">Virar</option>
              </select>
            </div>
            
            <div className="flex items-center bg-white border border-slate-200 rounded-2xl px-3 py-2 shadow-xs">
              <Search className="w-4 h-4 text-slate-400 mr-2" />
              <input
                type="text"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent text-xs text-slate-700 outline-none w-36 sm:w-48 placeholder-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Dynamic Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {summaryCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between"
              >
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{card.title}</span>
                  <div className="text-2xl font-black text-slate-800 tracking-tight">{card.value}</div>
                  <span className="text-xs text-slate-400 font-semibold">{card.description}</span>
                </div>
                <div className={`p-4 rounded-2xl border ${card.color}`}>
                  <Icon className="w-6 h-6" />
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Dashboard Grid - Two columns for Bookings and Visits */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          
          {/* Table 1: MTD Bookings */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                  <Award className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm">MTD Bookings by Sales & Projects</h3>
                  <p className="text-[10px] text-slate-400">Total booked deals per sales representative and project</p>
                </div>
              </div>
            </div>

            <div className="flex-grow overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[9px] bg-slate-50/20">
                    <th className="py-4 px-6">Sales Rep</th>
                    <th className="py-4 px-6">Project Name</th>
                    <th className="py-4 px-6 text-center">Bookings</th>
                    <th className="py-4 px-6 text-right">Value (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400">Loading data...</td>
                    </tr>
                  ) : bookingsData.length > 0 ? (
                    bookingsData.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="py-4 px-6 font-bold flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {row.salesRepName}
                        </td>
                        <td className="py-4 px-6 font-medium text-slate-600">{row.projectName}</td>
                        <td className="py-4 px-6 text-center font-bold">
                          <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-[10px] font-extrabold">
                            {row.totalBookings}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-right font-black text-emerald-600">{formatINR(row.totalBookingValue)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400">No bookings recorded this month.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 2: MTD Visits */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
            <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
                  <MapPin className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-800 text-sm">MTD Visits by Sales & Projects</h3>
                  <p className="text-[10px] text-slate-400">Site visits conducted, pending, or scheduled breakdown</p>
                </div>
              </div>
            </div>

            <div className="flex-grow overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[9px] bg-slate-50/20">
                    <th className="py-4 px-6">Sales Rep & Project</th>
                    <th className="py-4 px-6 text-center">Visits Ratio</th>
                    <th className="py-4 px-6">Breakdown (C / P / S)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-slate-400">Loading data...</td>
                    </tr>
                  ) : visitsData.length > 0 ? (
                    visitsData.map((row, idx) => {
                      const total = row.conducted + row.pending + row.scheduled;
                      const condPct = total > 0 ? (row.conducted / total) * 100 : 0;
                      const pendPct = total > 0 ? (row.pending / total) * 100 : 0;
                      const schedPct = total > 0 ? (row.scheduled / total) * 100 : 0;

                      return (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-6">
                            <div className="font-bold">{row.salesRepName}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{row.projectName}</div>
                          </td>
                          <td className="py-3 px-6 w-48">
                            <div className="flex items-center gap-2">
                              {/* Progress bar ratio */}
                              <div className="flex-grow h-2 rounded-full bg-slate-100 overflow-hidden flex">
                                <div style={{ width: `${condPct}%` }} className="bg-emerald-500" title={`Conducted: ${row.conducted}`} />
                                <div style={{ width: `${pendPct}%` }} className="bg-amber-500" title={`Pending: ${row.pending}`} />
                                <div style={{ width: `${schedPct}%` }} className="bg-indigo-500" title={`Scheduled: ${row.scheduled}`} />
                              </div>
                              <span className="text-[10px] font-extrabold text-slate-500 font-mono shrink-0">{total}</span>
                            </div>
                          </td>
                          <td className="py-3 px-6">
                            <div className="flex gap-2">
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded text-[9px] font-bold">
                                {row.conducted} Cond
                              </span>
                              <span className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-100 rounded text-[9px] font-bold">
                                {row.pending} Pend
                              </span>
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded text-[9px] font-bold">
                                {row.scheduled} Sched
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-slate-400">No visits tracked this month.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

        {/* Table 3: Lead Stage Stats by Project */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
          <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-violet-50 text-violet-650 flex items-center justify-center border border-violet-100">
                <Building className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-800 text-sm">Lead Stage Stats by Project</h3>
                <p className="text-[10px] text-slate-400">Project ranking by lead interest volume and status funnel breakdown</p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[9px] bg-slate-50/20">
                  <th className="py-4 px-6 text-center w-16">Rank</th>
                  <th className="py-4 px-6">Project Name</th>
                  <th className="py-4 px-6 text-center">Total Volume</th>
                  <th className="py-4 px-6 text-center">New</th>
                  <th className="py-4 px-6 text-center">In Progress</th>
                  <th className="py-4 px-6 text-center">Interested</th>
                  <th className="py-4 px-6 text-center">Visit Sched</th>
                  <th className="py-4 px-6 text-center">Negotiating</th>
                  <th className="py-4 px-6 text-center">Won / Closed</th>
                  <th className="py-4 px-6 text-center">Lost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">Loading data...</td>
                  </tr>
                ) : projectStatsData.length > 0 ? (
                  projectStatsData.map((row, idx) => {
                    const isTopThree = idx < 3;
                    const rankBadgeClass = idx === 0 
                      ? "bg-amber-100 text-amber-800 border-amber-200" 
                      : idx === 1 
                      ? "bg-slate-100 text-slate-800 border-slate-200" 
                      : idx === 2
                      ? "bg-orange-100 text-orange-800 border-orange-200"
                      : "bg-slate-50 text-slate-500 border-slate-150";

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 px-6 text-center">
                          <span className={`w-6 h-6 rounded-full border inline-flex items-center justify-center text-[10px] font-black ${rankBadgeClass}`}>
                            {idx + 1}
                          </span>
                        </td>
                        <td className="py-4 px-6 font-bold text-slate-800 flex items-center gap-2">
                          <Building className="w-4 h-4 text-slate-400" />
                          {row.projectName}
                        </td>
                        <td className="py-4 px-6 text-center font-black">
                          <span className="px-2.5 py-1 bg-slate-900 text-white rounded-lg text-[10px] font-bold">
                            {row.totalLeads}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-center font-semibold text-slate-500">{row.stages.new}</td>
                        <td className="py-4 px-6 text-center font-semibold text-slate-500">{row.stages.inProgress}</td>
                        <td className="py-4 px-6 text-center font-semibold text-amber-600">{row.stages.interested}</td>
                        <td className="py-4 px-6 text-center font-semibold text-indigo-650">{row.stages.visitScheduled}</td>
                        <td className="py-4 px-6 text-center font-semibold text-rose-600">{row.stages.negotiation}</td>
                        <td className="py-4 px-6 text-center font-bold text-emerald-600">{row.stages.won}</td>
                        <td className="py-4 px-6 text-center font-semibold text-slate-400">{row.stages.lost}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-400">No projects data matches the filter.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
