import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Phone, ArrowRight } from "lucide-react";
import { CONTACT_INFO } from "@/src/constants";

export default function CTA() {
  return (
    <section className="py-24 relative overflow-hidden">
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-primary/90 z-10" />
        <img
          src="https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=1920&auto=format&fit=crop"
          alt="Modern Building"
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="container mx-auto px-4 relative z-20 text-center text-white">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="max-w-4xl mx-auto"
        >
          <h2 className="text-4xl md:text-6xl font-bold mb-8 leading-tight">
            Ready to Find Your <br />
            <span className="text-white/90 italic">Perfect Property?</span>
          </h2>
          <p className="text-xl text-white/70 mb-12 max-w-2xl mx-auto">
            Whether you're looking for a new home, a smart investment, or selling your property, 
            we're here to guide you every step of the way.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-6">
            <Button className="rounded-full px-10 py-8 bg-white text-primary hover:bg-white/90 font-bold text-lg group">
              Get Free Consultation <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </Button>
            <Button 
              className="rounded-full px-10 py-8 bg-secondary text-white hover:bg-secondary/90 font-bold text-lg border-none"
              onClick={() => window.location.href = `tel:${CONTACT_INFO.phone}`}
            >
              <Phone className="mr-2 w-5 h-5" /> Call Now
            </Button>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
