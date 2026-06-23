import { useState, useEffect } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { motion, AnimatePresence } from "motion/react";
import {
  MessageCircle,
  MessageSquare,
  LayoutDashboard,
  Database,
  Building,
  Users,
  ArrowLeft,
  Menu,
  X,
  User,
  ShieldCheck,
  ChevronRight,
  ChevronDown,
  Calendar,
  Clock,
  CheckSquare,
  Smartphone,
  PhoneCall,
  Settings,
  HelpCircle,
  Briefcase
} from "lucide-react";
import { CONTACT_INFO } from "../constants";

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeAlertTask, setActiveAlertTask] = useState<any>(null);
  
  // Roster / Availability Status
  const [currentStatus, setCurrentStatus] = useState("Available");
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);

  // CRM routes detection
  const crmPaths = [
    "/boss",
    "/employee",
    "/leads",
    "/boisar",
    "/saphale",
    "/palghar",
    "/virar",
    "/user1",
    "/user2",
    "/user3",
    "/user4",
    "/user5",
    "/agenda",
    "/lead-to-booking-summary",
    "/custom-dashboard",
    "/bookings",
    "/whatsapp"
  ];
  
  const isCrmRoute = crmPaths.some((path) => location.pathname.startsWith(path));

  // Helper to determine if link is active
  const isActive = (path: string) => {
    return location.pathname === path;
  };

  // Background Scheduler for Agenda Tasks
  useEffect(() => {
    const interval = setInterval(() => {
      const savedTasks = localStorage.getItem("growmore_agenda_tasks");
      if (!savedTasks) return;

      try {
        const tasks = JSON.parse(savedTasks);
        const now = new Date();

        // Find a pending critical task whose scheduled time has arrived/passed and has not yet been alerted
        const dueTask = tasks.find((t: any) => {
          if (t.status !== "Pending" || !t.critical || t.alerted) return false;
          const taskTime = new Date(t.scheduledDateTime);
          return now.getTime() >= taskTime.getTime();
        });

        if (dueTask) {
          // Trigger the alert dialog modal
          setActiveAlertTask(dueTask);

          // Mark it as alerted in local storage so it won't keep prompting
          const updated = tasks.map((t: any) => {
            if (t.id === dueTask.id) {
              return { ...t, alerted: true };
            }
            return t;
          });
          localStorage.setItem("growmore_agenda_tasks", JSON.stringify(updated));
          // Notify TodaysAgenda page
          window.dispatchEvent(new CustomEvent("agenda-tasks-updated"));
        }
      } catch (err) {
        console.error("Error checking agenda tasks scheduler:", err);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const handleMakeCall = (task: any) => {
    const savedTasks = localStorage.getItem("growmore_agenda_tasks");
    if (savedTasks) {
      try {
        const tasks = JSON.parse(savedTasks);
        const updated = tasks.map((t: any) => {
          if (t.id === task.id) {
            return { ...t, status: "Completed" };
          }
          return t;
        });
        localStorage.setItem("growmore_agenda_tasks", JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("agenda-tasks-updated"));
      } catch (err) {
        console.error(err);
      }
    }
    setActiveAlertTask(null);
    alert(`Initiating follow-up phone call to ${task.clientName} (${task.clientPhone})...`);
  };

  const handleDismissAlert = (task: any) => {
    setActiveAlertTask(null);
  };

  // Status dot color selector
  const getStatusColor = (statusName: string) => {
    switch(statusName) {
      case "Available": return "bg-emerald-500";
      case "Busy": return "bg-rose-500";
      case "Away": return "bg-amber-500";
      case "Offline": return "bg-slate-400";
      default: return "bg-emerald-500";
    }
  };

  if (isCrmRoute) {
    return (
      <div className="min-h-screen flex bg-[#f8fafc] text-slate-800 antialiased overflow-hidden">
        
        {/* Mobile Header Bar */}
        <header className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-100 flex lg:hidden items-center justify-between px-4 z-30 shadow-sm shadow-slate-100/40">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">G</span>
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-sm text-slate-800 leading-tight">Growmore</span>
              <span className="text-[8px] uppercase tracking-widest text-slate-400">CRM Console</span>
            </div>
          </Link>
          <button
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200"
          >
            {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {/* Sidebar Navigation - Desktop Side, Slide-in on Mobile */}
        <aside
          className={`fixed lg:sticky top-0 bottom-0 left-0 z-40 w-64 md:w-72 bg-white border-r border-slate-100 flex flex-col h-screen transition-transform duration-300 lg:translate-x-0 ${
            mobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          
          {/* Sidebar User Profile Section at the Top */}
          <div className="px-6 py-6 border-b border-slate-100 flex flex-col gap-4 shrink-0 bg-slate-50/20">
            <div className="flex items-center justify-between">
              {/* User Identity Info */}
              <div className="flex items-center gap-3">
                {/* SJS Initials Circle Avatar */}
                <div className="w-10 h-10 rounded-full bg-sky-500 text-white flex items-center justify-center font-black text-sm shadow-xs border border-sky-400/20">
                  SJS
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs text-slate-800 truncate leading-tight">
                    Sandeep J Sharma
                  </span>
                  <span className="text-[10px] text-slate-400 truncate mt-0.5 font-medium">
                    growmoreindahousing@gmail.com
                  </span>
                  <Link to="/boss" className="text-[9px] text-indigo-600 font-bold hover:underline mt-1 block">
                    View Profile &gt;
                  </Link>
                </div>
              </div>
              
              <button
                onClick={() => setMobileSidebarOpen(false)}
                className="lg:hidden p-1 bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-655 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Availability Dropdown Pill Selector */}
            <div className="relative">
              <button
                onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                className="w-full flex items-center justify-between px-3 py-2 bg-white border border-slate-200 hover:border-slate-300 rounded-xl transition-all shadow-xs text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${getStatusColor(currentStatus)} shrink-0`} />
                  {currentStatus}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
              
              <AnimatePresence>
                {statusDropdownOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setStatusDropdownOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden"
                    >
                      {["Available", "Busy", "Away", "Offline"].map((sName) => (
                        <button
                          key={sName}
                          onClick={() => {
                            setCurrentStatus(sName);
                            setStatusDropdownOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 transition-colors text-xs font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
                        >
                          <span className={`w-2 h-2 rounded-full ${getStatusColor(sName)}`} />
                          {sName}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Sidebar Navigation Links */}
          <div className="flex-grow overflow-y-auto px-4 py-6 space-y-6">
            
            {/* Group 1: Dashboards */}
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 block mb-1">
                Dashboards
              </span>
              
              <Link
                to="/boss"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/boss")
                    ? "bg-indigo-50/70 text-indigo-650"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" />
                Default Dashboard
              </Link>

              <Link
                to="/lead-to-booking-summary"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/lead-to-booking-summary")
                    ? "bg-indigo-50/70 text-indigo-650"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <Calendar className="w-4 h-4 shrink-0" />
                Lead To Booking Summary
              </Link>

              <Link
                to="/custom-dashboard"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/custom-dashboard")
                    ? "bg-indigo-50/70 text-indigo-650"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <Settings className="w-4 h-4 shrink-0" />
                Custom Dashboard
              </Link>
            </div>

            {/* Group 2: Leads */}
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 block mb-1">
                Leads
              </span>

              <Link
                to="/leads"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/leads")
                    ? "bg-indigo-50/70 text-indigo-655"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <Database className="w-4 h-4 shrink-0" />
                Leads
              </Link>

              <Link
                to="/agenda"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/agenda")
                    ? "bg-indigo-50/70 text-indigo-655"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <CheckSquare className="w-4 h-4 shrink-0" />
                Tasks
              </Link>

            </div>

            {/* Group 3: Bookings */}
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 block mb-1">
                Bookings
              </span>

              <Link
                to="/bookings"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/bookings")
                    ? "bg-indigo-50/70 text-indigo-655"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <Briefcase className="w-4 h-4 shrink-0" />
                Bookings
              </Link>
            </div>

            {/* Group 4: WhatsApp */}
            <div className="space-y-1">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 px-3 block mb-1">
                WhatsApp
              </span>

              <Link
                to="/whatsapp"
                onClick={() => setMobileSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2 rounded-xl font-bold text-xs transition-all ${
                  isActive("/whatsapp")
                    ? "bg-indigo-50/70 text-indigo-655"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                WhatsApp
              </Link>
            </div>
            
          </div>

          {/* Sidebar Footer with Return to Website Button */}
          <div className="p-4 border-t border-slate-100 shrink-0 bg-slate-50/30">
            <Link
              to="/"
              onClick={() => setMobileSidebarOpen(false)}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-800 font-bold text-xs rounded-xl transition-all shadow-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Website
            </Link>
          </div>
        </aside>

        {/* Mobile Sidebar overlay */}
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs"
          />
        )}

        {/* Main Content Area */}
        <div className="flex-grow flex flex-col min-w-0 pt-16 lg:pt-0">
          <main className="flex-grow overflow-y-auto">
            <Outlet />
          </main>
        </div>

        {/* Critical Tasks Overlay Alert Trigger Dialog */}
        <AnimatePresence>
          {activeAlertTask && (
            <>
              <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4" />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
              >
                <div className="bg-white rounded-3xl border border-red-200 shadow-2xl w-full max-w-sm overflow-hidden flex flex-col pointer-events-auto p-6 space-y-4">
                  <div className="flex items-center gap-2.5 text-rose-600">
                    <Clock className="w-5 h-5 animate-pulse" />
                    <span className="text-[10px] font-bold uppercase tracking-widest">CRITICAL CRM ALARM</span>
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-850 text-base">Follow-up Call Due!</h3>
                    <p className="text-xs text-slate-400 mt-1">You have a scheduled followup call due now for client <b>{activeAlertTask.clientName}</b>.</p>
                  </div>
                  <div className="bg-slate-50 p-3.5 rounded-2xl text-xs space-y-1">
                    <p className="font-bold text-slate-800">{activeAlertTask.clientName}</p>
                    <p className="text-slate-400">{activeAlertTask.clientPhone}</p>
                    <p className="text-slate-500 font-medium mt-1">Project: {activeAlertTask.propertyInterest}</p>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleDismissAlert(activeAlertTask)}
                      className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      Remind Me Later
                    </button>
                    <button
                      onClick={() => handleMakeCall(activeAlertTask)}
                      className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-rose-100"
                    >
                      Call Now
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

      </div>
    );
  }

  // PUBLIC WEBSITE LAYOUT
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Navbar />
      <main className="flex-grow">
        <Outlet />
      </main>
      <Footer />

      {/* Floating WhatsApp Button */}
      <a
        href={`https://wa.me/${CONTACT_INFO.whatsapp}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-8 left-8 z-50 bg-[#25D366] text-white p-4 rounded-full shadow-2xl hover:scale-110 transition-transform duration-300 group"
      >
        <MessageCircle className="w-8 h-8" />
        <span className="absolute left-full ml-4 bg-white text-slate-850 px-4 py-2 rounded-lg text-sm font-bold shadow-xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap pointer-events-none border border-slate-100">
          Chat with us
        </span>
      </a>

      {/* Floating Boss Panel Shortcut */}
      <Link
        to="/boss"
        className="fixed bottom-8 right-8 z-50 bg-indigo-600 hover:bg-indigo-750 text-white px-5 py-3.5 rounded-full shadow-2xl hover:scale-105 active:scale-95 transition-all duration-300 flex items-center gap-2.5 font-bold text-xs uppercase tracking-wider shadow-indigo-500/10 group"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
        </span>
        <span>👑 Boss Panel</span>
      </Link>
    </div>
  );
}
