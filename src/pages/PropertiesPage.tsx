import { motion } from "motion/react";
import { Search, MapPin, Home, IndianRupee, Hammer } from "lucide-react";
import { useState, useMemo, useRef } from "react";
import { PROPERTIES } from "@/src/constants";
import PropertyCard from "../components/PropertyCard";

export default function PropertiesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [budget, setBudget] = useState("");
  const [status, setStatus] = useState("");
  const resultsRef = useRef<HTMLDivElement>(null);
  const [isSearching, setIsSearching] = useState(false);

  const handleSearch = () => {
    setIsSearching(true);
    // Mimic a network delay for a better interactive feel
    setTimeout(() => {
      setIsSearching(false);
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 400);
  };

  const filteredProperties = useMemo(() => {
    return PROPERTIES.filter((property) => {
      // 1. Search Query Filter (Location or Title)
      const matchesSearch = 
        property.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        property.title.toLowerCase().includes(searchQuery.toLowerCase());

      // 2. Property Type Filter
      let matchesType = true;
      if (propertyType === "apartment" || propertyType === "villa") {
        matchesType = property.bhk.toLowerCase().includes("bhk") || property.bhk.toLowerCase().includes("studio");
      } else if (propertyType === "commercial" || propertyType === "plot") {
        // Our mock data only has BHKs (residential) right now
        matchesType = false; 
      }

      // 3. Budget Filter
      let matchesBudget = true;
      if (budget) {
        // Extract numeric value from strings like "₹23.56 Lac onwards"
        const numMatch = property.price.match(/[\d.]+/);
        if (numMatch) {
          const priceVal = parseFloat(numMatch[0]);
          // Assuming priceVal is in Lacs
          if (budget === "20-30") {
            matchesBudget = priceVal >= 20 && priceVal <= 30;
          } else if (budget === "30-40") {
            matchesBudget = priceVal >= 30 && priceVal <= 40;
          } else if (budget === "40-50") {
            matchesBudget = priceVal >= 40 && priceVal <= 50;
          } else if (budget === "50plus") {
            matchesBudget = priceVal > 50;
          }
        }
      }
      
      // 4. Status Filter
      let matchesStatus = true;
      if (status) {
        matchesStatus = property.status === status;
      }

      return matchesSearch && matchesType && matchesBudget && matchesStatus;
    });
  }, [searchQuery, propertyType, budget, status]);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header Banner */}
      <div className="relative pt-32 pb-20 lg:pt-40 lg:pb-28 bg-primary overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=2000&auto=format&fit=crop"
            alt="Find your dream home"
            className="w-full h-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/80 to-transparent" />
        </div>
        
        <div className="container relative z-10 mx-auto px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-white/90 font-bold uppercase tracking-widest text-sm mb-4 block">
              Exclusive Listings
            </span>
            <h1 className="text-4xl md:text-6xl font-bold text-white mb-6">
              Find Your <span className="text-white/90 italic">Dream</span> Home
            </h1>
            <p className="text-lg text-white/80 max-w-2xl mx-auto">
              Browse our curated selection of premium properties across Palghar, Boisar, and beyond. 
              Your perfect space is just a few clicks away.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Modern Search/Filter Bar */}
      <div className="container mx-auto px-4 relative z-20 -mt-20 lg:-mt-24">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="bg-white/80 backdrop-blur-xl rounded-[2rem] shadow-2xl p-6 md:p-8 lg:p-10 border border-white/40"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
            <div className="relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Location</span>
              <div className="relative flex items-center bg-slate-50/80 rounded-2xl border border-slate-100 group-focus-within:border-primary group-focus-within:bg-white transition-all">
                <MapPin className="absolute left-4 w-5 h-5 text-primary" />
                <select 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl border-none outline-none appearance-none cursor-pointer bg-transparent font-medium"
                >
                  <option value="">All Locations</option>
                  <option value="Boisar">Boisar</option>
                  <option value="Umroli">Umroli</option>
                  <option value="Palghar">Palghar</option>
                  <option value="Kelve Road">Kelve Road</option>
                  <option value="Saphale">Saphale</option>
                  <option value="Vaitarna">Vaitarna</option>
                  <option value="Virar">Virar</option>
                  <option value="Nalla Sopara">Nalla Sopara</option>
                  <option value="Vasai Road">Vasai Road</option>
                  <option value="Naigaon">Naigaon</option>
                </select>
              </div>
            </div>
            
            <div className="relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Property Type</span>
              <div className="relative flex items-center bg-slate-50/80 rounded-2xl border border-slate-100 group-focus-within:border-primary group-focus-within:bg-white transition-all">
                <Home className="absolute left-4 w-5 h-5 text-primary" />
                <select 
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl border-none outline-none appearance-none cursor-pointer bg-transparent font-medium"
                >
                  <option value="">Any Type</option>
                  <option value="apartment">Apartment</option>
                  <option value="villa">Villa / House</option>
                  <option value="commercial">Commercial</option>
                  <option value="plot">Plot</option>
                </select>
              </div>
            </div>

            <div className="relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Budget</span>
              <div className="relative flex items-center bg-slate-50/80 rounded-2xl border border-slate-100 group-focus-within:border-primary group-focus-within:bg-white transition-all">
                <IndianRupee className="absolute left-4 w-5 h-5 text-primary" />
                <select 
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl border-none outline-none appearance-none cursor-pointer bg-transparent font-medium"
                >
                  <option value="">Any Budget</option>
                  <option value="20-30">₹20L - ₹30L</option>
                  <option value="30-40">₹30L - ₹40L</option>
                  <option value="40-50">₹40L - ₹50L</option>
                  <option value="50plus">Above ₹50L</option>
                </select>
              </div>
            </div>

            <div className="relative group">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">Status</span>
              <div className="relative flex items-center bg-slate-50/80 rounded-2xl border border-slate-100 group-focus-within:border-primary group-focus-within:bg-white transition-all">
                <Hammer className="absolute left-4 w-5 h-5 text-primary" />
                <select 
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 rounded-2xl border-none outline-none appearance-none cursor-pointer bg-transparent font-medium"
                >
                  <option value="">All Status</option>
                  <option value="Ready to Move">Ready To Move</option>
                  <option value="Under Construction">Under-Construction</option>
                </select>
              </div>
            </div>

            <div className="flex items-end">
              <button 
                className={`w-full bg-primary text-white font-black py-4 rounded-2xl shadow-xl shadow-primary/20 transition-all flex items-center justify-center gap-3 uppercase tracking-widest text-sm ${isSearching ? 'scale-95 opacity-80' : 'hover:bg-primary/95'}`}
                onClick={handleSearch}
                disabled={isSearching}
              >
                {isSearching ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                  >
                    <Search className="w-5 h-5" strokeWidth={3} />
                  </motion.div>
                ) : (
                  <Search className="w-5 h-5" strokeWidth={3} />
                )}
                {isSearching ? 'Searching...' : 'Search'}
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Results Header */}
      <div ref={resultsRef} className="pb-16 pt-24 lg:pt-32 container mx-auto px-4 scroll-mt-20">
        <div className="flex flex-col md:flex-row justify-between items-center mb-16 gap-8 text-center md:text-left">
          <div className="max-w-xl">
            <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase mb-4">
              Available <span className="text-secondary italic">Listings</span>
            </h2>
            <div className="h-1.5 w-24 bg-secondary rounded-full mx-auto md:ml-0" />
          </div>
          <div className="bg-white px-8 py-4 rounded-3xl shadow-lg border border-slate-100">
            <span className="text-slate-400 font-bold uppercase tracking-widest text-xs block mb-1">Found Properties</span>
            <span className="text-secondary text-3xl font-black italic tracking-tighter">{filteredProperties.length} Matches</span>
          </div>
        </div>

        {filteredProperties.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {filteredProperties.map((property, index) => (
              <motion.div
                key={property.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="h-full"
              >
                <PropertyCard property={property} />
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white rounded-2xl shadow-sm border border-slate-100">
            <Home className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h3 className="text-2xl font-bold text-primary mb-2">No Properties Found</h3>
            <p className="text-muted-foreground">Try adjusting your filters to see more results.</p>
            <button 
              onClick={() => {
                setSearchQuery("");
                setPropertyType("");
                setBudget("");
                setStatus("");
              }}
              className="mt-6 text-secondary font-semibold hover:underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
