import { motion } from "framer-motion";

const PageHero = ({ eyebrow, title, description, actions = null }) => (
  <section className="bg-navy-grid relative overflow-hidden border-b border-slate-800 bg-[#0B132B] py-16 text-white sm:py-20">
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-blue-950/40 to-transparent"
      aria-hidden="true"
    />
    <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="max-w-3xl"
      >
        {eyebrow && (
          <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-blue-400 uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" aria-hidden="true" />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-4 font-serif text-4xl leading-tight font-semibold tracking-tight text-white sm:text-5xl">
          {title}
        </h1>
        {description && (
          <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
            {description}
          </p>
        )}
        {actions && <div className="mt-8 flex flex-wrap gap-3.5">{actions}</div>}
      </motion.div>
    </div>
  </section>
);

export default PageHero;
