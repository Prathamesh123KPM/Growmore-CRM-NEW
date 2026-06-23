import { useState, useEffect } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Menu, X, Phone, Mail, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_INFO } from "@/src/constants";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";

export default function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isHome = location.pathname === "/";
  // The header is transparent only at the top of the Home page
  const showTransparent = isHome && !isScrolled;

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { name: "Home", path: "/" },
    { name: "Properties", path: "/properties" },
    { name: "About", path: "/about" },
    { name: "Services", path: "/services" },
    { name: "Contact", path: "/contact" },
    { name: "Leads", path: "/leads" },
    { name: "👑 Boss Panel", path: "/boss" },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        !showTransparent ? "bg-white shadow-md py-2" : "bg-transparent py-4"
      }`}
    >
      {/* Top Bar (Desktop Only) */}
      {showTransparent && (
        <div className="hidden lg:block border-b border-white/10 pb-2 mb-2">
          <div className="container mx-auto px-4 flex justify-between items-center text-xs text-white/80">
            <div className="flex gap-6">
              <span className="flex items-center gap-1">
                <Phone className="w-3 h-3 text-secondary" /> {CONTACT_INFO.phone}
              </span>
              <span className="flex items-center gap-1">
                <Mail className="w-3 h-3 text-secondary" /> {CONTACT_INFO.email}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <MapPin className="w-3 h-3 text-secondary" /> {CONTACT_INFO.address.split(',').slice(-2).join(',')}
            </div>
          </div>
        </div>
      )}

      <nav className="container mx-auto px-4 flex justify-between items-center">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-10 h-10 bg-secondary rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-xl">G</span>
          </div>
          <div className="flex flex-col">
            <span className={`font-serif font-bold text-lg leading-tight ${!showTransparent ? "text-primary" : "text-white"}`}>
              Growmore India
            </span>
            <span className={`text-[10px] uppercase tracking-widest ${!showTransparent ? "text-muted-foreground" : "text-white/70"}`}>
              Housing Pvt. Ltd.
            </span>
          </div>
        </Link>

        {/* Desktop Menu */}
        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.path}
              className={`text-sm font-medium transition-colors hover:text-secondary ${
                !showTransparent ? "text-primary" : "text-white"
              } ${location.pathname === link.path ? "text-secondary" : ""}`}
            >
              {link.name}
            </Link>
          ))}
          <Button onClick={() => navigate('/contact')} variant={!showTransparent ? "default" : "secondary"} size="sm" className="rounded-full">
            Enquire Now
          </Button>
        </div>

        {/* Mobile Menu */}
        <div className="md:hidden">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className={!showTransparent ? "text-primary" : "text-white"}>
                  <Menu className="w-6 h-6" />
                </Button>
              }
            />
            <SheetContent side="right" className="bg-primary text-white border-none">
              <div className="flex flex-col gap-8 mt-12">
                {navLinks.map((link) => (
                  <Link
                    key={link.name}
                    to={link.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`text-2xl font-serif hover:text-white/70 transition-colors ${
                      location.pathname === link.path ? "text-white/70" : ""
                    }`}
                  >
                    {link.name}
                  </Link>
                ))}
                <Button 
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    window.location.href = `tel:${CONTACT_INFO.phone}`;
                  }} 
                  className="w-full rounded-full mt-4 bg-secondary text-white hover:bg-secondary/90 font-bold"
                >
                  Call Now
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  );
}
