import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Cpu,
  Eye,
  ShieldCheck,
  Target,
} from "lucide-react";
import PageHero from "../components/common/PageHero.jsx";
import SectionHeader from "../components/common/SectionHeader.jsx";
import {
  ABOUT_CORE_VALUES,
  ABOUT_TECH_PILLARS,
  WHY_CHOOSE_PRESSORA,
} from "../data/aboutData.js";
import printEditionImg from "../assets/print-edition.jpg";

const AboutPage = () => (
  <>
    <PageHero
      eyebrow="About PRESSORA"
      title="Technology Built to Protect Journalistic Rigor and Speed"
      description="PRESSORA is an AI-powered newspaper automation and editorial management platform engineered for publications that refuse to compromise between deadline velocity and human editorial accountability."
      actions={
        <>
          <Link
            to="/features"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-medium text-white transition hover:bg-blue-500"
          >
            <span>Explore Features</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/contact"
            className="inline-flex items-center rounded-lg border border-slate-600 px-5 py-3 text-sm font-medium text-white transition hover:border-slate-400"
          >
            Contact Our Team
          </Link>
        </>
      }
    />

    {/* Company Overview */}
    <section className="border-b border-slate-200 bg-white py-16 lg:py-20">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-6">
          <p className="text-xs font-semibold tracking-[0.18em] text-blue-700 uppercase">
            Company Overview
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#0B132B] sm:text-4xl">
            Bridging Classic Broadsheet Craft and Modern AI Infrastructure
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            News organizations face unprecedented pressure: shrinking production
            windows, growing multilingual audiences, and complex print-plus-digital
            distribution schedules. Generic AI tools treat news like marketing
            copy—ignoring source provenance, stylebooks, and copy-desk sign-off.
          </p>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            PRESSORA was architected specifically for newsrooms. From structured
            reporting intake and glossary-locked translation to deterministic
            broadsheet pagination and press-ready PDF generation, every module
            respects how professional journalism actually works.
          </p>
        </div>

        <div className="lg:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-2.5 shadow-md">
            <div className="aspect-[4/3] overflow-hidden rounded-xl">
              <img
                src={printEditionImg}
                alt="Freshly printed broadsheet newspapers and typographic proofs in a print studio"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>

    {/* Mission & Vision */}
    <section className="border-b border-slate-200 bg-slate-50 py-16 lg:py-20">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 md:grid-cols-2 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4 }}
          className="rounded-2xl border border-slate-200 bg-white p-8"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-serif text-2xl font-semibold text-[#0B132B]">
            Our Mission
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Empower newsrooms of every size to report faster, translate
            accurately, and automate print and digital production while keeping
            verifiable facts and human editorial judgment at the center of every
            edition.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="rounded-2xl border border-slate-200 bg-white p-8"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <Eye className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-serif text-2xl font-semibold text-[#0B132B]">
            Our Vision
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            A global media ecosystem where independent local, regional, and
            international publications thrive operationally—delivering trusted,
            multilingual journalism across print and digital formats without
            technical bottlenecks.
          </p>
        </motion.div>
      </div>
    </section>

    {/* Technology */}
    <section className="bg-navy-grid border-b border-slate-800 bg-[#0B132B] py-16 text-white lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Technology Architecture"
          title="Engineered for Production Newsroom Reliability"
          description="Every layer of PRESSORA is built around modularity, clean separation of concerns, and deterministic publishing pipelines."
          dark
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          {ABOUT_TECH_PILLARS.map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-xl border border-slate-800 bg-[#132043]/75 p-6"
            >
              <div className="flex items-center gap-3">
                <Cpu className="h-5 w-5 text-blue-400" aria-hidden="true" />
                <h3 className="font-serif text-xl font-semibold text-white">
                  {pillar.title}
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                {pillar.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* Core Values */}
    <section className="border-b border-slate-200 bg-white py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Core Values"
          title="Principles Guiding Every Feature We Build"
        />

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ABOUT_CORE_VALUES.map((value) => (
            <div
              key={value.title}
              className="rounded-xl border border-slate-200 bg-slate-50 p-6"
            >
              <ShieldCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h3 className="mt-4 font-serif text-lg font-semibold text-[#0B132B]">
                {value.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {value.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* Why Choose PRESSORA */}
    <section className="bg-slate-50 py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Why Choose PRESSORA"
          title="Designed Around Real Editorial Deadlines"
        />

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {WHY_CHOOSE_PRESSORA.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-7 shadow-2xs"
            >
              <Compass className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h3 className="mt-4 font-serif text-xl font-semibold text-[#0B132B]">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <Link
            to="/register"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#132043]"
          >
            <span>Get Started with PRESSORA</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  </>
);

export default AboutPage;
