import Contact from "../components/Contact";
import { motion } from "motion/react";
import { HelpCircle, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

const faqs = [
  {
    question: "What areas do you provide real estate services in?",
    answer: "We primarily operate in Palghar, Boisar, and the surrounding fast-developing townships. Our deep local network allows us to find the best properties in these high-growth areas."
  },
  {
    question: "Do you charge a consultation fee?",
    answer: "Our initial consultation is entirely free. We discuss your needs, budget, and show you potential property matches without any upfront commitments."
  },
  {
    question: "Can you help with home loans and financing?",
    answer: "Yes! We are partnered with leading national banks and financial institutions to help you secure the best home loan rates with minimal paperwork."
  },
  {
    question: "How long does the buying process usually take?",
    answer: "Depending on the legal clearances and loan processing, a standard property purchase can take anywhere between 15 to 45 days from the agreement state."
  },
  {
    question: "Are the properties checked for legal compliance?",
    answer: "Absolutely. All properties listed through us go through a strict verification process to ensure clear titles, RERA compliance, and dispute-free status."
  }
];

function FAQItem({ question, answer }: { question: string, answer: string }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border border-slate-100 rounded-3xl overflow-hidden bg-white mb-6 shadow-sm transition-all duration-300">
      <button 
        className="w-full px-8 py-6 flex items-center justify-between font-bold text-left focus:outline-none"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={`text-lg tracking-tight transition-colors ${isOpen ? 'text-primary' : 'text-slate-600'}`}>
          {question}
        </span>
        {isOpen ? (
          <ChevronUp className="w-5 h-5 text-primary flex-shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-slate-300 flex-shrink-0" />
        )}
      </button>
      
      {isOpen && (
        <div className="px-8 pb-8 pt-1 text-slate-500 leading-relaxed font-medium text-sm md:text-base animate-in slide-in-from-top-2 fade-in duration-200">
          {answer}
        </div>
      )}
    </div>
  );
}

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Cinematic Banner */}
      <div className="relative h-[50vh] md:h-[60vh] bg-primary flex items-center pt-32">
        <div className="absolute inset-0 opacity-20">
          <img 
            src="https://images.unsplash.com/photo-1423666639041-f56000c27a9a?q=80&w=2000&auto=format&fit=crop" 
            className="w-full h-full object-cover"
            alt="Contact cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/60 to-transparent" />
        </div>
        
        <div className="container relative z-10 mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-3xl"
          >
            <span className="inline-block py-1 px-4 rounded-full bg-white/10 border border-white/20 text-white text-[10px] font-black uppercase tracking-[0.3em] mb-6">
              Connect With Us
            </span>
            <h1 className="text-5xl md:text-7xl font-black text-white tracking-tighter uppercase mb-4 leading-none">
              Start Your <br /> <span className="italic opacity-80">Journey</span>
            </h1>
            <p className="text-lg text-white/60 font-medium max-w-xl">
              We're here to help you navigate your real estate goals with precision and transparency. Reach out today.
            </p>
          </motion.div>
        </div>
      </div>

      {/* Integrated Contact Section (Form + Info + Map) */}
      <Contact />

      {/* FAQ Section */}
      <section className="py-24 bg-slate-50">
        <div className="container mx-auto px-4 max-w-4xl">
          <div className="text-center mb-20">
            <h2 className="text-4xl md:text-5xl font-black text-primary tracking-tighter uppercase">
              Frequently <span className="italic opacity-80">Asked</span>
            </h2>
            <p className="text-slate-500 font-bold uppercase tracking-widest text-xs mt-4">Common Questions & Concerns</p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="space-y-4"
          >
            {faqs.map((faq, index) => (
              <FAQItem key={index} question={faq.question} answer={faq.answer} />
            ))}
          </motion.div>
        </div>
      </section>

      {/* Final Mini Banner */}
      <section className="py-24 bg-white">
        <div className="container mx-auto px-4">
          <div className="bg-primary rounded-[3rem] p-12 md:p-24 text-center relative overflow-hidden group">
            <div className="relative z-10">
              <h2 className="text-4xl md:text-6xl font-black text-white uppercase tracking-tighter mb-8 leading-none">
                Looking for a <br /> <span className="italic opacity-60">Career in Real Estate?</span>
              </h2>
              <p className="text-white/60 text-lg font-medium mb-10 max-w-2xl mx-auto italic">
                "Join the fastest growing real estate team in Palghar. We're always looking for talent."
              </p>
              <Button className="rounded-full bg-white text-primary px-10 py-8 font-black uppercase tracking-widest text-sm hover:bg-slate-100 transition-all shadow-2xl">
                Join our Team
              </Button>
            </div>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[150%] h-[150%] bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5 group-hover:scale-110 transition-transform duration-1000" />
          </div>
        </div>
      </section>
    </div>
  );
}
