import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  Globe,
  Languages,
  LayoutTemplate,
  PenTool,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import BrandLogo from "../components/common/BrandLogo.jsx";
import SectionHeader from "../components/common/SectionHeader.jsx";
import {
  HOME_BENEFITS,
  HOME_FEATURED_CAPABILITIES,
  HOME_OVERVIEW_STATS,
  HOME_WORKFLOW_STEPS,
} from "../data/homeData.js";
import newsroomDeskImg from "../assets/newsroom-desk.jpg";
import digitalNewsroomImg from "../assets/digital-newsroom.jpg";

const CAPABILITY_ICONS = {
  "ai-news-generation": Sparkles,
  "smart-translation": Languages,
  "newspaper-automation": LayoutTemplate,
  "editorial-management": ClipboardCheck,
};

const STEP_ICONS = [FileSearch, PenTool, CheckCircle2, Send];

const HomePage = () => {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <>
      {/* 1. Hero Section */}
      <section className="bg-newsroom-grid relative overflow-hidden border-b border-slate-200 bg-white">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-blue-50/70 to-transparent"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-20 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="lg:col-span-6"
            >
              <div className="mb-5">
                <BrandLogo size="hero" />
              </div>

              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-800">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-700" aria-hidden="true" />
                <span>Global Newsroom Automation Platform</span>
              </div>

              <h1 className="mt-6 font-serif text-4xl leading-[1.08] font-semibold tracking-tight text-[#0B132B] sm:text-5xl lg:text-[3.5rem]">
                The Future of News Publishing Starts Here.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                PRESSORA unifies AI-assisted news drafting, nuanced smart
                translation, editorial governance, and automated newspaper
                pagination in one authoritative platform built for modern
                newsrooms.
              </p>

              <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:items-center">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#132043]"
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/features"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3.5 text-sm font-medium text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/50"
                >
                  <span>Explore Features</span>
                  <ArrowRight className="h-4 w-4 text-blue-700" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <div>
                    <p className="text-xs font-semibold text-[#0B132B]">Human Sign-Off</p>
                    <p className="mt-0.5 text-xs text-slate-500">Audited desk approvals</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <div>
                    <p className="text-xs font-semibold text-[#0B132B]">Multi-Language</p>
                    <p className="mt-0.5 text-xs text-slate-500">Glossary-locked copy</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <LayoutTemplate className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <div>
                    <p className="text-xs font-semibold text-[#0B132B]">Print &amp; PDF</p>
                    <p className="mt-0.5 text-xs text-slate-500">Automated broadsheet fit</p>
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: "easeOut" }}
              className="relative lg:col-span-6"
            >
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2.5 shadow-xl shadow-slate-900/5">
                <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-200">
                  <img
                    src={newsroomDeskImg}
                    alt="Modern editorial newsroom desk with broadsheet layout proof and typography monitor"
                    className="h-full w-full object-cover object-center"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B132B]/55 via-transparent to-transparent"
                    aria-hidden="true"
                  />
                </div>

                <div className="relative mx-2 -mt-12 mb-2 rounded-xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur-md sm:mx-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <span className="font-mono text-[11px] font-semibold tracking-wider text-blue-700 uppercase">
                      Morning Edition Control &bull; Illustrative
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Press Ready
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-3">
                    <div>
                      <p className="text-[11px] text-slate-500">Workflow</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#0B132B] sm:text-sm">
                        Desk Approved
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Editions</p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-[#0B132B] sm:text-sm">
                        EN / ES / FR
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Export</p>
                      <p className="mt-0.5 text-xs font-semibold text-[#0B132B] sm:text-sm">
                        PDF/X &amp; Web
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Platform Overview Band */}
      <section className="bg-navy-grid border-b border-slate-800 bg-[#0B132B] py-16 text-white lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-[0.18em] text-blue-400 uppercase">
                Platform Overview
              </p>
              <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                One Editorial Operating System from First Dispatch to Final Print
              </h2>
              <p className="mt-4 text-base leading-relaxed text-slate-300">
                Traditional newsrooms rely on disconnected tools for reporting,
                translation, SEO, and print layout. PRESSORA connects every desk
                inside a unified workspace engineered for speed, source
                traceability, and strict editorial oversight.
              </p>

              <div className="mt-8 grid grid-cols-2 gap-4">
                {HOME_OVERVIEW_STATS.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-800 bg-[#132043]/70 p-4"
                  >
                    <p className="font-serif text-2xl font-semibold text-white">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-blue-300">
                      {stat.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{stat.note}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-slate-700/80 bg-[#132043] p-2 shadow-2xl">
                <div className="aspect-[16/10] overflow-hidden rounded-xl bg-slate-900">
                  <img
                    src={digitalNewsroomImg}
                    alt="International digital newsroom team collaborating across dual-screen editorial workstations"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 pb-1 text-xs text-slate-300">
                  <span>Synchronized Desk Operations Across Global Time Zones</span>
                  <Link
                    to="/about"
                    className="font-semibold text-blue-400 transition hover:text-blue-300"
                  >
                    About PRESSORA &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Featured Capabilities */}
      <section className="border-b border-slate-200 bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeader
              align="left"
              eyebrow="Featured Capabilities"
              title="Core Tools Built for Editorial Speed & Accuracy"
              description="Explore the foundational modules powering AI-assisted newsrooms, with nine specialized capabilities available in the full platform."
            />
            <Link
              to="/features"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-[#0B132B] transition hover:border-blue-400 hover:text-blue-700"
            >
              <span>View All 9 Features</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOME_FEATURED_CAPABILITIES.map((item, index) => {
              const Icon = CAPABILITY_ICONS[item.id] || Sparkles;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: index * 0.06 }}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-[11px] font-medium text-slate-500">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="mt-5 font-serif text-xl font-semibold text-[#0B132B]">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>
                  <Link
                    to="/features"
                    className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    <span>Explore module</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Workflow Preview */}
      <section className="border-b border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Workflow Preview"
            title="Research → Generate → Review → Publish"
            description="A transparent four-stage editorial pipeline where automation handles heavy formatting while editors hold final authority."
          />

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {HOME_WORKFLOW_STEPS.map((item, idx) => {
              const Icon = STEP_ICONS[idx];
              const isSelected = activeStep === idx;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`flex flex-col items-start rounded-xl border p-6 text-left transition ${
                    isSelected
                      ? "border-blue-700 bg-blue-50/40 shadow-sm"
                      : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                        isSelected
                          ? "bg-[#0B132B] text-white"
                          : "border border-slate-200 bg-white text-blue-700"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-blue-700">
                      STAGE {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 font-serif text-xl font-semibold text-[#0B132B]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="mt-10 text-center">
            <Link
              to="/solutions"
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"
            >
              <span>See how PRESSORA adapts to your newsroom role</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Benefits & Final CTA */}
      <section className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Newsroom Impact"
            title="Why Modern Publications Standardize on PRESSORA"
          />

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {HOME_BENEFITS.map((benefit) => (
              <div
                key={benefit.title}
                className="rounded-xl border border-slate-200 bg-white p-7"
              >
                <h3 className="font-serif text-xl font-semibold text-[#0B132B]">
                  {benefit.title}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {benefit.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-16 rounded-2xl border border-slate-800 bg-[#0B132B] px-6 py-12 text-center text-white sm:px-12">
            <p className="text-xs font-semibold tracking-[0.18em] text-blue-400 uppercase">
              Ready to Modernize Your Desk
            </p>
            <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
              Transform Your Newsroom with PRESSORA.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Start configuring your editorial workspace or speak with our
              platform team about print automation, multilingual editions, and
              pricing plans.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3.5 sm:flex-row">
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white transition hover:bg-blue-500"
              >
                <span>Create Workspace</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center rounded-lg border border-slate-600 bg-transparent px-6 py-3 text-sm font-medium text-white transition hover:border-slate-400 hover:bg-slate-800/60"
              >
                Contact Sales
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default HomePage;
