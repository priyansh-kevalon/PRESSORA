import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Check,
  ClipboardCheck,
  FileOutput,
  FileText,
  Globe2,
  Languages,
  LayoutTemplate,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import PageHero from "../components/common/PageHero.jsx";
import { FEATURES_LIST } from "../data/featuresData.js";

const FEATURE_ICONS = {
  "ai-news-generation": Sparkles,
  "ai-summarization": FileText,
  "smart-translation": Languages,
  "editorial-management": ClipboardCheck,
  "newspaper-automation": LayoutTemplate,
  "multi-language-publishing": Globe2,
  "seo-optimization": SearchCheck,
  analytics: BarChart3,
  "pdf-newspaper-generation": FileOutput,
};

const FeaturesPage = () => {
  const categories = ["All", ...new Set(FEATURES_LIST.map((f) => f.category))];
  const [selectedCategory, setSelectedCategory] = useState("All");

  const visibleFeatures =
    selectedCategory === "All"
      ? FEATURES_LIST
      : FEATURES_LIST.filter((f) => f.category === selectedCategory);

  return (
    <>
      <PageHero
        eyebrow="Platform Features"
        title="Nine Specialized Modules Engineered for Modern Newsrooms"
        description="From source-grounded drafting and smart translation to broadsheet pagination and CMYK PDF newspaper generation, explore every capability inside PRESSORA."
        actions={
          <>
            <Link
              to="/register"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-500"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/pricing"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-5 py-3 text-sm font-medium text-white transition hover:border-slate-400"
            >
              <span>Compare Plans</span>
            </Link>
          </>
        }
      />

      <section className="border-b border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 sm:px-6 lg:px-8">
          <span className="mr-2 text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Filter by Discipline:
          </span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                selectedCategory === cat
                  ? "bg-[#0B132B] text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:text-blue-700"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-16 lg:py-20">
        <div className="mx-auto max-w-7xl space-y-8 px-4 sm:px-6 lg:px-8">
          {visibleFeatures.map((feature, index) => {
            const Icon = FEATURE_ICONS[feature.id] || Sparkles;
            const isEven = index % 2 === 0;

            return (
              <motion.article
                key={feature.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4 }}
                className="grid grid-cols-1 gap-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-2xs lg:grid-cols-12 lg:p-10"
              >
                <div className={`lg:col-span-7 ${!isEven ? "lg:order-2" : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-mono text-xs font-semibold tracking-wider text-blue-700 uppercase">
                        {feature.category}
                      </p>
                      <h2 className="font-serif text-2xl font-semibold text-[#0B132B] sm:text-3xl">
                        {feature.title}
                      </h2>
                    </div>
                  </div>

                  <p className="mt-5 text-base font-medium leading-relaxed text-[#0B132B]">
                    {feature.summary}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {feature.details}
                  </p>
                </div>

                <div
                  className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-5 ${
                    !isEven ? "lg:order-1" : ""
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                      Key Module Capabilities
                    </p>
                    <ul className="mt-4 space-y-3">
                      {feature.capabilities.map((cap) => (
                        <li
                          key={cap}
                          className="flex items-start gap-2.5 text-sm text-slate-700"
                        >
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
                            aria-hidden="true"
                          />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 border-t border-slate-200 pt-4">
                    <span className="text-xs text-slate-500">Primary Output: </span>
                    <span className="font-mono text-xs font-semibold text-[#0B132B]">
                      {feature.outputLabel}
                    </span>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#0B132B] sm:text-3xl">
              See How These Modules Fit Your Editorial Team
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Explore tailored setups for daily newspapers, digital outlets, and wire agencies.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/solutions"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043]"
            >
              <span>Explore Solutions</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-[#0B132B] transition hover:bg-slate-50"
            >
              Talk to Our Team
            </Link>
          </div>
        </div>
      </section>
    </>
  );
};

export default FeaturesPage;
