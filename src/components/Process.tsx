import { motion } from "motion/react";
import { Search, Users, MapPin, Key } from "lucide-react";

const steps = [
  {
    icon: Search,
    title: "Browse Properties",
    description: "Explore our curated list of premium projects in Palghar and Boisar."
  },
  {
    icon: Users,
    title: "Expert Consultation",
    description: "Connect with our experts to discuss your needs and budget."
  },
  {
    icon: MapPin,
    title: "Site Tour",
    description: "Personalized visits to your shortlisted projects at your convenience."
  },
  {
    icon: Key,
    title: "Own Your Home",
    description: "Smooth documentation and final handover of your dream property."
  }
];

export default function Process() {
  return (
    <section className="py-24 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <motion.span
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-secondary font-bold uppercase tracking-widest text-sm"
          >
            How It Works
          </motion.span>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mt-2 mb-6 text-primary"
          >
            Your Journey to a <span className="text-secondary italic">New Home</span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="text-muted-foreground text-lg"
          >
            We've simplified the property buying process into four easy steps 
            to help you find and secure your perfect space.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 relative">
          {/* Connecting Line for Desktop */}
          <div className="absolute top-10 left-[12.5%] right-[12.5%] h-0 border-t-2 border-dashed border-slate-100 -translate-y-1/2 hidden lg:block z-0" />
          
          {steps.map((step, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="relative z-10 flex flex-col items-center text-center group"
            >
              <div className="w-20 h-20 bg-white border-2 border-slate-100 rounded-full flex items-center justify-center mb-6 group-hover:border-secondary group-hover:bg-secondary/5 transition-all duration-300 shadow-sm">
                <step.icon className="w-8 h-8 text-secondary" />
              </div>
              <h3 className="text-xl font-bold mb-3 text-primary">{step.title}</h3>
              <p className="text-muted-foreground leading-relaxed px-4">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
