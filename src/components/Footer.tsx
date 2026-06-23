import { CONTACT_INFO } from "@/src/constants";
import { Facebook, Instagram, Twitter, Linkedin, MapPin, Phone, Mail } from "lucide-react";
import { Link } from "react-router-dom";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-primary text-white pt-24 pb-12 border-t border-white/5">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-16">
          {/* Brand Column */}
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-secondary rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-xl">G</span>
              </div>
              <div className="flex flex-col">
                <span className="font-serif font-bold text-lg leading-tight">
                  Growmore India
                </span>
                <span className="text-[10px] uppercase tracking-widest text-white/70">
                  Housing Pvt. Ltd.
                </span>
              </div>
            </div>
            <p className="text-white/60 leading-relaxed">
              Leading real estate consultancy in Palghar, dedicated to helping families 
              find their perfect homes and investors find high-yield opportunities.
            </p>
            <div className="flex gap-4">
              <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-secondary transition-colors">
                <Facebook className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-secondary transition-colors">
                <Instagram className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-secondary transition-colors">
                <Twitter className="w-5 h-5" />
              </a>
              <a href="#" className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center hover:bg-secondary transition-colors">
                <Linkedin className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-xl font-bold mb-8 text-white/90">Quick Links</h3>
            <ul className="space-y-4 text-white/60">
              <li><Link to="/" className="hover:text-white/90 transition-colors">Home</Link></li>
              <li><Link to="/properties" className="hover:text-white/90 transition-colors">Featured Properties</Link></li>
              <li><Link to="/about" className="hover:text-white/90 transition-colors">About Us</Link></li>
              <li><Link to="/services" className="hover:text-white/90 transition-colors">Our Services</Link></li>
              <li><Link to="/contact" className="hover:text-white/90 transition-colors">Contact Us</Link></li>
              <li><Link to="/leads" className="hover:text-white/90 transition-colors">Leads Dashboard</Link></li>
            </ul>
          </div>

          {/* Services */}
          <div>
            <h3 className="text-xl font-bold mb-8 text-white/90">Our Services</h3>
            <ul className="space-y-4 text-white/60">
              <li><a href="#" className="hover:text-white/90 transition-colors">Buy Property</a></li>
              <li><a href="#" className="hover:text-white/90 transition-colors">Sell Property</a></li>
              <li><a href="#" className="hover:text-white/90 transition-colors">Real Estate Consultation</a></li>
              <li><a href="#" className="hover:text-white/90 transition-colors">Investment Guidance</a></li>
              <li><a href="#" className="hover:text-white/90 transition-colors">Property Valuation</a></li>
            </ul>
          </div>

          {/* Contact Info */}
          <div>
            <h3 className="text-xl font-bold mb-8 text-white/90">Contact Info</h3>
            <ul className="space-y-6 text-white/60">
              <li className="flex gap-4">
                <MapPin className="w-6 h-6 text-white/90 shrink-0" />
                <span className="text-sm leading-relaxed">{CONTACT_INFO.address}</span>
              </li>
              <li className="flex gap-4">
                <Phone className="w-6 h-6 text-white/90 shrink-0" />
                <span>{CONTACT_INFO.phone}</span>
              </li>
              <li className="flex gap-4">
                <Mail className="w-6 h-6 text-white/90 shrink-0" />
                <span>{CONTACT_INFO.email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-12 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-6 text-white/40 text-sm">
          <p>© {currentYear} Growmore India Housing Pvt. Ltd. All Rights Reserved.</p>
          <div className="flex gap-8">
            <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
