import { motion } from "motion/react";
import { 
  ClipboardList, 
  Eye, 
  FileText, 
  Key, 
  ArrowRight, 
  Building2, 
  Landmark, 
  BadgeCheck, 
  TrendingUp,
  Search,
  Users2,
  PhoneCall
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

export default function ServicesPage() {
  const navigate = useNavigate();

  const detailedServices = [
    {
      title: "Buying Properties",
      description: "We help you find the perfect residential or commercial space in Palghar and Boisar. Our local expertise ensures you get the best deal in the most promising locations.",
      image: "https://images.unsplash.com/photo-1560518883-ce09059eeffa?q=80&w=1000&auto=format&fit=crop",
      features: ["Curated Listings", "Price Negotiation", "Legal Verification", "Home Loan Support"],
      icon: <Building2 className="w-6 h-6" />
    },
    {
      title: "Selling & Marketing",
      description: "Looking to sell? We provide comprehensive marketing strategies to ensure your property reaches the right buyers and fetches the maximum market value.",
      image: "https://images.unsplash.com/photo-1560520653-9e0e4c89eb11?q=80&w=1000&auto=format&fit=crop",
      features: ["Professional Photography", "Digital Marketing", "Buyer Screening", "Fast Closures"],
      icon: <TrendingUp className="w-6 h-6" />
    },
    {
      title: "Investment Consultancy",
      description: "Maximize your returns with our strategic investment advice. We identify high-yield opportunities in emerging suburban areas before they hit the peak.",
      image: "https://images.unsplash.com/photo-1454165833767-027ff168925d?q=80&w=1000&auto=format&fit=crop",
      features: ["ROI Analysis", "Market Trends", "Future Value Projection", "Risk Assessment"],
      icon: <Landmark className="w-6 h-6" />
    }
  ];

  const steps = [
    {
      icon: <ClipboardList className="w-8 h-8" />,
      title: "1. Consultation",
      description: "We start by deeply understanding your budget, requirements, and long-term property goals.",
    },
    {
      icon: <Eye className="w-8 h-8" />,
      title: "2. Property Viewing",
      description: "We curate a list of properties that match your criteria and schedule personalized tours.",
    },
    {
      icon: <FileText className="w-8 h-8" />,
      title: "3. Legal & Financial",
      description: "Our experts assist with negotiation, thorough legal checks, and home-loan processing.",
    },
    {
      icon: <Key className="w-8 h-8" />,
      title: "4. Handover",
      description: "We manage the final paperwork and registry, ensuring a hassle-free handover of keys.",
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Cinematic Hero */}
      <div className="relative h-[60vh] flex items-center justify-center overflow-hidden bg-primary pt-24">
        <div className="absolute inset-0 opacity-40">
          <img 
            src="https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=2000&auto=format&fit=crop" 
            className="w-full h-full object-cover"
            alt="Office background"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-primary/80 via-primary/40 to-white" />
        </div>
        
        <div className="container relative z-10 mx-auto px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-4xl mx-auto"
          >
            <span className="inline-block py-1 px-4 rounded-full bg-white/10 border border-white/20 text-white text-xs font-black uppercase tracking-[0.3em] mb-6">
              Growmore Expertise
            </span>
            <h1 className="text-5xl md:text-7xl font-black text-white tracking-tighter uppercase mb-6 leading-[0.9]">
              Property <br /> <span className="italic opacity-80">Solutions</span> Redefined
            </h1>
            <p className="text-xl text-white/70 max-w-2xl mx-auto font-medium">
              We provide world-class real estate services backed by deep local knowledge and a commitment to excellence.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Detailed Services Sections */}
      <section className="py-24">
        <div className="container mx-auto px-4">
          <div className="space-y-32">
            {detailedServices.map((service, index) => (
              <div key={index} className={`flex flex-col ${index % 2 === 1 ? 'lg:flex-row-reverse' : 'lg:flex-row'} gap-16 items-center`}>
                <div className="flex-1 space-y-8">
                  <div className="inline-flex items-center gap-3 text-primary">
                    <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                      {service.icon}
                    </div>
                    <span className="font-black uppercase tracking-widest text-sm">Services</span>
                  </div>
                  <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase leading-tight">
                    {service.title.split(' ')[0]} <br />
                    <span className="italic opacity-80">{service.title.split(' ').slice(1).join(' ')}</span>
                  </h2>
                  <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
                    {service.description}
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {service.features.map((feature, fIndex) => (
                      <li key={fIndex} className="flex items-center gap-3 text-primary font-bold">
                        <BadgeCheck className="w-5 h-5 opacity-40" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Button 
                    onClick={() => navigate('/contact')}
                    className="rounded-full bg-primary hover:bg-primary/95 text-white px-8 py-6 uppercase tracking-widest text-xs font-black"
                  >
                    Get Started <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                </div>
                <div className="flex-1 relative group w-full max-w-xl lg:max-w-none">
                  <div className="absolute -inset-4 bg-primary/5 rounded-[3rem] -rotate-2 group-hover:rotate-0 transition-transform duration-500" />
                  <div className="relative aspect-[4/3] rounded-[2.5rem] overflow-hidden shadow-2xl">
                    <img 
                      src={service.image} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      alt={service.title}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

       {/* Why Choose Us */}
       <section className="py-24 bg-slate-50">
        <div className="container mx-auto px-4">
          <div className="text-center max-w-3xl mx-auto mb-20">
            <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase mb-6">
              Why <span className="italic opacity-80">Choose Us</span>
            </h2>
            <p className="text-lg text-slate-600 font-medium italic">
              "Over 10 years of redefining the real estate experience in the Mumbai suburbs."
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-10 rounded-[2.5rem] shadow-sm border border-slate-100 hover:shadow-xl transition-all group">
              <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center text-primary mb-8 group-hover:bg-primary group-hover:text-white transition-all">
                <Search className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-primary uppercase mb-4 tracking-tight">Market Expertise</h3>
              <p className="text-slate-600 font-medium">Deep insights into the Palghar and Boisar real estate landscape ensuring the best guidance.</p>
            </div>
            <div className="bg-white p-10 rounded-[2.5rem] shadow-sm border border-slate-100 hover:shadow-xl transition-all group">
              <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center text-primary mb-8 group-hover:bg-primary group-hover:text-white transition-all">
                <Users2 className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-primary uppercase mb-4 tracking-tight">Client Centric</h3>
              <p className="text-slate-600 font-medium">Your goals are our priority. We tailor every service to fit your unique financial and lifestyle needs.</p>
            </div>
            <div className="bg-white p-10 rounded-[2.5rem] shadow-sm border border-slate-100 hover:shadow-xl transition-all group">
              <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center text-primary mb-8 group-hover:bg-primary group-hover:text-white transition-all">
                <PhoneCall className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-primary uppercase mb-4 tracking-tight">Post-Sale Support</h3>
              <p className="text-slate-600 font-medium">Our relationship doesn't end with the handover. We provide end-to-end support for a lifetime.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Our Process Section */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase">Our <span className="italic opacity-80">Methodology</span></h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="relative bg-white p-8 rounded-[2rem] border border-slate-100 group hover:border-primary transition-all text-center"
              >
                <div className="w-20 h-20 bg-primary/5 text-primary rounded-[1.5rem] flex items-center justify-center mx-auto mb-8 group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                  {step.icon}
                </div>
                <h3 className="text-xl font-black text-primary mb-4 tracking-tight uppercase">{step.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic text-sm">{step.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 bg-primary text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
        <div className="container mx-auto px-4 relative z-10 text-center">
          <h2 className="text-5xl md:text-7xl font-black mb-8 tracking-tighter uppercase leading-[0.85]">
            Ready to make <br /> the <span className="italic opacity-60">right move?</span>
          </h2>
          <Button onClick={() => navigate('/contact')} className="bg-white hover:bg-white/90 text-primary px-10 py-8 rounded-full font-black uppercase tracking-widest text-sm transition-all shadow-2xl flex items-center gap-3 mx-auto">
            Contact An Expert <PhoneCall className="w-5 h-5" />
          </Button>
        </div>
      </section>
    </div>
  );
}
