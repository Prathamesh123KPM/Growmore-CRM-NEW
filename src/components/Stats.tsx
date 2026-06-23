import { motion, useMotionValue, useTransform, animate, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";

const stats = [
  { label: "Years of Experience", value: "10+" },
  { label: "Happy Families", value: "2300+" },
  { label: "Projects Delivered", value: "50+" },
  { label: "Branches", value: "4+" },
];

function Counter({ value }: { value: string }) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true });
  const [displayValue, setDisplayValue] = useState(0);
  
  const numericValue = parseInt(value.replace(/[^0-9]/g, ""));
  const suffix = value.replace(/[0-9]/g, "");

  useEffect(() => {
    if (isInView) {
      const controls = animate(0, numericValue, {
        duration: 2,
        ease: "easeOut",
        onUpdate: (value) => setDisplayValue(Math.floor(value)),
      });
      return () => controls.stop();
    }
  }, [numericValue, isInView]);

  return <span ref={ref}>{displayValue}{suffix}</span>;
}

export default function Stats() {
  return (
    <section className="relative z-20 -mt-12 container mx-auto px-4">
      <div className="bg-white rounded-3xl shadow-2xl p-8 md:p-12 border border-slate-100">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 md:gap-12">
          {stats.map((stat, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="text-center"
            >
              <div className="text-3xl md:text-5xl font-bold text-secondary mb-2">
                <Counter value={stat.value} />
              </div>
              <div className="text-sm md:text-base text-muted-foreground font-medium uppercase tracking-wider">
                {stat.label}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
