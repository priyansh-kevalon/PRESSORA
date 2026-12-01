export const PRICING_PLANS = [
  {
    id: "starter-desk",
    name: "Starter Desk",
    badge: "Illustrative Tier",
    monthlyPrice: "$149",
    annualPrice: "$119",
    description:
      "Built for independent digital publications, niche journals, and boutique editorial desks.",
    ctaLabel: "Start with Starter Desk",
    highlighted: false,
    features: [
      "Up to 10 editorial team seats",
      "AI News Generation & Summarization",
      "Up to 3 publishing languages",
      "SEO metadata & NewsArticle schema",
      "Role-based editorial approval gates",
      "Standard digital & PDF brief export",
    ],
  },
  {
    id: "newsroom-pro",
    name: "Newsroom Pro",
    badge: "Most Popular (Illustrative)",
    monthlyPrice: "$490",
    annualPrice: "$390",
    description:
      "Designed for daily newspapers and growing digital media companies managing multi-desk deadlines.",
    ctaLabel: "Choose Newsroom Pro",
    highlighted: true,
    features: [
      "Up to 50 editorial team seats",
      "Everything in Starter Desk",
      "Up to 15 languages with locked glossaries",
      "Automated broadsheet & tabloid pagination",
      "Press-ready CMYK & e-paper PDF generation",
      "Desk velocity & readership analytics",
    ],
  },
  {
    id: "global-enterprise",
    name: "Global Syndicate",
    badge: "Custom Illustrative",
    monthlyPrice: "Custom",
    annualPrice: "Custom",
    description:
      "Tailored infrastructure for national dailies, news agencies, and international publishing groups.",
    ctaLabel: "Request Enterprise Quote",
    highlighted: false,
    features: [
      "Unlimited seats, desks, and regional bureaus",
      "40+ languages with RTL & CJK layout support",
      "Dedicated house-stylebook configuration",
      "Custom CMS, wire feed, and print press APIs",
      "Dedicated onboarding & editorial SLA",
      "Private cloud or VPC deployment options",
    ],
  },
];

export const PLAN_COMPARISON = [
  {
    category: "Editorial Team & Governance",
    rows: [
      { feature: "Included editorial seats", starter: "Up to 10", pro: "Up to 50", enterprise: "Unlimited" },
      { feature: "Multi-stage approval gates", starter: "Included", pro: "Included", enterprise: "Custom Workflows" },
      { feature: "Full edit & sign-off audit trail", starter: "30 days", pro: "1 year", enterprise: "Unlimited" },
    ],
  },
  {
    category: "AI & Multilingual Publishing",
    rows: [
      { feature: "AI News Generation & Summarization", starter: "Included", pro: "Included", enterprise: "Custom Style Models" },
      { feature: "Smart Translation languages", starter: "Up to 3", pro: "Up to 15", enterprise: "40+ Languages" },
      { feature: "Custom terminology glossaries", starter: "Basic", pro: "Desk-wide", enterprise: "Global Syndicate" },
    ],
  },
  {
    category: "Print, PDF & Distribution",
    rows: [
      { feature: "SEO metadata & NewsArticle schema", starter: "Included", pro: "Included", enterprise: "Included" },
      { feature: "Automated newspaper pagination", starter: "—", pro: "Broadsheet & Tabloid", enterprise: "Multi-Title Grids" },
      { feature: "PDF Newspaper Generation", starter: "Digital Digest", pro: "CMYK Press & E-Paper", enterprise: "Custom Print Specs" },
    ],
  },
];

export const PRICING_FAQS = [
  {
    question: "Are the prices shown final production rates?",
    answer:
      "No. All listed figures are illustrative planning tiers while PRESSORA completes commercial packaging. Final pricing scales with editorial seats, monthly edition volume, and language count.",
  },
  {
    question: "Can we switch plans as our newsroom grows?",
    answer:
      "Yes. Publications can upgrade between tiers as additional regional desks, language editions, or print titles are onboarded.",
  },
  {
    question: "Does PRESSORA charge per-word fees for editorial revisions?",
    answer:
      "Plans are structured around predictable newsroom seats and edition capacity so copy desks never hesitate to refine, re-edit, or regenerate headline options before deadline.",
  },
  {
    question: "Is human editorial approval enforced across every tier?",
    answer:
      "Yes. Role-based sign-off gates are standard across all PRESSORA plans—no story can bypass editorial review.",
  },
];
