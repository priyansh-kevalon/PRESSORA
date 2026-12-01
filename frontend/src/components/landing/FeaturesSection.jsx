import { motion } from "framer-motion";
import {
  BarChart3,
  Check,
  ClipboardCheck,
  Globe2,
  Languages,
  LayoutTemplate,
  Sparkles,
} from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import { FEATURES } from "../../data/landingData.js";

const FEATURE_ICONS = {
  "ai-generation": Sparkles,
  "smart-translation": Languages,
  "editorial-management": ClipboardCheck,
  "newspaper-automation": LayoutTemplate,
  "multilanguage-publishing": Globe2,
  "advanced-analytics": BarChart3,
};

const FeaturesSection = () => (
  <section id="features" className="scroll-mt-20 border-b border-stone-200 bg-[#FAF8F5] py-20 lg:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Core Capabilities"
        title="Engineered for Every Desk in the Modern Newsroom"
        description="Six integrated modules take stories from initial beat notes to print-ready broadsheets and localized global editions without fragmenting your editorial workflow."
      />

      <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature, index) => {
          const Icon = FEATURE_ICONS[feature.id] || Sparkles;

          return (
            <motion.article
              key={feature.id}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, delay: index * 0.06 }}
              className="group flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-200 bg-[#FAF8F5] text-rose-800 transition-colors group-hover:border-rose-200 group-hover:bg-rose-50">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[11px] font-medium tracking-wider text-stone-500 uppercase">
                    {feature.tag}
                  </span>
                </div>

                <h3 className="mt-6 font-serif text-xl font-semibold text-[#111315]">
                  {feature.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-stone-600">
                  {feature.description}
                </p>
              </div>

              <ul className="mt-6 space-y-2 border-t border-stone-100 pt-4">
                {feature.highlights.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 text-xs font-medium text-stone-700"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-rose-800" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </motion.article>
          );
        })}
      </div>
    </div>
  </section>
);

export default FeaturesSection;
