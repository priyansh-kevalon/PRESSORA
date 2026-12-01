import { motion } from "framer-motion";
import { DEMO_PARTNERS } from "../../data/landingData.js";

const STYLE_MAP = {
  serif: "font-serif font-semibold tracking-tight text-lg",
  sans: "font-sans font-bold tracking-[0.14em] text-sm uppercase",
  mono: "font-mono font-semibold tracking-[0.12em] text-sm uppercase",
};

const TrustedBySection = () => (
  <section
    aria-label="Illustrative publishing partners"
    className="border-b border-stone-200 bg-white py-12"
  >
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <p className="text-center text-[11px] font-semibold tracking-[0.2em] text-stone-500 uppercase">
        Designed for Global Newsrooms &bull; Illustrative Demo Publications
      </p>

      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {DEMO_PARTNERS.map((partner, index) => (
          <motion.div
            key={partner.name}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.35, delay: index * 0.05 }}
            className="flex flex-col items-center justify-center rounded-lg border border-stone-200/80 bg-[#FAF8F5] px-4 py-4 text-center transition hover:border-stone-300"
          >
            <span className={`text-[#111315] ${STYLE_MAP[partner.style]}`}>
              {partner.name}
            </span>
            <span className="mt-1 text-[11px] text-stone-500">
              {partner.descriptor} (Demo)
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default TrustedBySection;
