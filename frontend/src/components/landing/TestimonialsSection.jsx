import { motion } from "framer-motion";
import { Quote } from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import { SAMPLE_TESTIMONIALS } from "../../data/landingData.js";

const TestimonialsSection = () => (
  <section className="border-b border-stone-200 bg-[#FAF8F5] py-20 lg:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <SectionHeader
        eyebrow="Illustrative Perspectives"
        title="How Modern Desks Structure Their Operations"
        description="Representative sample editorial feedback illustrating common workflows across daily broadsheets and multi-language bureaus."
      />

      <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {SAMPLE_TESTIMONIALS.map((item, index) => (
          <motion.blockquote
            key={item.author}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, delay: index * 0.08 }}
            className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-7 shadow-2xs"
          >
            <div>
              <div className="flex items-center justify-between">
                <Quote className="h-6 w-6 text-rose-800/70" aria-hidden="true" />
                <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                  Sample Testimonial
                </span>
              </div>
              <p className="mt-5 font-serif text-lg leading-relaxed text-[#111315]">
                &ldquo;{item.quote}&rdquo;
              </p>
            </div>

            <footer className="mt-6 border-t border-stone-100 pt-4">
              <p className="text-sm font-semibold text-[#111315]">{item.author}</p>
              <p className="mt-0.5 text-xs text-stone-500">{item.role}</p>
              <p className="mt-1 font-mono text-[11px] text-rose-800">
                {item.edition}
              </p>
            </footer>
          </motion.blockquote>
        ))}
      </div>
    </div>
  </section>
);

export default TestimonialsSection;
