import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, FileSearch, PenTool, Send } from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import { WORKFLOW_STEPS } from "../../data/landingData.js";

const STEP_ICONS = [FileSearch, PenTool, CheckCircle2, Send];

const HowItWorksSection = () => {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <section id="solutions" className="scroll-mt-20 border-b border-stone-200 bg-white py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Editorial Workflow"
          title="From Breaking Research to Global Publication in Four Disciplined Stages"
          description="Every automated step operates within clear editorial boundaries—accelerating production while preserving human verification before press."
        />

        <div className="relative mt-14">
          <div
            className="pointer-events-none absolute top-11 right-12 left-12 hidden h-px bg-stone-200 lg:block"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, index) => {
              const Icon = STEP_ICONS[index];
              const isActive = activeIndex === index;

              return (
                <motion.button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.4, delay: index * 0.08 }}
                  className={`relative flex flex-col items-start rounded-xl border p-6 text-left transition-all ${
                    isActive
                      ? "border-[#111315] bg-[#FAF8F5] shadow-sm"
                      : "border-stone-200 bg-white hover:border-stone-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                        isActive
                          ? "border-[#111315] bg-[#111315] text-white"
                          : "border-stone-200 bg-white text-stone-700"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-rose-800">
                      STEP {item.step}
                    </span>
                  </div>

                  <h3 className="mt-5 font-serif text-xl font-semibold text-[#111315]">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    {item.subtitle}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-stone-600">
                    {item.description}
                  </p>

                  <div className="mt-5 inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700">
                    <span>Output: {item.deliverable}</span>
                    {index < WORKFLOW_STEPS.length - 1 && (
                      <ArrowRight className="h-3 w-3 text-stone-400 lg:hidden" />
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HowItWorksSection;
