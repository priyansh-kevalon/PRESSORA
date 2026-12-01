import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, Columns3, Languages, Layers } from "lucide-react";
import SectionHeader from "../common/SectionHeader.jsx";
import {
  PREVIEW_STORIES,
  PREVIEW_TRANSLATIONS,
} from "../../data/landingData.js";

const PREVIEW_TABS = [
  { id: "desk", label: "Editorial Desk", icon: Layers },
  { id: "translations", label: "Translation Matrix", icon: Languages },
  { id: "layout", label: "Print & Digital Layout", icon: Columns3 },
];

const TONE_BADGES = {
  success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  neutral: "bg-stone-500/20 text-stone-200 border-stone-600",
};

const PlatformPreviewSection = () => {
  const [activeTab, setActiveTab] = useState("desk");

  return (
    <section
      id="platform-preview"
      className="scroll-mt-20 border-b border-stone-800 bg-[#111315] py-20 text-stone-100 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Platform Preview"
          title="One Unified Command Desk for Editorial, Translation, and Print"
          description="Explore how desks coordinate stories, multi-language localization, and broadsheet pagination in real time. Shown below with illustrative sample interface data."
          dark
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
          className="mt-12 overflow-hidden rounded-2xl border border-stone-800 bg-[#181B1F] shadow-2xl"
        >
          <div className="flex flex-col justify-between gap-4 border-b border-stone-800 px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-stone-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-stone-600" />
                <span className="h-2.5 w-2.5 rounded-full bg-stone-600" />
              </div>
              <span className="font-mono text-xs text-stone-400">
                pressora.newsroom / edition-control
              </span>
            </div>

            <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-stone-700 bg-stone-900 px-3 py-1 text-[11px] font-medium text-stone-300 sm:self-auto">
              <Clock className="h-3 w-3 text-rose-400" />
              Illustrative Preview &bull; Sample Interface Data
            </span>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-stone-800 bg-[#14171A] px-5 py-3">
            {PREVIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                    selected
                      ? "bg-white text-[#111315]"
                      : "text-stone-400 hover:bg-stone-800 hover:text-stone-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-7">
            {activeTab === "desk" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-stone-800 bg-[#121417] p-4">
                    <p className="text-xs text-stone-400">Morning Edition Queue</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-white">
                      24 Stories
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-400">
                      18 approved for press (sample)
                    </p>
                  </div>
                  <div className="rounded-xl border border-stone-800 bg-[#121417] p-4">
                    <p className="text-xs text-stone-400">Active Language Editions</p>
                    <p className="mt-1 font-serif text-2xl font-semibold text-white">
                      6 Locales
                    </p>
                    <p className="mt-1 text-[11px] text-stone-400">
                      EN, ES, FR, DE, JA, NO
                    </p>
                  </div>
                  <div className="rounded-xl border border-stone-800 bg-[#121417] p-4">
                    <p className="text-xs text-stone-400">Next Print Cutoff</p>
                    <p className="mt-1 font-mono text-2xl font-semibold text-white">
                      22:30 UTC
                    </p>
                    <p className="mt-1 text-[11px] text-amber-300">
                      A1 &amp; Business sections locking
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-stone-800">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-800 bg-[#121417] text-xs font-medium text-stone-400">
                        <th className="px-4 py-3">ID</th>
                        <th className="px-4 py-3">Headline &amp; Section</th>
                        <th className="px-4 py-3">Desk</th>
                        <th className="px-4 py-3">Languages</th>
                        <th className="px-4 py-3">Words</th>
                        <th className="px-4 py-3">Stage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-800/80">
                      {PREVIEW_STORIES.map((story) => (
                        <tr key={story.id} className="hover:bg-stone-800/30">
                          <td className="px-4 py-3.5 font-mono text-xs text-stone-400">
                            {story.id}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-white">{story.headline}</p>
                            <p className="mt-0.5 text-xs text-stone-400">
                              {story.section}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-stone-300">
                            {story.desk}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap gap-1">
                              {story.languages.map((lang) => (
                                <span
                                  key={lang}
                                  className="rounded border border-stone-700 bg-stone-900 px-1.5 py-0.5 font-mono text-[10px] text-stone-300"
                                >
                                  {lang}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-stone-300">
                            {story.wordCount}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                TONE_BADGES[story.tone]
                              }`}
                            >
                              {story.stage}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === "translations" && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {PREVIEW_TRANSLATIONS.map((row) => (
                  <div
                    key={row.code}
                    className="flex items-start justify-between rounded-xl border border-stone-800 bg-[#121417] p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-stone-800 px-2 py-0.5 font-mono text-xs text-stone-200">
                          {row.code}
                        </span>
                        <h3 className="text-sm font-semibold text-white">
                          {row.language}
                        </h3>
                      </div>
                      <p className="mt-2 text-xs text-stone-400">
                        Verification: <span className="text-stone-200">{row.fidelity}</span>
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        Assigned Desk Lead: {row.editor}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        row.status === "Approved"
                          ? TONE_BADGES.success
                          : TONE_BADGES.warning
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeTab === "layout" && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-xl border border-stone-800 bg-[#FAF8F5] p-5 text-[#111315] lg:col-span-7">
                  <div className="flex items-center justify-between border-b-2 border-[#111315] pb-2">
                    <span className="font-serif text-lg font-bold tracking-tight">
                      ILLUSTRATIVE BROADSHEET A1
                    </span>
                    <span className="font-mono text-[11px] text-stone-600">
                      6-COLUMN GRID &bull; 98% FIT
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-6 gap-3">
                    <div className="col-span-4 rounded border border-stone-300 bg-white p-3">
                      <p className="text-[10px] font-semibold tracking-wider text-rose-800 uppercase">
                        Lead Package &bull; Col 1-4
                      </p>
                      <p className="mt-1 font-serif text-base font-bold leading-snug">
                        Central Banks Signal Coordinated Shift on Cross-Border Settlement
                      </p>
                      <div className="mt-2 space-y-1.5">
                        <div className="h-2 w-full rounded bg-stone-200" />
                        <div className="h-2 w-11/12 rounded bg-stone-200" />
                        <div className="h-2 w-10/12 rounded bg-stone-200" />
                      </div>
                    </div>
                    <div className="col-span-2 rounded border border-stone-300 bg-white p-3">
                      <p className="text-[10px] font-semibold tracking-wider text-stone-500 uppercase">
                        Briefs &bull; Col 5-6
                      </p>
                      <div className="mt-2 space-y-2">
                        <div className="h-12 rounded bg-stone-100" />
                        <div className="h-2 w-full rounded bg-stone-200" />
                        <div className="h-2 w-4/5 rounded bg-stone-200" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-stone-800 bg-[#121417] p-5 lg:col-span-5">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-rose-400 uppercase">
                      Automated Pagination Checks
                    </p>
                    <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                      Print &amp; Web Synchronized
                    </h3>
                    <p className="mt-2 text-sm text-stone-400">
                      Column overflow, headline kerning, and localized edition
                      inserts are validated automatically before proof export.
                    </p>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-xs text-stone-300">
                    <li className="flex items-center justify-between border-b border-stone-800 pb-2">
                      <span>Column overflow check</span>
                      <span className="font-mono text-emerald-400">PASS</span>
                    </li>
                    <li className="flex items-center justify-between border-b border-stone-800 pb-2">
                      <span>CMYK high-res proof ready</span>
                      <span className="font-mono text-emerald-400">PASS</span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Digital front-page parity</span>
                      <span className="font-mono text-emerald-400">SYNCED</span>
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default PlatformPreviewSection;
