import { motion } from "motion/react";
import { Home, TrendingUp, Users, PieChart } from "lucide-react";
import { SERVICES } from "@/src/constants";
import { Card, CardContent } from "@/components/ui/card";

const iconMap = {
  Home: Home,
  TrendingUp: TrendingUp,
  Users: Users,
  PieChart: PieChart,
};

export default function Services() {
  return (
    <section id="services" className="py-24 bg-primary text-white overflow-hidden relative">
      {/* Background Accents */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-secondary/10 rounded-full blur-3xl -mr-48 -mt-48" />
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-secondary/5 rounded-full blur-3xl -ml-48 -mb-48" />

      <div className="container mx-auto px-4 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <motion.span
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-white/60 font-bold uppercase tracking-widest text-sm"
          >
            Our Expertise
          </motion.span>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="text-4xl md:text-5xl font-bold mt-2 mb-6"
          >
            Comprehensive <span className="italic">Services</span>
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="text-white/70 text-lg"
          >
            We offer a wide range of real estate services tailored to meet the unique 
            needs of home buyers, sellers, and investors.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {SERVICES.map((service, index) => {
            const Icon = iconMap[service.icon as keyof typeof iconMap];
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
              >
                <Card className="bg-white/10 border-white/20 hover:bg-white/20 transition-all duration-300 group cursor-pointer h-full border">
                  <CardContent className="p-8 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-white/20 transition-colors duration-300">
                      <Icon className="w-8 h-8 text-white transition-colors duration-300" />
                    </div>
                    <h3 className="text-xl font-bold mb-4 text-white !opacity-100">{service.title}</h3>
                    <p className="text-white/80 leading-relaxed">
                      {service.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
