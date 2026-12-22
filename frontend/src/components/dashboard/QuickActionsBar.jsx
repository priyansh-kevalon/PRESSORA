import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  Image,
  Layers,
  LayoutTemplate,
  MessageSquareText,
  Newspaper,
  Rss,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";

const ADMIN_SHORTCUTS = [
  {
    label: "Manage Users",
    description: "Roles, staff access & invites",
    to: "/dashboard/users",
    icon: Users,
  },
  {
    label: "Organization Settings",
    description: "Policies & workspace profile",
    to: "/dashboard/settings/organization",
    icon: Settings,
  },
  {
    label: "Manage Newspapers",
    description: "Publications & desk sections",
    to: "/dashboard/newspapers",
    icon: Newspaper,
  },
  {
    label: "Manage Articles",
    description: "Organization story directory",
    to: "/dashboard/articles",
    icon: FileText,
  },
  {
    label: "Media Library",
    description: "Organization asset archive",
    to: "/dashboard/media",
    icon: Image,
  },
  {
    label: "Organization Management",
    description: "Roster overview & desk audit",
    to: "/dashboard/newsroom",
    icon: Building2,
  },
];

const buildEditorShortcuts = (recentEditionId = "") => [
  {
    label: "Review Articles",
    description: "Approve or request changes",
    to: "/dashboard/review",
    icon: ClipboardCheck,
  },
  {
    label: "Manage Articles",
    description: "Browse organization desk copy",
    to: "/dashboard/articles",
    icon: FileText,
  },
  {
    label: "Manage Editions",
    description: "Plan & schedule print issues",
    to: "/dashboard/editions",
    icon: Layers,
  },
  {
    label: "Newspaper Page Designer",
    description: recentEditionId
      ? "Open latest edition layout"
      : "Select an edition layout",
    to: recentEditionId
      ? `/dashboard/editions/${recentEditionId}/pages`
      : "/dashboard/editions",
    icon: LayoutTemplate,
  },
  {
    label: "AI Newsroom",
    description: "Drafting, proofing & SEO",
    to: "/dashboard/ai-newsroom",
    icon: Sparkles,
  },
  {
    label: "Media Library",
    description: "Photos & print assets",
    to: "/dashboard/media",
    icon: Image,
  },
];


const REPORTER_SHORTCUTS = [
  {
    label: "Create Article",
    description: "Start a new draft",
    action: "create-article",
    icon: FilePlus2,
  },
  {
    label: "My Articles",
    description: "Edit and track your stories",
    to: "/dashboard/articles?mine=true",
    icon: FileText,
    iconTint: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  {
    label: "My Drafts",
    description: "Continue unfinished drafts",
    to: "/dashboard/articles?status=Draft&mine=true",
    icon: FilePlus2,
    iconTint: "bg-slate-100 text-slate-700 ring-slate-200",
  },
  {
    label: "Submitted",
    description: "Stories awaiting editorial review",
    to: "/dashboard/articles?status=Submitted&mine=true",
    icon: Newspaper,
    iconTint: "bg-sky-50 text-sky-700 ring-sky-100",
  },
  {
    label: "Changes Requested",
    description: "Review feedback to address",
    to: "/dashboard/articles?status=Changes+Requested&mine=true",
    icon: MessageSquareText,
    iconTint: "bg-orange-50 text-orange-700 ring-orange-100",
  },
  {
    label: "Approved / Published",
    description: "See approved and published work",
    to: "/dashboard/articles?status=Approved&mine=true",
    icon: Image,
    iconTint: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  },
];
const JOURNALIST_SHORTCUTS = [
  {
    label: "Create Article",
    description: "Start a new personal draft",
    action: "create-article",
    icon: FilePlus2,
  },
  {
    label: "My Articles",
    description: "Edit & submit your stories",
    to: "/dashboard/articles",
    icon: FileText,
    iconTint: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  {
    label: "AI Article Assistant",
    description: "Drafting, research & SEO tools",
    to: "/dashboard/ai-newsroom",
    icon: Sparkles,
    iconTint: "bg-indigo-50 text-indigo-700 ring-indigo-100",
  },
  {
    label: "News Sources",
    description: "Verified feeds & wire beats",
    to: "/dashboard/news-sources",
    icon: Rss,
    iconTint: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  },
  {
    label: "Collected News",
    description: "Incoming story leads & briefs",
    to: "/dashboard/collected-news",
    icon: Newspaper,
    iconTint: "bg-sky-50 text-sky-700 ring-sky-100",
  },
  {
    label: "My Feedback",
    description: "Reviews & changes requested",
    to: "/dashboard/articles?status=Changes+Requested",
    icon: MessageSquareText,
    iconTint: "bg-orange-50 text-orange-700 ring-orange-100",
  },
];

const ROLE_SUBTITLES = {
  Admin: "Administrative shortcuts across organization governance and resources",
  Editor:
    "Editorial desk shortcuts for article review, edition planning, and page production",
  ChiefEditor:
    "Senior editorial shortcuts for article review, edition planning, verification, and page production",
  "Chief Editor":
    "Senior editorial shortcuts for article review, edition planning, verification, and page production",
  Journalist:
    "Personal reporting shortcuts for drafting stories, wire feeds, and editor feedback",
  Reporter:
    "Reporter shortcuts for drafting stories, submitting for review, and tracking editorial feedback",
};

const ShortcutCard = ({ item, hasOrganization, onCreateArticle }) => {
  const Icon = item.icon;

  if (item.action === "create-article") {
    return (
      <button
        type="button"
        disabled={!hasOrganization}
        onClick={onCreateArticle}
        className="group flex flex-col justify-between rounded-xl border border-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#122044] to-[#1A2E63] p-4 text-left text-white shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-blue-200 ring-1 ring-white/15 transition group-hover:bg-white/20">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <ArrowRight
            className="h-4 w-4 text-blue-200/80 transition group-hover:translate-x-0.5 group-hover:text-white"
            aria-hidden="true"
          />
        </div>
        <div className="mt-3.5">
          <p className="text-xs font-semibold tracking-tight text-white">
            {item.label}
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
            {item.description}
          </p>
        </div>
      </button>
    );
  }

  return (
    <Link
      to={item.to}
      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:bg-blue-50/35 hover:shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-lg ring-1 transition group-hover:ring-blue-200 ${
            item.iconTint || "bg-slate-50 text-blue-700 ring-slate-200"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <ArrowRight
          className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-700"
          aria-hidden="true"
        />
      </div>
      <div className="mt-3.5">
        <p className="text-xs font-semibold tracking-tight text-[#0B132B]">
          {item.label}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
          {item.description}
        </p>
      </div>
    </Link>
  );
};

const QuickActionsBar = ({
  onCreateArticle,
  hasOrganization,
  recentEditionId = "",
  role = "Journalist",
}) => {
  const isSeniorEditorialRole =
    role === "Editor" || role === "Chief Editor" || role === "ChiefEditor";
  const shortcuts =
    role === "Admin"
      ? ADMIN_SHORTCUTS
      : isSeniorEditorialRole
        ? buildEditorShortcuts(recentEditionId)
        : role === "Reporter"
          ? REPORTER_SHORTCUTS
          : JOURNALIST_SHORTCUTS;

  const showHeaderCreateButton = isSeniorEditorialRole && Boolean(onCreateArticle);

  return (
    <section
      aria-label="Quick Actions"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Quick Actions
          </h2>
          <p className="text-xs text-slate-500">
            {ROLE_SUBTITLES[role] || ROLE_SUBTITLES.Journalist}
          </p>
        </div>

        {showHeaderCreateButton && (
          <button
            type="button"
            disabled={!hasOrganization}
            onClick={onCreateArticle}
            className="inline-flex items-center gap-2 self-start rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-blue-400" />
            <span>Create Article</span>
          </button>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {shortcuts.map((item) => (
          <ShortcutCard
            key={item.label}
            item={item}
            hasOrganization={hasOrganization}
            onCreateArticle={onCreateArticle}
          />
        ))}
      </div>
    </section>
  );
};

export default QuickActionsBar;
