import { motion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function About() {
  const highlights = [
    "10+ Years of Industry Experience",
    "Expert in Palghar & Boisar Real Estate",
    "Personalized Property Solutions",
    "Transparent & Ethical Practices",
    "500+ Successful Transactions",
    "Wide Network of Developers"
  ];

  return (
    <section id="about" className="py-24 overflow-hidden">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            className="relative"
          >
            <div className="relative z-10 rounded-2xl overflow-hidden shadow-2xl">
              <img
                src="https://images.unsplash.com/photo-1560518883-ce09059eeffa?q=80&w=1000&auto=format&fit=crop"
                alt="About Growmore India"
                className="w-full h-auto"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="absolute -bottom-10 -right-10 w-64 h-64 bg-secondary/10 rounded-full -z-0 blur-3xl" />
            <div className="absolute -top-10 -left-10 w-48 h-48 bg-primary/5 rounded-full -z-0 blur-2xl" />
            
            <div className="absolute bottom-8 left-8 bg-white p-6 rounded-xl shadow-xl z-20 hidden md:block border-l-4 border-secondary">
              <div className="text-3xl font-bold text-primary">100%</div>
              <div className="text-sm text-muted-foreground font-medium">Customer Satisfaction</div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <span className="text-secondary font-bold uppercase tracking-widest text-sm">About Us</span>
            <h2 className="text-4xl md:text-5xl font-bold mt-2 mb-6 text-primary">
              Your Trusted <span className="text-secondary italic">Real Estate</span> Partner
            </h2>
            <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
              Growmore India Housing Pvt. Ltd. is a premier real estate consultancy based in Palghar. 
              We specialize in providing end-to-end property solutions, from finding your dream home 
              to strategic real estate investments.
            </p>
            <p className="text-lg text-muted-foreground mb-8 leading-relaxed">
              Our mission is to simplify the property buying process through transparency, 
              expert guidance, and a deep understanding of the local market dynamics in 
              Palghar, Boisar, and surrounding regions.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
              {highlights.map((item, index) => (
                <div key={index} className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-secondary" />
                  <span className="font-medium text-primary/80">{item}</span>
                </div>
              ))}
            </div>

            <Button className="rounded-full px-8 py-6 bg-primary hover:bg-primary/90 text-white">
              Learn More About Us
            </Button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
