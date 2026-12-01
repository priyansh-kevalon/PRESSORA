export const NAV_LINKS = [
  { label: "Home", sectionId: "top" },
  { label: "Features", sectionId: "features" },
  { label: "Solutions", sectionId: "solutions" },
  { label: "About", sectionId: "about" },
  { label: "Pricing", sectionId: "pricing" },
  { label: "Contact", sectionId: "contact" },
];

export const DEMO_PARTNERS = [
  { name: "The Meridian Chronicle", descriptor: "Daily Broadsheet", style: "serif" },
  { name: "NORDIC DISPATCH", descriptor: "International Wire", style: "sans" },
  { name: "Atlas Financial Review", descriptor: "Markets & Policy", style: "serif" },
  { name: "PACIFIC HERALD GROUP", descriptor: "Regional Syndicate", style: "sans" },
  { name: "Continental Press", descriptor: "Multi-Edition", style: "serif" },
  { name: "CIVIC LEDGER", descriptor: "Investigative Desk", style: "mono" },
];

export const FEATURES = [
  {
    id: "ai-generation",
    title: "AI News Generation",
    tag: "Drafting & Synthesis",
    description:
      "Transform verified reporter notes, press briefings, and structured wire feeds into AP-style or house-style drafts in seconds—while preserving source citations.",
    highlights: ["Source-grounded drafting", "Custom stylebook rules", "Headline & deck variants"],
  },
  {
    id: "smart-translation",
    title: "Smart Translation",
    tag: "Nuance-Preserving",
    description:
      "Localize breaking coverage across regional dialects and formal journalistic registers without losing idioms, legal accuracy, or editorial tone.",
    highlights: ["Context-aware glossaries", "Side-by-side diff review", "Proper-noun consistency"],
  },
  {
    id: "editorial-management",
    title: "Editorial Management",
    tag: "Newsroom Governance",
    description:
      "Coordinate beat reporters, copy editors, and managing desks through structured assignments, versioned revisions, and mandatory human sign-off gates.",
    highlights: ["Role-based approvals", "Immutable audit trail", "Deadline SLA tracking"],
  },
  {
    id: "newspaper-automation",
    title: "Newspaper Automation",
    tag: "Print & Digital Layout",
    description:
      "Automate column fitting, broadsheet pagination, pull-quote placement, and print-ready PDF proofs alongside synchronized web and newsletter editions.",
    highlights: ["Dynamic column fitting", "Broadsheet & tabloid grids", "Automated print proofs"],
  },
  {
    id: "multilanguage-publishing",
    title: "Multi-language Publishing",
    tag: "Synchronized Editions",
    description:
      "Publish coordinated regional and international editions simultaneously from a single master story package across web, mobile, and print.",
    highlights: ["Edition-level scheduling", "RTL & CJK typography", "Localized metadata"],
  },
  {
    id: "advanced-analytics",
    title: "Advanced Analytics",
    tag: "Editorial Intelligence",
    description:
      "Measure desk velocity, translation turnaround, reader attention depth, and edition performance across regions in one unified newsroom view.",
    highlights: ["Desk turnaround metrics", "Edition engagement", "Language reach insights"],
  },
];

export const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Research",
    subtitle: "Ingest & Verify",
    description:
      "Aggregate beat notes, wire dispatches, public filings, and archival context into structured story briefs with traceable citations.",
    deliverable: "Verified Source Brief",
  },
  {
    step: "02",
    title: "Generate",
    subtitle: "Draft & Localize",
    description:
      "Produce structured article drafts, headline options, summaries, and multi-language adaptations calibrated to your publication's stylebook.",
    deliverable: "House-Style Drafts",
  },
  {
    step: "03",
    title: "Review",
    subtitle: "Edit & Approve",
    description:
      "Editors inspect side-by-side source links, refine voice, verify factual claims, and grant explicit editorial sign-off before release.",
    deliverable: "Editor Sign-Off",
  },
  {
    step: "04",
    title: "Publish",
    subtitle: "Print & Digital",
    description:
      "Distribute simultaneously to automated broadsheet print templates, digital front pages, regional editions, and subscriber briefings.",
    deliverable: "Multi-Channel Edition",
  },
];

export const PREVIEW_STORIES = [
  {
    id: "STR-408",
    section: "Global Economy",
    headline: "Central Banks Signal Coordinated Shift on Cross-Border Settlement",
    desk: "Frankfurt & London",
    languages: ["EN", "DE", "FR", "JA"],
    wordCount: "1,180",
    stage: "Copy Approved",
    tone: "success",
  },
  {
    id: "STR-409",
    section: "Climate & Policy",
    headline: "Nordic Maritime Corridor Reaches Zero-Emission Freight Milestone",
    desk: "Oslo Bureau",
    languages: ["EN", "NO", "SV", "ES"],
    wordCount: "940",
    stage: "Editor Review",
    tone: "warning",
  },
  {
    id: "STR-410",
    section: "Technology",
    headline: "European Newsrooms Adopt Provenance Standards for Wire Archives",
    desk: "Brussels Desk",
    languages: ["EN", "FR", "NL"],
    wordCount: "810",
    stage: "Print Layout Fit",
    tone: "neutral",
  },
];

export const PREVIEW_TRANSLATIONS = [
  { language: "English (Master)", code: "EN-GB", status: "Approved", fidelity: "Master Copy", editor: "H. Vance" },
  { language: "Spanish (Iberian & LatAm)", code: "ES", status: "Approved", fidelity: "Stylebook Matched", editor: "M. Morales" },
  { language: "French (Paris Desk)", code: "FR", status: "In Review", fidelity: "Glossary Verified", editor: "C. Laurent" },
  { language: "Japanese (Tokyo Edition)", code: "JA", status: "Approved", fidelity: "Honorifics Checked", editor: "K. Sato" },
];

export const WHY_PILLARS = [
  {
    title: "Editorial Productivity",
    metric: "3.4x",
    metricLabel: "Illustrative faster brief-to-proof cycle",
    description:
      "Eliminate repetitive formatting, manual headline sizing, and copy-paste handoffs so journalists spend more time reporting.",
  },
  {
    title: "End-to-End Automation",
    metric: "14",
    metricLabel: "Illustrative automated layout & edition checks",
    description:
      "Connect intake, translation, pagination, and edition scheduling in one deterministic pipeline built for daily deadlines.",
  },
  {
    title: "Global Language Support",
    metric: "40+",
    metricLabel: "Illustrative supported newsroom locales",
    description:
      "Maintain consistent terminology, political titles, and regional tone across continents without multiplying desk overhead.",
  },
  {
    title: "Total Editorial Control",
    metric: "100%",
    metricLabel: "Human-in-the-loop publishing authority",
    description:
      "No story goes to press or digital without explicit editor approval, full revision history, and transparent source attribution.",
  },
];

export const PRICING_TIERS = [
  {
    id: "independent",
    name: "Independent Desk",
    badge: "Illustrative",
    monthlyPrice: "$149",
    annualPrice: "$119",
    description: "Designed for digital-first publications, weekly journals, and boutique editorial teams.",
    features: [
      "Up to 10 editorial seats",
      "AI house-style drafting assistant",
      "3 publishing languages included",
      "Editorial approval workflows",
      "Standard web & newsletter export",
    ],
    ctaLabel: "Start with Independent",
    featured: false,
  },
  {
    id: "newsroom",
    name: "Regional Newsroom",
    badge: "Most Popular",
    monthlyPrice: "$490",
    annualPrice: "$390",
    description: "Built for daily newspapers and multi-desk publishers balancing print deadlines and digital speed.",
    features: [
      "Up to 50 editorial seats",
      "Automated broadsheet & tabloid layout",
      "15 languages with custom glossaries",
      "Multi-desk role governance & audit logs",
      "Real-time edition analytics",
    ],
    ctaLabel: "Select Regional Plan",
    featured: true,
  },
  {
    id: "syndicate",
    name: "Global Syndicate",
    badge: "Enterprise",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    description: "Tailored infrastructure for international media groups, wire services, and multi-title networks.",
    features: [
      "Unlimited seats & regional bureaus",
      "40+ languages & RTL/CJK layout engines",
      "Dedicated stylebook model tuning",
      "Custom CMS & print press connectors",
      "Dedicated SLA & onboarding team",
    ],
    ctaLabel: "Contact Editorial Sales",
    featured: false,
  },
];

export const SAMPLE_TESTIMONIALS = [
  {
    quote:
      "Moving our morning edition prep into a single AI-assisted pipeline cut layout handoffs in half while keeping our senior copy desk firmly in charge of every word.",
    author: "Elena Rostova",
    role: "Sample Persona — Managing Editor, The Meridian Chronicle (Demo)",
    edition: "Daily Print & Digital",
  },
  {
    quote:
      "Having our regional glossaries enforced automatically across four languages means our Brussels and Madrid bureaus publish together without losing nuance.",
    author: "Tomas Lindqvist",
    role: "Sample Persona — Head of International Desks, Nordic Dispatch (Demo)",
    edition: "Multi-Language Wire",
  },
  {
    quote:
      "Editors trust the workflow because every generated paragraph links directly back to the reporter's source notes and cannot bypass final sign-off.",
    author: "Priya Nair",
    role: "Sample Persona — VP of Editorial Operations, Atlas Review (Demo)",
    edition: "Enterprise Publishing",
  },
];

export const FAQ_ITEMS = [
  {
    question: "Does PRESSORA publish articles automatically without human editors?",
    answer:
      "No. PRESSORA is built around strict human-in-the-loop editorial control. Every AI-assisted draft, translation, and print layout requires explicit sign-off from authorized editors before it can be scheduled or published.",
  },
  {
    question: "How does PRESSORA enforce our publication's house stylebook?",
    answer:
      "Each newsroom configures its own style rules—covering AP/house conventions, prohibited phrasing, citation formatting, and regional terminology glossaries—which guide drafting and translation consistently across desks.",
  },
  {
    question: "Can PRESSORA handle both print newspaper pagination and digital editions?",
    answer:
      "Yes. Story packages are structured once and automatically adapted for broadsheet/tabloid column grids as well as web front pages and subscriber briefings.",
  },
  {
    question: "How does Smart Translation protect journalistic accuracy?",
    answer:
      "Translations use locked proper-noun and institutional glossaries, side-by-side comparison views, and register controls so political titles, quotes, and financial figures remain accurate across languages.",
  },
  {
    question: "What stage of development is the current PRESSORA workspace in?",
    answer:
      "This release represents the foundational frontend and MERN architecture phase. Live backend health monitoring is active, while full authentication, AI pipeline integrations, and persistent newsroom modules are planned for upcoming phases.",
  },
];
