import { motion } from "motion/react";
import { Search, MapPin, Home, IndianRupee, Hammer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Hero() {
  return (
    <section id="home" className="relative min-h-screen flex items-center justify-center overflow-hidden py-24 md:py-0">
      {/* Background Image with Overlay */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-primary/60 z-10" />
        <img
          src="https://images.unsplash.com/photo-1582407947304-fd86f028f716?q=80&w=1920&auto=format&fit=crop"
          alt="Luxury Real Estate"
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="container mx-auto px-4 relative z-20 text-center text-white pt-20 md:pt-0">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          <span className="inline-block py-1 px-3 rounded-full bg-white/10 border border-white/20 text-white/90 text-sm font-semibold tracking-wider mb-6">
            Growmore India Housing Pvt. Ltd.
          </span>
          <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-bold mb-6 leading-tight">
            Find Your Perfect <span className="text-white/90 italic">Dream Home</span> <br className="hidden md:block" />
            <span className="md:inline block mt-2 md:mt-0">From Boisar To Naigaon</span>
          </h1>
          <p className="text-xl md:text-2xl text-white/80 mb-12 max-w-2xl mx-auto font-light">
            Trusted Real Estate Consultants for Buying, Selling & Investment.
            Your journey to a perfect home starts here.
          </p>
        </motion.div>

        {/* Floating Search Bar */}
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="max-w-5xl mx-auto"
        >
          <div className="bg-white p-4 md:p-2 rounded-2xl md:rounded-full shadow-2xl flex flex-col md:flex-row items-center gap-2">
            <div className="flex-1 w-full flex items-center px-4 gap-2 border-b md:border-b-0 md:border-r border-gray-100 py-2">
              <MapPin className="text-primary w-5 h-5" />
              <div className="flex flex-col items-start w-full">
                <span className="text-[10px] uppercase font-bold text-gray-400">Location</span>
                <Select defaultValue="Palghar">
                  <SelectTrigger className="border-none p-0 h-auto focus:ring-0 shadow-none text-primary font-medium">
                    <SelectValue placeholder="Select Location" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Boisar">Boisar</SelectItem>
                    <SelectItem value="Umroli">Umroli</SelectItem>
                    <SelectItem value="Palghar">Palghar</SelectItem>
                    <SelectItem value="Kelve Road">Kelve Road</SelectItem>
                    <SelectItem value="Saphale">Saphale</SelectItem>
                    <SelectItem value="Vaitarna">Vaitarna</SelectItem>
                    <SelectItem value="Virar">Virar</SelectItem>
                    <SelectItem value="Nalla Sopara">Nalla Sopara</SelectItem>
                    <SelectItem value="Vasai Road">Vasai Road</SelectItem>
                    <SelectItem value="Naigaon">Naigaon</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex-1 w-full flex items-center px-4 gap-2 border-b md:border-b-0 md:border-r border-gray-100 py-2">
              <Home className="text-primary w-5 h-5" />
              <div className="flex flex-col items-start w-full">
                <span className="text-[10px] uppercase font-bold text-gray-400">Property Type</span>
                <Select defaultValue="Apartment">
                  <SelectTrigger className="border-none p-0 h-auto focus:ring-0 shadow-none text-primary font-medium">
                    <SelectValue placeholder="Select Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Apartment">Apartment</SelectItem>
                    <SelectItem value="Villa">Villa</SelectItem>
                    <SelectItem value="Plot">Plot</SelectItem>
                    <SelectItem value="Commercial">Commercial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex-1 w-full flex items-center px-4 gap-2 border-b md:border-b-0 md:border-r border-gray-100 py-2">
              <IndianRupee className="text-primary w-5 h-5" />
              <div className="flex flex-col items-start w-full">
                <span className="text-[10px] uppercase font-bold text-gray-400">Budget</span>
                <Select defaultValue="20-30">
                  <SelectTrigger className="border-none p-0 h-auto focus:ring-0 shadow-none text-primary font-medium">
                    <SelectValue placeholder="Select Budget" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="20-30">₹20L - ₹30L</SelectItem>
                    <SelectItem value="30-40">₹30L - ₹40L</SelectItem>
                    <SelectItem value="40-50">₹40L - ₹50L</SelectItem>
                    <SelectItem value="50plus">Above ₹50L</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex-1 w-full flex items-center px-4 gap-2 py-2">
              <Hammer className="text-primary w-5 h-5" />
              <div className="flex flex-col items-start w-full">
                <span className="text-[10px] uppercase font-bold text-gray-400">Status</span>
                <Select defaultValue="All">
                  <SelectTrigger className="border-none p-0 h-auto focus:ring-0 shadow-none text-primary font-medium">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Status</SelectItem>
                    <SelectItem value="Ready to Move">Ready to Move</SelectItem>
                    <SelectItem value="Under Construction">Under Construction</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button 
              onClick={() => {
                const element = document.getElementById('properties');
                if (element) {
                  element.scrollIntoView({ behavior: 'smooth' });
                }
              }}
              className="w-full md:w-auto rounded-full px-8 py-6 bg-primary hover:bg-primary/90 text-white font-bold text-lg"
            >
              <Search className="w-5 h-5 mr-2" /> Search
            </Button>
          </div>
        </motion.div>

        <div className="mt-12 flex flex-wrap justify-center gap-8 text-white/60 text-sm uppercase tracking-widest font-bold">
          <div className="flex items-center gap-2">
            <span className="text-white text-2xl">10+</span> Years Experience
          </div>
          <div className="flex items-center gap-2">
            <span className="text-white text-2xl">2300+</span> Happy Families
          </div>
          <div className="flex items-center gap-2">
            <span className="text-white text-2xl">50+</span> Projects
          </div>
        </div>
      </div>

      {/* Scroll Indicator */}
      <motion.div
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="absolute bottom-10 left-1/2 -translate-x-1/2 z-20"
      >
        <div className="w-6 h-10 border-2 border-white/30 rounded-full flex justify-center p-1">
          <div className="w-1 h-2 bg-white/50 rounded-full" />
        </div>
      </motion.div>
    </section>
  );
}
