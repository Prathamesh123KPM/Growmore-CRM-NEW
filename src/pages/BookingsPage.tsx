import { useState, useEffect, useMemo } from "react";
import { Award, Search, Filter, ShieldCheck, DollarSign, Calendar, RefreshCw } from "lucide-react";
import { db, isFirebaseConfigured } from "../firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { Lead, INITIAL_LEADS } from "./LeadsPage";

export default function BookingsPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("all");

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

  // Filter only closed/booked deals
  const bookings = useMemo(() => {
    const booked = leads.filter(l => l.status === "Deal Closed");
    return booked.filter(b => {
      const matchBranch = selectedBranch === "all" || b.assignedTo === selectedBranch;
      const matchSearch = searchQuery === "" || 
        b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.propertyInterest.toLowerCase().includes(searchQuery.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [leads, selectedBranch, searchQuery]);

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

  const getEstimatedValue = (requirements: string) => {
    const req = requirements.toLowerCase();
    if (req.includes("villa") || req.includes("3 bhk")) return 4500000;
    if (req.includes("commercial") || req.includes("50l")) return 6000000;
    if (req.includes("under 20") || req.includes("smart home")) return 1800000;
    return 2500000;
  };

  // Stats
  const totals = useMemo(() => {
    let revenue = 0;
    bookings.forEach(b => {
      revenue += getEstimatedValue(b.requirements);
    });
    return {
      count: bookings.length,
      revenue
    };
  }, [bookings]);

  // Format currency helper
  const formatINR = (val: number) => {
    if (val >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)} L`;
    }
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="min-h-screen bg-slate-50/50 pt-20 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Header Block */}
        <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              <Award className="w-6 h-6 text-emerald-500 animate-bounce" /> Confirmed Bookings
            </h1>
            <p className="text-xs text-slate-400">View detailed transactions, client info, and booking amounts for all closed leads.</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Filter className="w-3.5 h-3.5 text-slate-400 mr-2" />
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-transparent text-[11px] font-bold text-slate-700 outline-none cursor-pointer"
              >
                <option value="all">All Branches</option>
                <option value="boisar">Boisar</option>
                <option value="saphale">Saphale</option>
                <option value="palghar">Palghar</option>
                <option value="virar">Virar</option>
              </select>
            </div>
            
            <div className="flex items-center bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 mr-2" />
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent text-[11px] text-slate-700 outline-none w-32 placeholder-slate-400"
              />
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Booked Value</span>
              <div className="text-3xl font-black text-emerald-600 tracking-tight">{formatINR(totals.revenue)}</div>
              <span className="text-[10px] text-slate-400">Indian Lakhs/Crores Valuation</span>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <DollarSign className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Total Units Booked</span>
              <div className="text-3xl font-black text-slate-800 tracking-tight">{totals.count}</div>
              <span className="text-[10px] text-slate-400">Tokens/Bookings received</span>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 text-slate-700 border border-slate-200">
              <ShieldCheck className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Bookings List Table */}
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
            <span className="text-xs font-bold text-slate-850">Bookings Ledger</span>
            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded text-[9px] font-bold">
              {bookings.length} Records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[9px] bg-slate-50/20">
                  <th className="py-4 px-6">Client Profile</th>
                  <th className="py-4 px-6">Project / Unit</th>
                  <th className="py-4 px-6">Sales Representative</th>
                  <th className="py-4 px-6">Booking Date</th>
                  <th className="py-4 px-6 text-right">Booking Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">Loading bookings...</td>
                  </tr>
                ) : bookings.length > 0 ? (
                  bookings.map((booking, idx) => {
                    const repName = staffNamesMap[booking.subAssignedTo || ""] || (booking.assignedTo ? `${booking.assignedTo.toUpperCase()} Head` : "Unassigned");
                    const date = booking.createdAt ? new Date(booking.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";
                    const amount = getEstimatedValue(booking.requirements);

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4 px-6">
                          <div className="font-bold">{booking.name}</div>
                          <div className="text-[10px] text-slate-455 mt-0.5">{booking.phone}</div>
                        </td>
                        <td className="py-4 px-6">
                          <div className="font-semibold text-slate-700">{booking.propertyInterest}</div>
                          <div className="text-[9px] text-slate-400 mt-0.5">Unit: {booking.projectUnit || "TBD"} | BHK: {booking.bhk || "-"}</div>
                        </td>
                        <td className="py-4 px-6">
                          <div className="font-medium text-slate-600">{repName}</div>
                          <div className="text-[9px] text-slate-400 capitalize mt-0.5">{booking.assignedTo} Branch</div>
                        </td>
                        <td className="py-4 px-6 font-semibold text-slate-500">{date}</td>
                        <td className="py-4 px-6 text-right font-black text-emerald-600">{formatINR(amount)}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">No booking records found.</td>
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
