import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FileText,
  Globe,
  ShieldCheck,
} from "lucide-react";
import newsroomDeskImg from "../../assets/newsroom-desk.jpg";

const HeroSection = () => {
  const handleExploreClick = (event) => {
    event.preventDefault();
    const el = document.getElementById("platform-preview");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section className="relative overflow-hidden border-b border-stone-200 bg-[#FAF8F5]">
      <div className="bg-editorial-grid pointer-events-none absolute inset-0 opacity-70" />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-white/70 to-transparent"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-20 sm:px-6 lg:px-8 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-800" aria-hidden="true" />
              <span>AI-Powered Newsroom &amp; Editorial Automation</span>
            </div>

            <h1 className="mt-6 font-serif text-4xl leading-[1.08] font-semibold tracking-tight text-[#111315] sm:text-5xl lg:text-[3.5rem]">
              The Future of News Publishing Starts Here.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-stone-600 sm:text-lg">
              PRESSORA unifies AI-assisted news drafting, nuanced multi-language
              translation, editorial approvals, and automated broadsheet layout
              into one disciplined newsroom platform—built for speed without
              surrendering journalistic control.
            </p>

            <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:items-center">
              <Link
                to="/get-started"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#111315] px-6 py-3.5 text-sm font-medium text-white shadow-sm transition hover:bg-stone-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-800 focus-visible:ring-offset-2"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <a
                href="#platform-preview"
                onClick={handleExploreClick}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-6 py-3.5 text-sm font-medium text-stone-800 transition hover:border-stone-400 hover:bg-stone-50"
              >
                <Compass className="h-4 w-4 text-rose-800" aria-hidden="true" />
                <span>Explore Platform</span>
              </a>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 border-t border-stone-200/90 pt-6 sm:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" />
                <div>
                  <p className="text-xs font-semibold text-[#111315]">Human Sign-Off</p>
                  <p className="mt-0.5 text-xs text-stone-500">Mandatory desk approvals</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" />
                <div>
                  <p className="text-xs font-semibold text-[#111315]">Multi-Language</p>
                  <p className="mt-0.5 text-xs text-stone-500">Glossary-locked editions</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" />
                <div>
                  <p className="text-xs font-semibold text-[#111315]">Print &amp; Digital</p>
                  <p className="mt-0.5 text-xs text-stone-500">Automated column proofs</p>
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12, ease: "easeOut" }}
            className="relative lg:col-span-6"
          >
            <div className="relative overflow-hidden rounded-2xl border border-stone-300/90 bg-white p-2.5 shadow-xl shadow-stone-900/5">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-stone-200">
                <img
                  src={newsroomDeskImg}
                  alt="Sunlit modern editorial newsroom desk with broadsheet layout proof and typography monitor"
                  className="h-full w-full object-cover object-center"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111315]/55 via-transparent to-transparent"
                  aria-hidden="true"
                />
              </div>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.35 }}
                className="relative mx-2 -mt-14 mb-2 rounded-xl border border-stone-200 bg-white/95 p-4 shadow-lg backdrop-blur-md sm:mx-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-medium tracking-wider text-rose-800 uppercase">
                      Morning Edition A1
                    </span>
                    <span className="text-stone-300">&bull;</span>
                    <span className="text-[11px] text-stone-500">
                      Illustrative Workflow Snapshot
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    Desk Ready
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 text-left">
                  <div>
                    <p className="text-[11px] text-stone-500">Active Desk</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#111315] sm:text-sm">
                      Global Policy
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-stone-500">Editions Synced</p>
                    <p className="mt-0.5 font-mono text-xs font-semibold text-[#111315] sm:text-sm">
                      EN / ES / FR / JA
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-stone-500">Print Fit</p>
                    <p className="mt-0.5 text-xs font-semibold text-[#111315] sm:text-sm">
                      6-Col Broadsheet
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
