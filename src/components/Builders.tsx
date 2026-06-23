import { motion } from "motion/react";

const builders = [
  { name: "Godrej Properties", logo: "https://upload.wikimedia.org/wikipedia/en/thumb/b/b1/Godrej_Group_logo.svg/1200px-Godrej_Group_logo.svg.png" },
  { name: "Hiranandani", logo: "https://www.hiranandani.com/wp-content/uploads/2021/04/hiranandani-logo.png" },
  { name: "Lodha Group", logo: "https://www.lodhagroup.in/assets/images/lodha-logo.svg" },
  { name: "Tata Housing", logo: "https://www.tata.com/content/dam/tata/images/logos/tata_logo_blue_128.png" },
  { name: "Kalpataru", logo: "https://www.kalpataru.com/wp-content/themes/kalpataru/assets/images/logo.png" },
  { name: "Shapoorji Pallonji", logo: "https://www.shapoorjipallonji.com/assets/images/logo.png" },
];

export default function Builders() {
  // Duplicate the list 3 times to ensure a smooth infinite loop
  const duplicatedBuilders = [...builders, ...builders, ...builders];

  return (
    <div className="py-12 bg-white/50 border-y border-slate-100 overflow-hidden relative">
      <div className="container mx-auto px-4 mb-8 text-center">
        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-[0.2em]">Our Associated Builders</span>
      </div>
      
      <div className="flex items-center overflow-hidden">
        <motion.div
          animate={{ x: [0, "-33.33%"] }}
          transition={{
            repeat: Infinity,
            duration: 30,
            ease: "linear",
          }}
          className="flex gap-16 md:gap-24 items-center whitespace-nowrap px-8"
        >
          {duplicatedBuilders.map((builder, index) => (
            <div
              key={index}
              className="flex items-center justify-center grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300 cursor-pointer"
            >
              {/* Fallback to text if logo fails or use a styled text logo */}
              <span className="text-xl md:text-2xl font-bold text-slate-800 tracking-tighter uppercase italic opacity-80 decoration-primary decoration-4">
                {builder.name}
              </span>
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
