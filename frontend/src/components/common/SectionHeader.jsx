import { motion } from "framer-motion";

const SectionHeader = ({
  eyebrow,
  title,
  description,
  align = "center",
  dark = false,
}) => {
  const isCentered = align === "center";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className={isCentered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}
    >
      {eyebrow && (
        <p
          className={`text-xs font-semibold tracking-[0.18em] uppercase ${
            dark ? "text-blue-400" : "text-blue-700"
          }`}
        >
          {eyebrow}
        </p>
      )}
      <h2
        className={`mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl ${
          dark ? "text-white" : "text-[#0B132B]"
        }`}
      >
        {title}
      </h2>
      {description && (
        <p
          className={`mt-4 text-base leading-relaxed ${
            dark ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {description}
        </p>
      )}
    </motion.div>
  );
};

export default SectionHeader;
