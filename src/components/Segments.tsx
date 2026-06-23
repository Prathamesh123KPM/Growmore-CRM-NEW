import { motion } from "motion/react";
import { Building, Store, Map as MapIcon, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const segments = [
  {
    icon: Building,
    title: "Residential",
    description: "Premium 1, 2 & 3 BHK apartments and villas in prime locations.",
    image: "https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?q=80&w=800&auto=format&fit=crop",
    color: "bg-blue-500"
  },
  {
    icon: Store,
    title: "Commercial",
    description: "Strategic shop and office spaces for growing businesses.",
    image: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=800&auto=format&fit=crop",
    color: "bg-emerald-500"
  },
  {
    icon: MapIcon,
    title: "Plotting",
    description: "Legal and NA plots across Palghar for your future plans.",
    image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?q=80&w=800&auto=format&fit=crop",
    color: "bg-amber-500"
  }
];

export default function Segments() {
  return (
    <section className="py-24 bg-slate-50 overflow-hidden">
      <div className="container mx-auto px-4">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <motion.span
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-secondary font-bold uppercase tracking-widest text-sm"
          >
            Property Categories
          </motion.span>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mt-2 mb-6 text-primary"
          >
            Find Your <span className="text-secondary italic">Perfect</span> Investment
          </motion.h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {segments.map((segment, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="relative group h-[400px] rounded-3xl overflow-hidden shadow-xl"
            >
              <img
                src={segment.image}
                alt={segment.title}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-primary/90 via-primary/40 to-transparent" />
              
              <div className="absolute inset-0 p-8 flex flex-col justify-end items-start text-white">
                <div className={`w-12 h-12 ${segment.color} rounded-2xl flex items-center justify-center mb-4 shadow-lg`}>
                  <segment.icon className="w-6 h-6" />
                </div>
                <h3 className="text-2xl font-bold mb-2">{segment.title}</h3>
                <p className="text-white/80 mb-6 text-sm line-clamp-2">
                  {segment.description}
                </p>
                <Button variant="secondary" className="rounded-full group-hover:bg-secondary transition-colors">
                  Explore <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
