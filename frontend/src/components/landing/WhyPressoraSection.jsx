import { motion } from "framer-motion";
import { Cpu, Gauge, Languages, LockKeyhole } from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import { WHY_PILLARS } from "../../data/landingData.js";
import printEditionImg from "../../assets/print-edition.jpg";

const PILLAR_ICONS = [Gauge, Cpu, Languages, LockKeyhole];

const WhyPressoraSection = () => (
  <section id="about" className="scroll-mt-20 border-b border-stone-200 bg-[#FAF8F5] py-20 lg:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="lg:col-span-5"
        >
          <SectionHeader
            align="left"
            eyebrow="Why PRESSORA"
            title="Built for Editorial Rigor, Not Generic Content Volume"
            description="Newsrooms cannot afford hallucinations, broken translations, or lost deadlines. PRESSORA combines structured automation with transparent human authority."
          />

          <div className="mt-8 overflow-hidden rounded-2xl border border-stone-300 bg-white p-2 shadow-sm">
            <div className="aspect-[4/3] overflow-hidden rounded-xl bg-stone-200">
              <img
                src={printEditionImg}
                alt="Freshly printed broadsheet newspapers and typographic galley proofs in a modern print studio"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <p className="px-2 pt-2.5 pb-1 text-xs text-stone-500">
              Engineered for high-stakes print deadlines and synchronized digital editions.
            </p>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
          {WHY_PILLARS.map((pillar, index) => {
            const Icon = PILLAR_ICONS[index];

            return (
              <motion.div
                key={pillar.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: index * 0.08 }}
                className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-6 transition hover:border-stone-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200 bg-[#FAF8F5] text-rose-800">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-serif text-3xl font-bold text-[#111315]">
                      {pillar.metric}
                    </span>
                  </div>
                  <h3 className="mt-5 font-serif text-xl font-semibold text-[#111315]">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-stone-600">
                    {pillar.description}
                  </p>
                </div>

                <p className="mt-5 border-t border-stone-100 pt-3 font-mono text-[11px] text-stone-500">
                  {pillar.metricLabel}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  </section>
);

export default WhyPressoraSection;
