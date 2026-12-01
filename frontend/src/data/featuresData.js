export const FEATURES_LIST = [
  {
    id: "ai-news-generation",
    category: "Editorial Creation",
    title: "AI News Generation",
    summary:
      "Convert structured beat notes, press releases, and verified wire feeds into publication-ready drafts aligned with your house stylebook.",
    details:
      "Designed around journalist source grounding rather than open-ended generation. Every draft cites the exact reporter notes or official documents supplied by the desk, preserving factual accuracy and editorial voice.",
    capabilities: [
      "Source-grounded article drafting from reporter briefs",
      "Configurable AP, Reuters, or custom house stylebook rules",
      "Multiple headline, subhead, and deck suggestions per story",
      "Quote attribution tracking tied to original source files",
    ],
    outputLabel: "House-Style Story Draft",
  },
  {
    id: "ai-summarization",
    category: "Editorial Creation",
    title: "AI Summarization",
    summary:
      "Distill lengthy investigative reports, legislative transcripts, and court filings into crisp newsroom briefs and reader takeaways.",
    details:
      "Help beat reporters digest 100-page public records rapidly while generating structured front-page bullet summaries, newsletter digests, and mobile push abstracts from approved long-form articles.",
    capabilities: [
      "Long-document briefing extraction for reporters",
      "Key-takeaway bullet boxes for long-form digital stories",
      "Edition-ready newsletter & morning briefing abstracts",
      "Configurable word-count ceilings for print sidebars",
    ],
    outputLabel: "Executive & Reader Briefs",
  },
  {
    id: "smart-translation",
    category: "Localization",
    title: "Smart Translation",
    summary:
      "Translate breaking reporting across languages while locking proper nouns, institutional titles, and regional journalistic tone.",
    details:
      "Generic machine translation erodes legal precision and cultural nuance. PRESSORA enforces publication-level glossaries and provides side-by-side comparison views for bilingual desk editors.",
    capabilities: [
      "Locked proper-noun, ministry, and corporate glossaries",
      "Side-by-side source and localized copy diff editor",
      "Formal journalistic register controls by region",
      "Automated currency, date, and measurement localization",
    ],
    outputLabel: "Glossary-Locked Translation",
  },
  {
    id: "editorial-management",
    category: "Governance",
    title: "Editorial Management",
    summary:
      "Coordinate assignments, copy editing, legal review, and final managing-editor sign-off in one auditable workspace.",
    details:
      "Keep every desk synchronized on tight daily deadlines. Clear role permissions ensure drafts cannot move to press or digital publication without authorized editorial sign-off.",
    capabilities: [
      "Structured story pitches, beat assignments, and SLA timers",
      "Multi-stage approval gates (Reporter → Copy Desk → Managing Editor)",
      "Full revision history and line-level editorial comments",
      "Conflict-free simultaneous desk collaboration",
    ],
    outputLabel: "Audited Approval Trail",
  },
  {
    id: "newspaper-automation",
    category: "Print Production",
    title: "Newspaper Automation",
    summary:
      "Automate column fitting, story placement, pull-quote framing, and edition pagination across broadsheet and tabloid formats.",
    details:
      "Eliminate late-night manual reflow bottlenecks. PRESSORA maps approved story packages onto reusable page templates and flags text overflow before proof sign-off.",
    capabilities: [
      "Rule-based broadsheet & tabloid grid population",
      "Automated headline sizing and copy-fit alerts",
      "Smart caption, byline, and pull-quote placement",
      "Section-by-section edition lock management",
    ],
    outputLabel: "Paginated Edition Layout",
  },
  {
    id: "multi-language-publishing",
    category: "Global Distribution",
    title: "Multi-language Publishing",
    summary:
      "Coordinate simultaneous web, mobile, and print releases across regional and international language editions from one master story.",
    details:
      "Manage parent-child story relationships across continents so corrections or breaking updates to the master story propagate cleanly to localized desks for review.",
    capabilities: [
      "Master-to-regional edition synchronization",
      "Native support for LTR, RTL, and CJK typography",
      "Time-zone aware edition scheduling per market",
      "Instant update alerts across linked translations",
    ],
    outputLabel: "Synchronized Regional Editions",
  },
  {
    id: "seo-optimization",
    category: "Audience Growth",
    title: "SEO Optimization",
    summary:
      "Generate search-informed headlines, structured schema metadata, and clean canonical URLs without compromising editorial integrity.",
    details:
      "Bridge newsroom standards and search discoverability. Suggests descriptive meta titles, news-sitemap tags, and topic entity links tailored to digital readership.",
    capabilities: [
      "News-specific meta title and description suggestions",
      "Structured NewsArticle JSON-LD schema generation",
      "Topic entity tagging and internal archive cross-linking",
      "Readability and headline clarity checks",
    ],
    outputLabel: "Search-Ready Metadata",
  },
  {
    id: "analytics",
    category: "Intelligence",
    title: "Analytics",
    summary:
      "Track desk turnaround velocity, edition completion readiness, translation throughput, and reader engagement across regions.",
    details:
      "Give managing editors and publishers real operational visibility—identifying where copy bottlenecks happen before deadline and which beats resonate across languages.",
    capabilities: [
      "Desk-by-desk cycle time and deadline adherence metrics",
      "Edition readiness and approval bottleneck tracking",
      "Cross-language readership and attention-depth insights",
      "Exportable operational reports for editorial leadership",
    ],
    outputLabel: "Newsroom Performance Telemetry",
  },
  {
    id: "pdf-newspaper-generation",
    category: "Print Production",
    title: "PDF Newspaper Generation",
    summary:
      "Export press-calibrated CMYK PDFs and crisp digital e-paper editions directly from approved newsroom layouts.",
    details:
      "Deliver print-ready files meeting commercial press specifications alongside lightweight interactive PDFs for digital subscribers and institutional archives.",
    capabilities: [
      "CMYK press-ready PDF/X output with bleed and crop marks",
      "High-speed e-paper digital replica generation",
      "Automated font embedding and image DPI validation",
      "Archival issue packaging for long-term indexing",
    ],
    outputLabel: "Press-Ready & E-Paper PDF",
  },
];
