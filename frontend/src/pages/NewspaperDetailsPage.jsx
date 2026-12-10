import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FileText,
  Globe,
  Layers,
  Mail,
  MapPin,
  Palette,
  Plus,
  Settings,
  Tag,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import SafeMediaImage from "../components/common/SafeMediaImage.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import NewspaperCategoriesTab from "../components/dashboard/NewspaperCategoriesTab.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  deleteOrArchiveNewspaper,
  fetchNewspaperDetails,
  updateNewspaper,
} from "../services/newspaperService.js";
import { hasRolePermission, PERMISSIONS } from "../utils/permissions.js";
import { formatSupportedLanguagesDisplay } from "../utils/bharatMeta.js";

const TABS = [
  { id: "overview", label: "Overview", icon: Layers },
  { id: "editions", label: "Editions", icon: Calendar },
  { id: "articles", label: "Articles", icon: FileText },
  { id: "categories", label: "Categories", icon: Tag },
  { id: "branding", label: "Branding", icon: Palette },
  { id: "settings", label: "Settings", icon: Settings },
];

const NewspaperDetailsPage = () => {
  const { newspaperId } = useParams();
  const navigate = useNavigate();
  const { activeOrganization, activeRole } = useOrganization();

  const canManageNewspaper = hasRolePermission(
    activeRole,
    PERMISSIONS.NEWSPAPERS_MANAGE
  );
  const canManageCategories = hasRolePermission(
    activeRole,
    PERMISSIONS.CATEGORIES_MANAGE
  );
  const canManageEditions = hasRolePermission(
    activeRole,
    PERMISSIONS.EDITIONS_MANAGE
  );

  const [activeTab, setActiveTab] = useState("overview");
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const [brandingForm, setBrandingForm] = useState({
    primaryColor: "#0B132B",
    secondaryColor: "#1D4ED8",
    publisherName: "",
    editorName: "",
    logo: "",
    coverImage: "",
  });

  const [settingsForm, setSettingsForm] = useState({
    name: "",
    description: "",
    language: "English",
    timezone: "UTC",
    publicationFrequency: "Daily",
    contactEmail: "",
    website: "",
    address: "",
    status: "Active",
  });

  const [archiveConfirm, setArchiveConfirm] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchNewspaperDetails(newspaperId);
      const data = res?.data && typeof res.data === "object" && !res.data.newspaper
        ? res.data.data || res.data
        : res?.data || res;
      setDetails(data);
      const np = data?.newspaper;
      if (np) {
        setBrandingForm({
          primaryColor: np.primaryColor || "#0B132B",
          secondaryColor: np.secondaryColor || "#1D4ED8",
          publisherName: np.publisherName || "",
          editorName: np.editorName || "",
          logo: np.logo || "",
          coverImage: np.coverImage || "",
        });
        setSettingsForm({
          name: np.name || "",
          description: np.description || "",
          language: np.language || "English",
          timezone: np.timezone || "UTC",
          publicationFrequency: np.publicationFrequency || "Daily",
          contactEmail: np.contactEmail || "",
          website: np.website || "",
          address: np.address || "",
          status: np.status || "Active",
        });
      }
    } catch (err) {
      setError(err.message || "Unable to load newspaper details.");
    } finally {
      setLoading(false);
    }
  }, [newspaperId]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails, activeOrganization?.id]);

  const handleSaveBranding = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage("");
    setError("");
    try {
      await updateNewspaper(newspaperId, brandingForm);
      setSaveMessage("Branding configuration saved.");
      await loadDetails();
    } catch (err) {
      setError(err.message || "Failed to update branding.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage("");
    setError("");
    try {
      await updateNewspaper(newspaperId, settingsForm);
      setSaveMessage("Publication settings saved.");
      await loadDetails();
    } catch (err) {
      setError(err.message || "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async () => {
    setSaving(true);
    setError("");
    try {
      await deleteOrArchiveNewspaper(newspaperId);
      setArchiveConfirm(false);
      await loadDetails();
      setSaveMessage("Newspaper archived.");
    } catch (err) {
      setError(err.message || "Failed to archive newspaper.");
      setArchiveConfirm(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !details) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <LoadingSpinner label="Loading newspaper workspace..." />
      </div>
    );
  }

  if (error && !details) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        <p className="font-semibold">Unable to open newspaper</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={() => navigate("/dashboard/newspapers")}
          className="mt-4 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Newspapers
        </button>
      </div>
    );
  }

  const np = details?.newspaper || {};
  const metrics = details?.metrics || {};
  const recentEditions = details?.recentEditions || [];
  const recentArticles = details?.recentArticles || [];
  const categories = details?.categories || [];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/dashboard/newspapers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B132B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Newspapers</span>
        </Link>
      </div>

      {/* Masthead Header */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div
          className="px-6 py-7 text-white"
          style={{
            background: `linear-gradient(135deg, ${np.primaryColor || "#0B132B"}, ${
              np.secondaryColor || "#1D4ED8"
            })`,
          }}
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <SafeMediaImage
                src={np.logo}
                alt={np.name}
                className="h-14 w-14 rounded-xl border border-white/30 bg-white object-cover"
                fallback={
                  <span className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/25 bg-white/10 font-serif text-xl font-bold">
                    {(np.name || "NP").slice(0, 2).toUpperCase()}
                  </span>
                }
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-serif text-2xl font-bold sm:text-3xl">
                    {np.name}
                  </h1>
                  <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                    {np.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-white/85">
                  /{np.slug} · {np.language} · {np.publicationFrequency} ({np.timezone})
                </p>
              </div>
            </div>

            {canManageEditions && np.status !== "Archived" && (
              <Link
                to={`/dashboard/editions/create?newspaperId=${np.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Edition</span>
              </Link>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-4 border-t border-slate-200 bg-slate-50/70 px-6 py-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-slate-500">Total Editions</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[#0B132B]">
              {metrics.totalEditions ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Published Editions</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-emerald-700">
              {metrics.publishedEditions ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Draft Editions</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-amber-700">
              {metrics.draftEditions ?? 0}
            </p>
          </div>
          <div>
            <p className="text-slate-500">Categories / Sections</p>
            <p className="mt-0.5 font-serif text-xl font-bold text-[#0B132B]">
              {metrics.totalCategories ?? 0}
            </p>
          </div>
        </div>
      </section>

      {saveMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{saveMessage}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* 6 Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-px">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSaveMessage("");
                setError("");
              }}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                active
                  ? "border-[#0B132B] text-[#0B132B]"
                  : "border-transparent text-slate-500 hover:text-[#0B132B]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Publication Overview & Schedule
              </h2>
              <p className="text-sm text-slate-600">
                {np.description || "No description provided."}
              </p>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Primary Language</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {np.language || "—"}
                    {np.languageCode ? (
                      <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-500 uppercase">
                        ({np.languageCode})
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Frequency</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {np.publicationFrequency || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Publisher</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {np.publisherName || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Chief Editor</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {np.editorName || "—"}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-slate-500">Publication Days</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {(np.publicationDays || []).join(", ") || "—"}
                  </dd>
                </div>
                <div className="col-span-2 flex flex-wrap gap-4 pt-1 text-slate-600">
                  {np.contactEmail && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" />
                      {np.contactEmail}
                    </span>
                  )}
                  {np.website && (
                    <span className="inline-flex items-center gap-1">
                      <Globe className="h-3.5 w-3.5" />
                      {np.website}
                    </span>
                  )}
                </div>
              </dl>

              {/* Coverage & Multilingual Details */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  <MapPin className="h-3.5 w-3.5 text-[#2A9D8F]" />
                  <span>Geographic Coverage &amp; Multilingual Support</span>
                </h3>
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Country</dt>
                    <dd className="mt-0.5 font-semibold text-[#0B132B]">
                      {np.distribution?.country || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">State / UT</dt>
                    <dd className="mt-0.5 font-semibold text-[#0B132B]">
                      {np.distribution?.state || np.region || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">District</dt>
                    <dd className="mt-0.5 font-semibold text-[#0B132B]">
                      {np.distribution?.district || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">City</dt>
                    <dd className="mt-0.5 font-semibold text-[#0B132B]">
                      {np.distribution?.city || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Area Label</dt>
                    <dd className="mt-0.5 font-semibold text-[#0B132B]">
                      {np.distribution?.areaLabel || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Coverage Type</dt>
                    <dd className="mt-0.5 font-semibold capitalize text-[#0B132B]">
                      {np.distribution?.coverageType || "Not specified"}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-slate-500">Supported Languages</dt>
                    <dd className="mt-1">
                      {formatSupportedLanguagesDisplay(np).length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {formatSupportedLanguagesDisplay(np).map((langName) => (
                            <span
                              key={langName}
                              className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#0B132B]"
                            >
                              {langName}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="font-semibold text-slate-600">
                          {np.language ? `${np.language} (Primary only)` : "Not specified"}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                  Recent Editions
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("editions")}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  See all
                </button>
              </div>
              {recentEditions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500">
                  No editions created for this newspaper yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {recentEditions.slice(0, 4).map((ed) => (
                    <li
                      key={ed.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs"
                    >
                      <div>
                        <Link
                          to={`/dashboard/editions/${ed.id}`}
                          className="font-semibold text-[#0B132B] hover:text-blue-700"
                        >
                          {ed.name}
                        </Link>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {ed.editionCode} ·{" "}
                          {new Date(ed.publicationDate).toLocaleDateString()} ·{" "}
                          {ed.articleCount} articles
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                        {ed.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {activeTab === "editions" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Editions ({recentEditions.length})
              </h2>
              {canManageEditions && np.status !== "Archived" && (
                <Link
                  to={`/dashboard/editions/create?newspaperId=${np.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Edition</span>
                </Link>
              )}
            </div>

            {recentEditions.length === 0 ? (
              <p className="text-xs text-slate-500">
                No editions created for this newspaper yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 pr-4">Edition</th>
                      <th className="py-2.5 pr-4">Code</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Articles</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentEditions.map((ed) => (
                      <tr key={ed.id}>
                        <td className="py-3 pr-4 font-semibold text-[#0B132B]">
                          {ed.name}
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-600">
                          {ed.editionCode}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {new Date(ed.publicationDate).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {ed.articleCount}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {ed.status}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <Link
                            to={`/dashboard/editions/${ed.id}`}
                            className="font-semibold text-blue-700 hover:underline"
                          >
                            Manage
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "articles" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Newspaper Articles ({recentArticles.length})
              </h2>
              <Link
                to="/dashboard/articles"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Open Articles Directory
              </Link>
            </div>
            {recentArticles.length === 0 ? (
              <p className="text-xs text-slate-500">
                No articles are linked directly to this newspaper yet. Assign this newspaper when creating or categorizing articles.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2.5 pr-4">Headline</th>
                      <th className="py-2.5 pr-4">Category / Section</th>
                      <th className="py-2.5 pr-4">Language</th>
                      <th className="py-2.5 pr-4">Author</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentArticles.map((art) => (
                      <tr key={art.id}>
                        <td className="py-3 pr-4 font-semibold text-[#0B132B]">
                          {art.title}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {art.category?.name || art.section}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {art.language}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {art.author?.fullName || "—"}
                        </td>
                        <td className="py-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {art.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "categories" && (
          <NewspaperCategoriesTab
            newspaperId={newspaperId}
            categories={categories}
            canManage={canManageCategories}
            onChanged={loadDetails}
          />
        )}

        {activeTab === "branding" && (
          <form onSubmit={handleSaveBranding} className="max-w-2xl space-y-4">
            <h2 className="font-serif text-lg font-bold text-[#0B132B]">
              Masthead Branding & Colors
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Primary Color
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canManageNewspaper}
                    value={brandingForm.primaryColor}
                    onChange={(e) =>
                      setBrandingForm((p) => ({
                        ...p,
                        primaryColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="h-9 w-11 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    disabled={!canManageNewspaper}
                    value={brandingForm.primaryColor}
                    onChange={(e) =>
                      setBrandingForm((p) => ({
                        ...p,
                        primaryColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Secondary Color
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canManageNewspaper}
                    value={brandingForm.secondaryColor}
                    onChange={(e) =>
                      setBrandingForm((p) => ({
                        ...p,
                        secondaryColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="h-9 w-11 rounded border border-slate-300"
                  />
                  <input
                    type="text"
                    disabled={!canManageNewspaper}
                    value={brandingForm.secondaryColor}
                    onChange={(e) =>
                      setBrandingForm((p) => ({
                        ...p,
                        secondaryColor: e.target.value.toUpperCase(),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Publisher Name
                </label>
                <input
                  type="text"
                  disabled={!canManageNewspaper}
                  value={brandingForm.publisherName}
                  onChange={(e) =>
                    setBrandingForm((p) => ({
                      ...p,
                      publisherName: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Editor Name
                </label>
                <input
                  type="text"
                  disabled={!canManageNewspaper}
                  value={brandingForm.editorName}
                  onChange={(e) =>
                    setBrandingForm((p) => ({ ...p, editorName: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {canManageNewspaper && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Branding"}
              </button>
            )}
          </form>
        )}

        {activeTab === "settings" && (
          <div className="max-w-2xl space-y-6">
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Publication & Contact Settings
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Newspaper Name
                  </label>
                  <input
                    type="text"
                    disabled={!canManageNewspaper}
                    value={settingsForm.name}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    disabled={!canManageNewspaper}
                    value={settingsForm.status}
                    onChange={(e) =>
                      setSettingsForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Language
                  </label>
                  <input
                    type="text"
                    disabled={!canManageNewspaper}
                    value={settingsForm.language}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        language: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    disabled={!canManageNewspaper}
                    value={settingsForm.contactEmail}
                    onChange={(e) =>
                      setSettingsForm((p) => ({
                        ...p,
                        contactEmail: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  disabled={!canManageNewspaper}
                  value={settingsForm.description}
                  onChange={(e) =>
                    setSettingsForm((p) => ({
                      ...p,
                      description: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {canManageNewspaper && (
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Publication Settings"}
                </button>
              )}
            </form>

            {canManageNewspaper && np.status !== "Archived" && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                <p className="text-xs font-bold text-rose-900">
                  Archive Publication
                </p>
                <p className="mt-1 text-xs text-rose-800">
                  Archiving preserves historical editions and articles while preventing new editions from being created.
                </p>
                <button
                  type="button"
                  onClick={() => setArchiveConfirm(true)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive Newspaper</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={archiveConfirm}
        title="Archive Newspaper"
        message={`Archive "${np.name}"? New editions cannot be created under an archived newspaper.`}
        confirmLabel="Archive Newspaper"
        destructive
        loading={saving}
        onCancel={() => setArchiveConfirm(false)}
        onConfirm={handleConfirmArchive}
      />
    </div>
  );
};

export default NewspaperDetailsPage;
