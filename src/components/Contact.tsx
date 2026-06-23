import { motion } from "motion/react";
import { Phone, Mail, MapPin, Send, MessageCircle } from "lucide-react";
import { CONTACT_INFO } from "@/src/constants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";

export default function Contact() {
  return (
    <section id="contact" className="pt-32 pb-24 md:pt-40 md:pb-32 bg-white relative overflow-hidden scroll-mt-20">
      <div className="container mx-auto px-4 relative z-10">
        <div className="flex flex-col lg:flex-row gap-16">
          {/* Left Side: Info & Form */}
          <div className="flex-[1.5] space-y-12">
            <div className="space-y-6">
              <motion.span
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                className="text-primary font-black uppercase tracking-[0.3em] text-xs"
              >
                Inquiry Hub
              </motion.span>
              <motion.h2
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-4xl md:text-6xl font-black text-primary tracking-tighter uppercase leading-tight"
              >
                Let's Discuss <br /> Your <span className="italic opacity-80">Next Move</span>
              </motion.h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="w-12 h-12 bg-primary/5 rounded-2xl flex items-center justify-center text-primary">
                  <Phone className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-primary uppercase tracking-tight">Call Expert</h3>
                <p className="text-slate-500 font-bold">{CONTACT_INFO.phone}</p>
              </div>
              <div className="space-y-4">
                <div className="w-12 h-12 bg-primary/5 rounded-2xl flex items-center justify-center text-primary">
                  <Mail className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-primary uppercase tracking-tight">Email Desk</h3>
                <p className="text-slate-500 font-bold text-sm truncate">{CONTACT_INFO.email}</p>
              </div>
            </div>

            <form className="space-y-6 bg-slate-50 p-8 md:p-12 rounded-[2.5rem] border border-slate-100">
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                  <Input placeholder="Enter your name" className="rounded-2xl border-slate-200 bg-white h-14 focus:border-primary transition-all shadow-sm" />
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Phone Number</label>
                  <Input placeholder="+91 Your Number" className="rounded-2xl border-slate-200 bg-white h-14 focus:border-primary transition-all shadow-sm" />
                </div>
              </div>
              <div className="space-y-3">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Message</label>
                  <Textarea placeholder="How can we help you?" className="rounded-2xl border-slate-200 bg-white min-h-[150px] focus:border-primary transition-all shadow-sm p-4" />
                </div>
              <Button className="w-full bg-primary hover:bg-primary/95 text-white font-black py-8 rounded-2xl shadow-xl shadow-primary/20 transition-all uppercase tracking-widest text-sm">
                <Send className="w-4 h-4 mr-2" /> Send Inquiry
              </Button>
            </form>
          </div>

          {/* Right Side: Office & Map */}
          <div className="flex-1 space-y-8">
            <div className="bg-primary text-white p-10 rounded-[2.5rem] shadow-2xl relative overflow-hidden group">
               <div className="relative z-10">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mb-8">
                  <MapPin className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-2xl font-black uppercase tracking-tight mb-4">Corporate Office</h3>
                <p className="text-white/70 leading-relaxed font-medium text-sm mb-8">
                  {CONTACT_INFO.address}
                </p>
                <div className="flex flex-col gap-4">
                  <div className="bg-white/10 p-4 rounded-2xl flex items-center gap-4">
                    <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white shrink-0">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-white/50 uppercase tracking-widest">WhatsApp Principal</p>
                      <p className="font-bold text-sm">{CONTACT_INFO.phone}</p>
                    </div>
                  </div>
                </div>
              </div>
              {/* Subtle background decoration */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />
            </div>

            {/* In-container Map */}
            <div className="h-[400px] w-full rounded-[2.5rem] overflow-hidden border border-slate-200 shadow-sm relative group">
              <iframe 
                src="https://maps.google.com/maps?q=Fia%20Impera%20Building%20No-2%2C%20Sundaram%20School%20Naka%2C%20Vajulsar%2C%20Palghar%2C%20Haranwali%2C%20Maharashtra%20401402&t=&z=15&ie=UTF8&iwloc=&output=embed" 
                className="w-full h-full border-0 grayscale group-hover:grayscale-0 transition-all duration-700" 
                allowFullScreen={true} 
                loading="lazy" 
              ></iframe>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
