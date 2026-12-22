import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  FileImage,
  Globe,
  Layers,
  MailPlus,
  MapPin,
  Newspaper,
  Settings,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import OverviewStatCards from "./OverviewStatCards.jsx";
import SafeMediaImage from "../common/SafeMediaImage.jsx";
import QuickActionsBar from "./QuickActionsBar.jsx";
import TeamActivityAnalyticsCard from "./TeamActivityAnalyticsCard.jsx";
import ArticleActivityChart from "./ArticleActivityChart.jsx";
import ActivityTimeline from "./ActivityTimeline.jsx";
import BharatFilterBar from "./BharatFilterBar.jsx";
import useBharatMetaFilters from "../../hooks/useBharatMetaFilters.js";
import {
  buildAdminBharatSummary,
  filterNewspapersByBharatMeta,
} from "../../utils/bharatMeta.js";

const ROLE_ORDER = ["Admin", "Editor", "Journalist"];

const formatFileSize = (bytes = 0) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = Math.round(bytes / 1024);
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString();
};

const buildRoleHint = (members = []) => {
  const activeMembers = (members || []).filter(
    (m) => String(m?.status || "active").toLowerCase() === "active"
  );
  if (activeMembers.length === 0) return "";
  return ROLE_ORDER.map((roleName) => {
    const count = activeMembers.filter((m) => m.role === roleName).length;
    return `${count} ${roleName}`;
  }).join(" · ");
};

const INVITATION_STATUS_STYLE = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  accepted: "border-emerald-200 bg-emerald-50 text-emerald-800",
  expired: "border-slate-200 bg-slate-100 text-slate-600",
  cancelled: "border-rose-200 bg-rose-50 text-rose-700",
};

const AdminDashboardWorkspace = ({
  overview,
  workflow,
  activities = [],
  members = [],
  invitations = [],
  newspapers = [],
  mediaSummary = { total: 0, assets: [] },
  activeOrganization,
  hasOrganization,
}) => {
  const {
    states,
    districts,
    languages,
    filters: bharatFilters,
    hasActiveFilters: hasBharatFilters,
    setLanguage: setBharatLanguage,
    setState: setBharatState,
    setDistrict: setBharatDistrict,
    resetFilters: resetBharatFilters,
  } = useBharatMetaFilters();

  const filteredNewspapers = useMemo(
    () => filterNewspapersByBharatMeta(newspapers, bharatFilters, languages),
    [newspapers, bharatFilters, languages]
  );

  const bharatSummary = useMemo(
    () => buildAdminBharatSummary(filteredNewspapers, languages),
    [filteredNewspapers, languages]
  );

  const activeMembers = (members || []).filter(
    (m) => String(m?.status || "active").toLowerCase() === "active"
  );
  const roleSummaryHint = buildRoleHint(members);

  const pendingInvitations = (invitations || []).filter(
    (inv) => inv?.status === "pending"
  );
  const acceptedInvitationsCount = (invitations || []).filter(
    (inv) => inv?.status === "accepted"
  ).length;
  const inactiveOrExpiredInvitationsCount = (invitations || []).filter(
    (inv) => inv?.status === "expired" || inv?.status === "cancelled"
  ).length;

  const mediaAssets = Array.isArray(mediaSummary?.assets)
    ? mediaSummary.assets
    : [];

  return (
    <div className="space-y-6">
      <OverviewStatCards
        stats={overview?.stats}
        newspaperStats={overview?.newspaperStats}
        editionStats={overview?.editionStats}
        workflowStages={workflow?.stages || []}
        memberCount={overview?.memberCount ?? activeMembers.length}
        roleSummaryHint={roleSummaryHint}
        role="Admin"
      />

      <QuickActionsBar
        hasOrganization={hasOrganization}
        recentEditionId={overview?.recentEditions?.[0]?.id || ""}
        role="Admin"
      />

      {/* Organization Staffing, Role Distribution & Invitations Governance */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          {activeMembers.length > 0 || activities.length > 0 ? (
            <TeamActivityAnalyticsCard
              members={members}
              activities={activities}
            />
          ) : (
            <section
              aria-label="Team Composition & Activity"
              className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                    Team Composition &amp; Activity
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Admin, Editor &amp; Journalist role allocation across your
                    newsroom
                  </p>
                </div>
                <Link
                  to="/dashboard/users"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Manage Users
                </Link>
              </div>
              <p className="py-8 text-center text-xs text-slate-500">
                No active team members loaded for this organization yet.
              </p>
            </section>
          )}
        </div>

        <section
          aria-label="User Invitations & Access Management"
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                  Invitations &amp; Access
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Member onboarding pipeline and role permissions control
                </p>
              </div>
              <Link
                to="/dashboard/users"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B132B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Invite Member</span>
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3">
                <p className="text-[11px] font-medium text-amber-800">Pending</p>
                <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-amber-950">
                  {pendingInvitations.length}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3">
                <p className="text-[11px] font-medium text-emerald-800">
                  Accepted
                </p>
                <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-emerald-950">
                  {acceptedInvitationsCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-500">
                  Closed / Expired
                </p>
                <p className="mt-1 font-serif text-2xl font-bold tabular-nums text-[#0B132B]">
                  {inactiveOrExpiredInvitationsCount}
                </p>
              </div>
            </div>

            {pendingInvitations.length === 0 ? (
              <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-5 text-center">
                <MailPlus className="h-6 w-6 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-[#0B132B]">
                  No pending user invitations
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Send an invitation from User Management to onboard Admins,
                  Editors, or Journalists.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {pendingInvitations.slice(0, 4).map((inv) => (
                  <li
                    key={inv.id || inv._id || inv.email}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0B132B]">
                        {inv.email}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {inv.fullName ? `${inv.fullName} · ` : ""}Role:{" "}
                        {inv.role}
                        {inv.expiresAt
                          ? ` · Expires ${formatShortDate(inv.expiresAt)}`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                        INVITATION_STATUS_STYLE[inv.status] ||
                        INVITATION_STATUS_STYLE.pending
                      }`}
                    >
                      {inv.status || "pending"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <Link
              to="/dashboard/users"
              className="font-semibold text-blue-700 hover:underline"
            >
              Manage Access &amp; Invitations
            </Link>
            <Link
              to="/dashboard/settings/organization"
              className="font-medium text-slate-600 hover:text-[#0B132B] hover:underline"
            >
              Organization Settings
            </Link>
          </div>
        </section>
      </div>

      {/* Publications, Editions Infrastructure & Media Library Overview */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section
          aria-label="Newspapers & Editions Overview"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                Newspapers &amp; Editions Infrastructure
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Publication footprint and edition output across the organization
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <Link
                to="/dashboard/newspapers"
                className="text-blue-700 hover:underline"
              >
                Manage Newspapers
              </Link>
              <Link
                to="/dashboard/editions"
                className="text-slate-600 hover:text-[#0B132B] hover:underline"
              >
                All Editions
              </Link>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Active Newspapers</span>
                <Newspaper className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-[#0B132B]">
                {overview?.newspaperStats?.activeNewspapers ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                of {overview?.newspaperStats?.totalNewspapers ?? 0} total
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Total Editions</span>
                <Layers className="h-3.5 w-3.5 text-violet-700" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-[#0B132B]">
                {overview?.editionStats?.totalEditions ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                {overview?.editionStats?.publishedEditions ?? 0} published
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Scheduled Editions</p>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-purple-700">
                {overview?.editionStats?.scheduledEditions ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {overview?.editionStats?.readyForReviewEditions ?? 0} in review
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-slate-500">Draft Editions</p>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-amber-700">
                {overview?.editionStats?.draftEditions ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {overview?.newspaperStats?.inactiveNewspapers ?? 0} inactive papers
              </p>
            </div>
          </div>

          {!overview?.recentEditions || overview.recentEditions.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
              No newspaper editions created in this organization yet.
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {overview.recentEditions.slice(0, 3).map((ed) => (
                <li
                  key={ed.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/dashboard/editions/${ed.id}`}
                      className="truncate font-semibold text-[#0B132B] hover:text-blue-700"
                    >
                      {ed.name}
                    </Link>
                    <p className="text-[11px] text-slate-500">
                      {ed.newspaper?.name || "Publication"} · {ed.editionCode} ·{" "}
                      {ed.articleCount ?? 0} articles
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {ed.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="Media Library Overview"
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs xl:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
                  Media Library Overview
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {mediaSummary?.total ?? 0} organization asset
                  {(mediaSummary?.total ?? 0) === 1 ? "" : "s"} stored in
                  archive
                </p>
              </div>
              <Link
                to="/dashboard/media"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Open Media Library
              </Link>
            </div>

            {mediaAssets.length === 0 ? (
              <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <FileImage
                  className="h-7 w-7 text-slate-300"
                  aria-hidden="true"
                />
                <p className="mt-2 text-xs font-medium text-[#0B132B]">
                  No media assets uploaded yet
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Images uploaded by staff across stories and editions appear
                  here.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {mediaAssets.slice(0, 4).map((asset) => {
                  const id = asset.id || asset._id || asset.filename;
                  const label =
                    asset.title || asset.originalName || asset.filename;
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          <SafeMediaImage
                            src={asset.url}
                            alt={asset.altText || label}
                            className="h-full w-full object-cover"
                            fallback={
                              <FileImage
                                className="h-4 w-4 text-slate-400"
                                aria-hidden="true"
                              />
                            }
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0B132B]">
                            {label}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {asset.uploadedBy?.fullName || "Staff"} ·{" "}
                            {formatFileSize(asset.size)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {(asset.mimeType || "img").split("/")[1] || "img"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 text-right">
            <Link
              to="/dashboard/media"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Browse &amp; Upload Assets &rarr;
            </Link>
          </div>
        </section>
      </div>

      {/* Organization Activity & Recent Audit Activities */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ArticleActivityChart
            data={workflow?.chartSeries || []}
            stages={[]}
            trendTitle="Organization Activity"
            trendSubtitle="7-day organization-wide article creation vs. publishing trends"
            emptyDescription="Organization-wide creation and publishing activity from the last 7 days appears here."
          />
        </div>
        <div className="xl:col-span-5">
          <ActivityTimeline
            activities={activities}
            title="Recent Audit Activities"
            subtitle="Organization-wide governance, access & editorial audit events"
          />
        </div>
      </div>

      {/* Geographic Coverage & Multilingual Infrastructure */}
      <div className="space-y-4">
        <BharatFilterBar
          title="Geographic Coverage & Multilingual Filter"
          summaryText={bharatSummary.coverageSummaryText}
          filters={bharatFilters}
          states={states}
          districts={districts}
          languages={languages}
          onLanguageChange={setBharatLanguage}
          onStateChange={setBharatState}
          onDistrictChange={setBharatDistrict}
          onReset={resetBharatFilters}
          hasActiveFilters={hasBharatFilters}
        />

        <section
          aria-label="Geographic Coverage & Multilingual Infrastructure"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    Newspapers by State / UT
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Geographic distribution of organization publications ({bharatSummary.coveredDistrictsCount} districts)
                  </p>
                </div>
              </div>
              <Link
                to="/dashboard/newspapers"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                View All
              </Link>
            </div>

            {bharatSummary.newspapersByState.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {hasBharatFilters
                  ? "No newspapers matched the selected language or regional filters."
                  : "Configure State and District distribution in Manage Newspapers to view regional coverage."}
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {bharatSummary.newspapersByState.slice(0, 6).map((row) => (
                  <li
                    key={row.state}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0B132B]">
                          {row.state}
                        </span>
                        {row.stateCode && (
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 border border-slate-200">
                            {row.stateCode}
                          </span>
                        )}
                      </div>
                      {row.districts.length > 0 && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">
                          Districts: {row.districts.slice(0, 4).join(", ")}
                          {row.districts.length > 4
                            ? ` +${row.districts.length - 4}`
                            : ""}
                        </p>
                      )}
                    </div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-semibold text-blue-800">
                      {row.count} paper{row.count === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
                    Newspapers by Primary Language
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Supported languages across organization publications
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {bharatSummary.supportedLanguages.length} supported
              </span>
            </div>

            {bharatSummary.newspapersByLanguage.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {hasBharatFilters
                  ? "No languages matched the current filter selection."
                  : "Language breakdown will appear once organization newspapers are configured."}
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                <ul className="space-y-2">
                  {bharatSummary.newspapersByLanguage.map((item) => (
                    <li
                      key={item.language}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs"
                    >
                      <span className="font-semibold text-[#0B132B]">
                        {item.label}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                        {item.count} newspaper{item.count === 1 ? "" : "s"}
                      </span>
                    </li>
                  ))}
                </ul>

                {bharatSummary.supportedLanguages.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Organization Supported Languages
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {bharatSummary.supportedLanguages.map((lang) => (
                        <span
                          key={lang.code || lang.language}
                          className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {lang.label} · {lang.newspaperCount}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Organization Settings Governance Strip */}
      <section
        aria-label="Organization Governance"
        className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#0B132B]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-base font-semibold text-[#0B132B]">
                {activeOrganization?.name || "Active Organization Governance"}
              </h2>
              {activeOrganization?.status && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold capitalize text-emerald-800">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {activeOrganization.status}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeOrganization
                ? `Workspace slug: ${activeOrganization.slug} · Manage organization profile, workspace status, and access rules.`
                : "Configure workspace profile and team administration policies."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
          <Link
            to="/dashboard/newsroom"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-[#0B132B] transition hover:bg-slate-50"
          >
            Organization Management
          </Link>
          <Link
            to="/dashboard/settings/organization"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-white transition hover:bg-[#132043]"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Organization Settings</span>
          </Link>
        </div>
      </section>
    </div>
  );
};

export default AdminDashboardWorkspace;
