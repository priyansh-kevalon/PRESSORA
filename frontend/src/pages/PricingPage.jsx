import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Check, Info } from "lucide-react";
import PageHero from "../components/common/PageHero.jsx";
import SectionHeader from "../components/common/SectionHeader.jsx";
import FaqAccordion from "../components/common/FaqAccordion.jsx";
import {
  PLAN_COMPARISON,
  PRICING_FAQS,
  PRICING_PLANS,
} from "../data/pricingData.js";

const PricingPage = () => {
  const [annual, setAnnual] = useState(true);

  return (
    <>
      <PageHero
        eyebrow="Illustrative Pricing"
        title="Transparent Newsroom Plans Built to Scale with Your Desk"
        description="Explore illustrative licensing tiers structured around editorial seats, publishing languages, and print automation workflows. Final enterprise quotes are tailored per publication."
      />

      <section className="border-b border-slate-200 bg-slate-50 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 flex max-w-2xl items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <p>
              <strong>Illustrative Pricing Notice:</strong> Figures displayed
              below are sample planning tiers until production billing is
              configured.
            </p>
          </div>

          <div className="flex items-center justify-center gap-3">
            <span
              className={`text-sm font-medium ${
                !annual ? "text-[#0B132B]" : "text-slate-500"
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
                  ? "border-[#0B132B] bg-[#0B132B]"
                  : "border-slate-300 bg-slate-200"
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
                annual ? "text-[#0B132B]" : "text-slate-500"
              }`}
            >
              Annual{" "}
              <span className="ml-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                Save 20%
              </span>
            </span>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {PRICING_PLANS.map((plan, index) => {
              const price = annual ? plan.annualPrice : plan.monthlyPrice;
              const isCustom = price === "Custom";

              return (
                <motion.div
                  key={plan.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: index * 0.08 }}
                  className={`flex flex-col justify-between rounded-2xl border p-8 transition ${
                    plan.highlighted
                      ? "border-[#0B132B] bg-[#0B132B] text-white shadow-xl"
                      : "border-slate-200 bg-white text-[#0B132B] hover:border-blue-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-2xl font-semibold">
                        {plan.name}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          plan.highlighted
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {plan.badge}
                      </span>
                    </div>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-serif text-4xl font-bold tracking-tight">
                        {price}
                      </span>
                      {!isCustom && (
                        <span
                          className={`text-sm ${
                            plan.highlighted ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          / month
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-3 text-sm leading-relaxed ${
                        plan.highlighted ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
                      {plan.description}
                    </p>

                    <ul
                      className={`mt-6 space-y-3 border-t pt-6 text-sm ${
                        plan.highlighted
                          ? "border-slate-800 text-slate-200"
                          : "border-slate-100 text-slate-700"
                      }`}
                    >
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              plan.highlighted ? "text-blue-400" : "text-blue-700"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8">
                    {isCustom ? (
                      <Link
                        to="/contact"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-[#0B132B] transition hover:bg-slate-50"
                      >
                        <span>{plan.ctaLabel}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    ) : (
                      <Link
                        to={`/register?plan=${plan.id}`}
                        className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-medium transition ${
                          plan.highlighted
                            ? "bg-blue-600 text-white hover:bg-blue-500"
                            : "bg-[#0B132B] text-white hover:bg-[#132043]"
                        }`}
                      >
                        <span>{plan.ctaLabel}</span>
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

      {/* Plan Comparison Matrix */}
      <section className="border-b border-slate-200 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Plan Comparison"
            title="Compare Capabilities Across Editions"
          />

          <div className="mt-12 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wider text-slate-600 uppercase">
                  <th className="px-6 py-4">Capability</th>
                  <th className="px-6 py-4">Starter Desk</th>
                  <th className="px-6 py-4 text-blue-700">Newsroom Pro</th>
                  <th className="px-6 py-4">Global Syndicate</th>
                </tr>
              </thead>
              <tbody>
                {PLAN_COMPARISON.map((group) => (
                  <FragmentGroup key={group.category} group={group} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Pricing FAQs */}
      <section className="bg-slate-50 py-16 lg:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Pricing Questions"
            title="Frequently Asked Questions"
          />
          <div className="mt-10">
            <FaqAccordion items={PRICING_FAQS} />
          </div>
        </div>
      </section>
    </>
  );
};

const FragmentGroup = ({ group }) => (
  <>
    <tr className="border-t border-slate-200 bg-slate-100/70">
      <th
        colSpan={4}
        scope="colgroup"
        className="px-6 py-3 text-xs font-semibold tracking-wider text-[#0B132B] uppercase"
      >
        {group.category}
      </th>
    </tr>
    {group.rows.map((row) => (
      <tr key={row.feature} className="border-t border-slate-100">
        <td className="px-6 py-4 font-medium text-[#0B132B]">{row.feature}</td>
        <td className="px-6 py-4 text-slate-600">{row.starter}</td>
        <td className="px-6 py-4 font-medium text-blue-700">{row.pro}</td>
        <td className="px-6 py-4 text-slate-600">{row.enterprise}</td>
      </tr>
    ))}
  </>
);

export default PricingPage;
