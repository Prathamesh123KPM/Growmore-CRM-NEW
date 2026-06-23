import { useParams, Link } from "react-router-dom";
import { motion } from "motion/react";
import { 
  MapPin, 
  Home as HomeIcon, 
  IndianRupee, 
  Maximize2, 
  CheckCircle2, 
  Phone, 
  Mail, 
  ArrowLeft,
  Calendar,
  ShieldCheck,
  Building2
} from "lucide-react";
import { PROPERTIES, CONTACT_INFO } from "@/src/constants";
import { Button } from "@/components/ui/button";

export default function PropertyDetail() {
  const { id } = useParams();
  const property = PROPERTIES.find((p) => p.id === Number(id));

  if (!property) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <h2 className="text-2xl font-bold text-primary mb-4">Property Not Found</h2>
        <Link to="/properties">
          <Button>Back to Properties</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero Section */}
      <div className="relative h-[60vh] md:h-[70vh] overflow-hidden">
        <img 
          src={property.image} 
          alt={property.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        <div className="absolute bottom-0 left-0 w-full p-6 md:p-12">
          <div className="container mx-auto">
            <Link 
              to="/properties" 
              className="inline-flex items-center text-white/80 hover:text-white mb-6 transition-colors group"
            >
              <ArrowLeft className="w-5 h-5 mr-2 group-hover:-translate-x-1 transition-transform" />
              Back to Listings
            </Link>
            <div className="flex flex-wrap gap-3 mb-4">
              <span className="bg-primary text-white px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest shadow-lg">
                {property.tag}
              </span>
              <span className="bg-white/20 backdrop-blur-md text-white px-4 py-1 rounded-full text-xs font-bold uppercase tracking-widest">
                {property.status}
              </span>
            </div>
            <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter uppercase mb-2">
              {property.title}
            </h1>
            <div className="flex items-center text-white/90 text-lg md:text-xl font-medium">
              <MapPin className="w-5 h-5 mr-2 text-white" />
              {property.location}
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-12">
            {/* Key Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center text-center group hover:border-primary transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                  <IndianRupee className="w-6 h-6" />
                </div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Price</span>
                <span className="text-primary font-black">{property.price.split(' ')[0]}</span>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center text-center group hover:border-primary transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                  <HomeIcon className="w-6 h-6" />
                </div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Type</span>
                <span className="text-primary font-black">{property.bhk}</span>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center text-center group hover:border-primary transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                  <Maximize2 className="w-6 h-6" />
                </div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Area</span>
                <span className="text-primary font-black">{property.area || "Contact Us"}</span>
              </div>
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center text-center group hover:border-primary transition-colors">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center mb-4 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <span className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Status</span>
                <span className="text-primary font-black">{property.status}</span>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-6">
              <h2 className="text-3xl font-black text-primary tracking-tighter uppercase flex items-center">
                About the <span className="italic ml-2">Project</span>
              </h2>
              <p className="text-lg text-slate-600 leading-relaxed font-medium">
                {property.description}
              </p>
            </div>

            {/* Amenities */}
            <div className="space-y-6">
              <h2 className="text-3xl font-black text-primary tracking-tighter uppercase">
                Modern <span className="italic">Amenities</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {property.amenities?.map((amenity, index) => (
                  <div key={index} className="flex items-center p-4 bg-white rounded-2xl border border-slate-100 group hover:border-primary transition-all">
                    <div className="w-10 h-10 bg-green-50 text-green-600 rounded-xl flex items-center justify-center mr-4 group-hover:bg-primary group-hover:text-white transition-all">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <span className="font-bold text-primary tracking-tight">{amenity}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Gallery Placeholder */}
            <div className="space-y-6">
              <h2 className="text-3xl font-black text-primary tracking-tighter uppercase">
                Project <span className="italic">Gallery</span>
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="aspect-square rounded-3xl overflow-hidden shadow-inner bg-slate-200">
                     <img 
                      src={`https://images.unsplash.com/photo-${1600000000000 + i * 10000000}?auto=format&fit=crop&w=800&q=80`} 
                      className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-500 cursor-pointer"
                      alt={`Gallery ${i}`}
                     />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar / Contact */}
          <div className="space-y-8">
            <div className="bg-primary text-white p-8 rounded-[2.5rem] shadow-2xl sticky top-24">
              <div className="flex items-center gap-4 mb-8">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center text-white">
                  <Building2 className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-xl font-black tracking-tight uppercase text-white">Interested?</h3>
                  <p className="text-white/60 text-xs font-bold uppercase tracking-widest">Inquire Now</p>
                </div>
              </div>

              <form className="space-y-4">
                <div className="space-y-1">
                  <input 
                    type="text" 
                    placeholder="Full Name" 
                    className="w-full bg-white/10 border-white/20 rounded-2xl px-5 py-4 text-white placeholder:text-white/40 focus:bg-white/20 transition-all outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <input 
                    type="tel" 
                    placeholder="Phone Number" 
                    className="w-full bg-white/10 border-white/20 rounded-2xl px-5 py-4 text-white placeholder:text-white/40 focus:bg-white/20 transition-all outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <input 
                    placeholder="Message" 
                    className="w-full bg-white/10 border-white/20 rounded-2xl px-5 py-4 text-white placeholder:text-white/40 focus:bg-white/20 transition-all outline-none resize-none"
                  />
                </div>
                <Button className="w-full bg-white text-primary hover:bg-white/90 font-black py-6 rounded-2xl shadow-xl shadow-black/20 transition-all uppercase tracking-widest text-sm mt-4">
                  Send Inquiry
                </Button>
              </form>

              <div className="mt-12 pt-8 border-t border-white/10 space-y-4">
                <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.2em] text-center mb-6">Or Contact Agent Directly</p>
                <div className="flex flex-col gap-3">
                  <a href={`tel:${CONTACT_INFO.phone}`} className="flex items-center justify-center gap-3 bg-white/10 hover:bg-white/20 py-4 rounded-2xl transition-all">
                    <Phone className="w-5 h-5 text-white" />
                    <span className="font-bold text-white">{CONTACT_INFO.phone}</span>
                  </a>
                  <a href={`mailto:${CONTACT_INFO.email}`} className="flex items-center justify-center gap-3 bg-white/10 hover:bg-white/20 py-4 rounded-2xl transition-all">
                    <Mail className="w-5 h-5 text-white" />
                    <span className="font-bold text-xs truncate text-white">{CONTACT_INFO.email}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
