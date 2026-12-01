import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import HeroSection from "../components/landing/HeroSection.jsx";
import TrustedBySection from "../components/landing/TrustedBySection.jsx";
import FeaturesSection from "../components/landing/FeaturesSection.jsx";
import HowItWorksSection from "../components/landing/HowItWorksSection.jsx";
import PlatformPreviewSection from "../components/landing/PlatformPreviewSection.jsx";
import WhyPressoraSection from "../components/landing/WhyPressoraSection.jsx";
import PricingSection from "../components/landing/PricingSection.jsx";
import TestimonialsSection from "../components/landing/TestimonialsSection.jsx";
import FaqSection from "../components/landing/FaqSection.jsx";
import FinalCtaSection from "../components/landing/FinalCtaSection.jsx";

const HomePage = () => {
  const { hash } = useLocation();

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0 });
      return;
    }

    const sectionId = hash.replace("#", "");
    if (sectionId === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [hash]);

  return (
    <>
      <HeroSection />
      <TrustedBySection />
      <FeaturesSection />
      <HowItWorksSection />
      <PlatformPreviewSection />
      <WhyPressoraSection />
      <PricingSection />
      <TestimonialsSection />
      <FaqSection />
      <FinalCtaSection />
    </>
  );
};

export default HomePage;
