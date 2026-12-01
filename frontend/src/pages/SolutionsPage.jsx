import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Laptop,
  MapPin,
  Newspaper,
  PenTool,
  Users,
} from "lucide-react";
import PageHero from "../components/common/PageHero.jsx";
import SectionHeader from "../components/common/SectionHeader.jsx";
import { SOLUTIONS_LIST } from "../data/solutionsData.js";
import digitalNewsroomImg from "../assets/digital-newsroom.jpg";

const AUDIENCE_ICONS = {
  "newspaper-publishers": Newspaper,
  "digital-media-companies": Laptop,
  "editorial-teams": Users,
  journalists: PenTool,
  "news-agencies": Globe,
  "regional-publishers": MapPin,
};

const SolutionsPage = () => (
  <>
    <PageHero
      eyebrow="Industry Solutions"
      title="Purpose-Built Workflows for Every News Organization"
      description="Whether you manage a national print broadsheet, a fast-moving digital outlet, or a multilingual news agency, PRESSORA adapts to your editorial structure."
      actions={
        <>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-500"
          >
            <span>Request Workflow Walkthrough</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/features"
            className="inline-flex items-center rounded-lg border border-slate-600 px-5 py-3 text-sm font-medium text-white transition hover:border-slate-400"
          >
            Explore Platform Features
          </Link>
        </>
      }
    />

    <section className="border-b border-slate-200 bg-white py-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Unified Publishing Architecture</span>
          </div>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#0B132B]">
            Align Reporters, Copy Desks, Translators, and Print Production
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
            Modern media operations span print presses, web CMSs, regional
            language editions, and subscriber briefings. PRESSORA replaces
            fragmented handoffs with structured story packages and role-specific
            tools.
          </p>
        </div>
        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2 shadow-sm">
            <div className="aspect-[16/10] overflow-hidden rounded-xl">
              <img
                src={digitalNewsroomImg}
                alt="Editorial teams collaborating in a modern international newsroom"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="bg-slate-50 py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="By Role & Organization"
          title="Six Dedicated Publishing Solutions"
          description="Inspect how PRESSORA addresses operational bottlenecks for each segment of the news industry."
        />

        <div className="mt-12 grid grid-cols-1 gap-7 md:grid-cols-2">
          {SOLUTIONS_LIST.map((item, index) => {
            const Icon = AUDIENCE_ICONS[item.id] || Newspaper;

            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: (index % 2) * 0.08 }}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-2xs transition hover:border-blue-300"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B132B] text-blue-400">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-serif text-2xl font-semibold text-[#0B132B]">
                        {item.audience}
                      </h3>
                      <p className="text-xs font-medium text-blue-700">
                        {item.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 space-y-4">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                        Operational Challenge
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {item.challenge}
                      </p>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold tracking-wider text-blue-700 uppercase">
                        PRESSORA Solution
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        {item.solution}
                      </p>
                    </div>
                  </div>
                </div>

                <ul className="mt-6 space-y-2 border-t border-slate-100 pt-5">
                  {item.outcomes.map((outcome) => (
                    <li
                      key={outcome}
                      className="flex items-center gap-2 text-xs font-medium text-[#0B132B]"
                    >
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-blue-700"
                        aria-hidden="true"
                      />
                      <span>{outcome}</span>
                    </li>
                  ))}
                </ul>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>

    <section className="border-t border-slate-200 bg-[#0B132B] py-16 text-white">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
        <div>
          <h2 className="font-serif text-2xl font-semibold sm:text-3xl">
            Planning a Newsroom Rollout?
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Review illustrative licensing tiers or discuss custom integrations with our team.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-500"
          >
            <span>View Pricing</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center rounded-lg border border-slate-600 px-5 py-3 text-sm font-medium text-white transition hover:border-slate-400"
          >
            Get Started
          </Link>
        </div>
      </div>
    </section>
  </>
);

export default SolutionsPage;
