import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ExternalLink,
  History,
  Newspaper,
  Play,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ReliabilityModal from "../components/dashboard/ReliabilityModal.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchNewsSourceById,
  fetchNewsSourceNow,
  testNewsSourceConnection,
  verifyNewsSourceReliability,
} from "../services/newsSourceService.js";
import {
  deriveSourceGeoContext,
  resolveSourceLanguageInfo,
} from "../utils/bharatMeta.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const NewsSourceDetailPage = () => {
  const { id } = useParams();
  const { activeRole } = useOrganization();
  const canFetch = hasRolePermission(activeRole, PERMISSIONS.SOURCES_FETCH);
  const canVerify = hasRolePermission(activeRole, PERMISSIONS.SOURCES_VERIFY);

  const [source, setSource] = useState(null);
  const [recentHistory, setRecentHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [showVerify, setShowVerify] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  const loadSource = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchNewsSourceById(id);
      setSource(res?.data?.source || null);
      setRecentHistory(res?.data?.recentHistory || []);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to load news source.",
      });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSource();
  }, [loadSource]);

  const handleTest = async () => {
    setBusy(true);
    try {
      const res = await testNewsSourceConnection(id);
      setFeedback({
        type: "success",
        message: `Feed reachable: ${res?.data?.preview?.itemCount || 0} items found (${res?.data?.preview?.durationMs || 0}ms).`,
      });
      await loadSource();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Connection test failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleFetchNow = async () => {
    setBusy(true);
    try {
      const res = await fetchNewsSourceNow(id);
      setFeedback({
        type: "success",
        message: res?.message || "Source fetched.",
      });
      await loadSource();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err?.message || "Fetch failed.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySubmit = async (payload) => {
    setBusy(true);
    setVerifyError("");
    try {
      await verifyNewsSourceReliability(id, payload);
      setShowVerify(false);
      setFeedback({
        type: "success",
        message: `Reliability updated to ${payload.reliabilityRating}.`,
      });
      await loadSource();
    } catch (err) {
      setVerifyError(
        err?.message || "Failed to update reliability."
      );
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    );
  }

  if (!source) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-red-600">
          {feedback.message || "News source not found."}
        </p>
        <Link
          to="/dashboard/news-sources"
          className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to News Sources
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:flex-row lg:items-center">
        <div>
          <Link
            to="/dashboard/news-sources"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B132B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All News Sources
          </Link>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
            {source.name}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {source.sourceType.toUpperCase()} · {source.category} ·{" "}
            {resolveSourceLanguageInfo(source.language).label}
            {deriveSourceGeoContext(source).coverageSummary
              ? ` · ${deriveSourceGeoContext(source).coverageSummary}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canFetch && source.feedUrl && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleTest}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
              >
                <Wifi className="h-3.5 w-3.5 text-blue-700" />
                Test Feed
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleFetchNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Play className="h-3.5 w-3.5" />
                Fetch Now
              </button>
            </>
          )}

          {canVerify && (
            <button
              type="button"
              onClick={() => setShowVerify(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B132B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Reliability
            </button>
          )}
        </div>
      </div>

      {feedback.message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Source Configuration &amp; Provenance
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-slate-500">Feed URL</dt>
              <dd className="mt-1 break-all text-slate-800">
                {source.feedUrl || "Not configured"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Official Website</dt>
              <dd className="mt-1 break-all text-blue-700">
                {source.websiteUrl ? (
                  <a
                    href={source.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    {source.websiteUrl}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  "Not configured"
                )}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Auto-Fetch Interval</dt>
              <dd className="mt-1 text-slate-800">
                {source.autoFetchEnabled
                  ? `Enabled (every ${source.fetchIntervalMinutes} min)`
                  : "Disabled"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Health Metrics</dt>
              <dd className="mt-1 text-slate-800">
                {source.successCount} successes · {source.failureCount} failures ·{" "}
                {source.totalCollectedCount} collected items
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Source Language</dt>
              <dd className="mt-1 text-slate-800">
                {resolveSourceLanguageInfo(source.language).label}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-500">Geographic Coverage</dt>
              <dd className="mt-1 text-slate-800">
                {(() => {
                  const geo = deriveSourceGeoContext(source);
                  const parts = [
                    geo.city,
                    geo.district
                      ? `${geo.district}${geo.districtCode ? ` (${geo.districtCode})` : ""}`
                      : "",
                    geo.state
                      ? `${geo.state}${geo.stateCode ? ` (${geo.stateCode})` : ""}`
                      : "",
                    geo.country,
                  ].filter(Boolean);
                  return parts.length > 0
                    ? parts.join(" · ")
                    : geo.coverageSummary || "Global / Unspecified";
                })()}
              </dd>
            </div>
          </dl>

          {source.description && (
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
              {source.description}
            </div>
          )}

          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
            <Link
              to={`/dashboard/collected-news?sourceId=${source._id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
            >
              <Newspaper className="h-3.5 w-3.5 text-blue-700" />
              View Collected Items
            </Link>
            <Link
              to={`/dashboard/news-sources/${source._id}/history`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5 text-blue-700" />
              Full Fetch History
            </Link>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Reliability Audit
          </h2>
          <p className="text-xs text-slate-500">
            Status:{" "}
            <strong className="uppercase text-[#0B132B]">
              {source.reliabilityRating}
            </strong>
          </p>
          {source.verifiedBy && (
            <p className="text-xs text-slate-500">
              Audited by {source.verifiedBy.fullName} on{" "}
              {new Date(source.verifiedAt).toLocaleDateString()}
            </p>
          )}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            {source.verificationNotes ||
              "No editorial verification notes recorded yet."}
          </div>
        </div>
      </div>

      {/* Recent Fetch Runs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Recent Fetch Runs
          </h2>
          <Link
            to={`/dashboard/news-sources/${source._id}/history`}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            View All Logs →
          </Link>
        </div>
        {recentHistory.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No fetch runs logged yet.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {recentHistory.map((row) => (
              <div
                key={row._id}
                className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-semibold capitalize text-[#0B132B]">
                    {row.status}
                  </span>{" "}
                  · {row.triggeredBy} · Found {row.itemsFound}, Imported{" "}
                  {row.itemsImported}, Skipped {row.duplicatesSkipped} ({row.durationMs}
                  ms)
                  {row.errorMessage && (
                    <p className="mt-0.5 text-red-600">{row.errorMessage}</p>
                  )}
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(row.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {showVerify && (
        <ReliabilityModal
          source={source}
          submitting={busy}
          error={verifyError}
          onClose={() => setShowVerify(false)}
          onSubmit={handleVerifySubmit}
        />
      )}
    </div>
  );
};

export default NewsSourceDetailPage;
