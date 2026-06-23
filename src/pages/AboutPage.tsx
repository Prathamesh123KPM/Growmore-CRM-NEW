import About from "../components/About";
import { motion } from "motion/react";
import { Shield, Target, Users, Gem } from "lucide-react";

export default function AboutPage() {
  const values = [
    {
      icon: <Shield className="w-8 h-8" />,
      title: "Trust & Transparency",
      description: "We believe in complete transparency in every transaction, ensuring our clients feel secure throughout the process.",
    },
    {
      icon: <Target className="w-8 h-8" />,
      title: "Client-Centric Approach",
      description: "Your needs come first. We listen, understand, and tailor our property solutions to match your exact requirements.",
    },
    {
      icon: <Users className="w-8 h-8" />,
      title: "Community Focused",
      description: "We don't just sell houses; we help build communities across Palghar and Boisar by matching the right people with the right homes.",
    },
    {
      icon: <Gem className="w-8 h-8" />,
      title: "Excellence in Service",
      description: "From property viewing to legal paperwork, we strive for excellence and provide end-to-end premium service.",
    },
  ];

  const team = [
    {
      name: "Sandeep Sharma",
      role: "Managing Director",
      image: "https://images.unsplash.com/photo-1560250097-0b93528c311a?q=80&w=600&auto=format&fit=crop",
    },
    {
      name: "Priya Sharma",
      role: "Senior Consultant",
      image: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?q=80&w=600&auto=format&fit=crop",
    },
    {
      name: "Amit Patel",
      role: "Investment Advisor",
      image: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?q=80&w=600&auto=format&fit=crop",
    },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Cinematic Banner */}
      <div className="relative pt-32 pb-24 bg-primary overflow-hidden h-[40vh] md:h-[50vh] flex items-center">
        <div className="absolute inset-0 z-0 opacity-30">
          <img
            src="https://images.unsplash.com/photo-1497366216548-37526070297c?q=80&w=2000&auto=format&fit=crop"
            alt="Corporate Office"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/40 to-transparent" />
        
        <div className="container relative z-10 mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="max-w-3xl"
          >
            <span className="inline-block py-1 px-4 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-black uppercase tracking-[0.3em] mb-6">
              Our Legacy
            </span>
            <h1 className="text-5xl md:text-7xl font-black text-white tracking-tighter uppercase mb-6 leading-none">
              Vision & <br /> <span className="italic opacity-80">Integrity</span>
            </h1>
            <p className="text-xl text-white/60 font-medium max-w-xl">
              Building lasting relationships through trust and exceptional real estate services in the Mumbai suburbs.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Main About Component */}
      <About />

      {/* Core Values Section */}
      <section className="py-24 bg-slate-50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-20">
             <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase">
              Core <span className="italic opacity-80">Philosophy</span>
            </h2>
            <p className="text-slate-400 font-black uppercase tracking-widest text-[10px] mt-4">The Pillars of Our Success</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {values.map((value, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="bg-white p-10 rounded-[2.5rem] shadow-sm hover:shadow-xl transition-all border border-slate-100 group"
              >
                <div className="w-16 h-16 bg-primary/5 text-primary rounded-2xl flex items-center justify-center mb-8 group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                  {value.icon}
                </div>
                <h3 className="text-2xl font-black text-primary mb-4 tracking-tight uppercase leading-none">{value.title}</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic text-sm">{value.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Meet The Team Section */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-20">
             <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase">
              Our <span className="italic opacity-80">Leadership</span>
            </h2>
            <p className="text-slate-400 font-black uppercase tracking-widest text-[10px] mt-4">The Experts Behind Growmore</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            {team.map((member, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: index * 0.1 }}
                className="group relative"
              >
                 <div className="aspect-[4/5] overflow-hidden rounded-[2.5rem] bg-slate-200 shadow-xl">
                  <img 
                    src={member.image} 
                    alt={member.name} 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/20 to-transparent opacity-80" />
                  <div className="absolute bottom-0 left-0 right-0 p-10">
                    <h3 className="text-3xl font-black text-white uppercase tracking-tighter mb-2">{member.name}</h3>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-[2px] bg-white opacity-40" />
                      <p className="text-white/80 font-bold uppercase tracking-widest text-[10px]">{member.role}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust Quote */}
      <section className="py-24 bg-primary text-white overflow-hidden relative">
         <div className="container mx-auto px-4 relative z-10 text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              className="max-w-4xl mx-auto space-y-8"
            >
              <h2 className="text-4xl md:text-6xl font-black tracking-tighter uppercase leading-[0.85]">
                "Integrity is the <br /> <span className="italic opacity-60">Foundation</span> of Every Home <br /> We Build Relationships On."
              </h2>
              <p className="text-white/40 font-black uppercase tracking-[0.4em] text-xs underline decoration-white/20 underline-offset-8">
                Growmore India Housing
              </p>
            </motion.div>
         </div>
         <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200%] h-[200%] bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5" />
      </section>
    </div>
  );
}
