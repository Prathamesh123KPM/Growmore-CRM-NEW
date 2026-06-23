import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import { PROPERTIES } from "@/src/constants";
import PropertyCard from "./PropertyCard";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

export default function FeaturedProperties() {
  const navigate = useNavigate();
  return (
    <section id="properties" className="py-24 bg-muted/30">
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-6">
          <div className="max-w-2xl">
            <motion.span
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="text-primary font-bold uppercase tracking-widest text-sm"
            >
              Our Portfolio
            </motion.span>
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="text-4xl md:text-5xl font-bold mt-2 text-primary"
            >
              Featured <span className="italic">Projects</span>
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="text-muted-foreground mt-4 text-lg"
            >
              Explore our handpicked selection of premium residential projects in the most 
              sought-after locations across Palghar and Boisar.
            </motion.p>
          </div>
          <Button 
            onClick={() => navigate('/properties')}
            variant="outline" 
            className="rounded-full border-primary text-primary hover:bg-primary hover:text-white group"
          >
            View All Properties <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {PROPERTIES.slice(0, 4).map((property, index) => (
            <motion.div
              key={property.id}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="h-full"
            >
              <PropertyCard property={property} />
            </motion.div>
          ))}
        </div>
        
        <div className="mt-16 text-center lg:hidden">
          <Button 
            onClick={() => navigate('/properties')}
            variant="outline" 
            className="rounded-full border-primary text-primary hover:bg-primary hover:text-white group"
          >
            View All Properties <ArrowRight className="ml-2 w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Button>
        </div>
      </div>
    </section>
  );
}
