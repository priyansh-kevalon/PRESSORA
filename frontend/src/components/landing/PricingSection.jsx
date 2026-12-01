import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import { PRICING_TIERS } from "../../data/landingData.js";

const PricingSection = () => {
  const [annual, setAnnual] = useState(true);

  const handleContactScroll = (event) => {
    event.preventDefault();
    const el = document.getElementById("contact");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section id="pricing" className="scroll-mt-20 border-b border-stone-200 bg-white py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Illustrative Pricing"
          title="Predictable Plans Scaled to Your Editorial Footprint"
          description="Sample licensing tiers shown for planning purposes. Final enterprise pricing reflects seat count, language editions, and print layout volume."
        />

        <div className="mt-8 flex items-center justify-center gap-3">
          <span
            className={`text-sm font-medium ${
              !annual ? "text-[#111315]" : "text-stone-500"
            }`}
          >
            Monthly
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={annual}
            aria-label="Toggle annual billing"
            onClick={() => setAnnual((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
              annual
                ? "border-[#111315] bg-[#111315]"
                : "border-stone-300 bg-stone-200"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                annual ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
          <span
            className={`text-sm font-medium ${
              annual ? "text-[#111315]" : "text-stone-500"
            }`}
          >
            Annual{" "}
            <span className="ml-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
              Save 20%
            </span>
          </span>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PRICING_TIERS.map((tier, index) => {
            const price = annual ? tier.annualPrice : tier.monthlyPrice;
            const isCustom = price === "Custom";

            return (
              <motion.div
                key={tier.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: index * 0.08 }}
                className={`flex flex-col justify-between rounded-2xl border p-8 transition ${
                  tier.featured
                    ? "border-[#111315] bg-[#111315] text-white shadow-xl"
                    : "border-stone-200 bg-[#FAF8F5] text-[#111315] hover:border-stone-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-2xl font-semibold">
                      {tier.name}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        tier.featured
                          ? "bg-rose-800 text-white"
                          : "border border-stone-300 bg-white text-stone-600"
                      }`}
                    >
                      {tier.badge}
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="font-serif text-4xl font-bold tracking-tight">
                      {price}
                    </span>
                    {!isCustom && (
                      <span
                        className={`text-sm ${
                          tier.featured ? "text-stone-400" : "text-stone-500"
                        }`}
                      >
                        / month (illustrative)
                      </span>
                    )}
                  </div>

                  <p
                    className={`mt-3 text-sm leading-relaxed ${
                      tier.featured ? "text-stone-300" : "text-stone-600"
                    }`}
                  >
                    {tier.description}
                  </p>

                  <ul
                    className={`mt-6 space-y-3 border-t pt-6 text-sm ${
                      tier.featured
                        ? "border-stone-800 text-stone-200"
                        : "border-stone-200 text-stone-700"
                    }`}
                  >
                    {tier.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            tier.featured ? "text-rose-400" : "text-rose-800"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  {isCustom ? (
                    <a
                      href="#contact"
                      onClick={handleContactScroll}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-3 text-sm font-medium text-[#111315] transition hover:bg-stone-100"
                    >
                      <span>{tier.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      to={`/get-started?plan=${tier.id}`}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-medium transition ${
                        tier.featured
                          ? "bg-white text-[#111315] hover:bg-stone-200"
                          : "bg-[#111315] text-white hover:bg-stone-800"
                      }`}
                    >
                      <span>{tier.ctaLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default PricingSection;
