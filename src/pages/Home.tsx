import Hero from "../components/Hero";
import FeaturedProperties from "../components/FeaturedProperties";
import Testimonials from "../components/Testimonials";
import CTA from "../components/CTA";
import About from "../components/About";
import Services from "../components/Services";
import Stats from "../components/Stats";
import Process from "../components/Process";
import Segments from "../components/Segments";
import Builders from "../components/Builders";

export default function Home() {
  return (
    <>
      <Hero />
      <Stats />
      <Builders />
      <About />
      <Services />
      <Segments />
      <FeaturedProperties />
      <Process />
      <Testimonials />
      <CTA />
    </>
  );
}
