import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ClipboardList, MapPin } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import {
  assignCollectionSubmission,
  createCollectionSubmission,
  fetchCollectionCenterOperators,
  fetchCollectionCenters,
  fetchCollectionSubmissions,
  updateCollectionSubmissionStatus,
} from "../../services/collectionWorkspaceService.js";

const EMPTY_SUBMISSION = {
  centerId: "",
  headline: "",
  excerpt: "",
  content: "",
  sourceName: "",
  originalUrl: "",
  language: "English",
  category: "General",
};

const messageFor = (error, fallback) =>
  error?.message || fallback;

export default function CollectionWorkspace({ role }) {
  const isManager = role === "CollectionManager";
  const [centers, setCenters] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [operators, setOperators] = useState([]);
  const [selectedCenter, setSelectedCenter] = useState("");
  const [form, setForm] = useState(EMPTY_SUBMISSION);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async (centerId = "") => {
    setLoading(true);
    setError("");
    try {
      const centerResponse = await fetchCollectionCenters();
      const nextCenters = centerResponse?.data?.centers || [];
      const nextCenterId = centerId || nextCenters[0]?._id || "";
      const [submissionResponse, operatorResponse] = await Promise.all([
        fetchCollectionSubmissions(nextCenterId ? { centerId: nextCenterId } : {}),
        isManager && nextCenterId
          ? fetchCollectionCenterOperators(nextCenterId)
          : Promise.resolve({ data: { operators: [] } }),
      ]);
      setCenters(nextCenters);
      setSelectedCenter(nextCenterId);
      setForm((current) => ({ ...current, centerId: nextCenterId }));
      setSubmissions(submissionResponse?.data?.submissions || []);
      setOperators(operatorResponse?.data?.operators || []);
    } catch (requestError) {
      setError(messageFor(requestError, "Unable to load collection workspace."));
    } finally {
      setLoading(false);
    }
  }, [isManager]);

  useEffect(() => {
    reload();
  }, [reload]);

  const counts = useMemo(() => ({
    total: submissions.length,
    pending: submissions.filter((item) => item.collectionStatus === "submitted").length,
    duplicates: submissions.filter((item) =>
      ["possible_duplicate", "confirmed_duplicate"].includes(item.duplicateStatus)
    ).length,
  }), [submissions]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await createCollectionSubmission(form);
      setForm({ ...EMPTY_SUBMISSION, centerId: selectedCenter });
      setNotice("News submission recorded for this collection center.");
      await reload(selectedCenter);
    } catch (requestError) {
      setError(messageFor(requestError, "Unable to record submission."));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (item, status) => {
    setError("");
    setNotice("");
    try {
      await updateCollectionSubmissionStatus(item._id, status);
      setNotice(`Submission marked ${status.replaceAll("_", " ")}.`);
      await reload(selectedCenter);
    } catch (requestError) {
      setError(messageFor(requestError, "Unable to update submission status."));
    }
  };

  const assignOperator = async (item, operatorId) => {
    setError("");
    try {
      await assignCollectionSubmission(item._id, operatorId || null);
      setNotice(operatorId ? "Collection task assigned." : "Collection task unassigned.");
      await reload(selectedCenter);
    } catch (requestError) {
      setError(messageFor(requestError, "Unable to assign this task."));
    }
  };

  const selectCenter = (centerId) => {
    setSelectedCenter(centerId);
    setForm((current) => ({ ...current, centerId }));
    reload(centerId);
  };

  if (loading) return <LoadingSpinner label="Loading collection workspace..." />;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">
          {isManager ? "Collection Center Manager" : "Collection Center Operator"}
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">
          {isManager ? "Collection center operations" : "Assigned collection tasks"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Work is limited to centers explicitly assigned to your organization membership. Duplicate flags compare submissions within the same center only.
        </p>
        {error ? <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div> : null}
        {notice ? <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[["Submissions", counts.total], ["Awaiting triage", counts.pending], ["Duplicate flags", counts.duplicates]].map(([label, count]) => (
          <div key={label} className="rounded-xl border bg-white p-4"><p className="text-xs font-semibold uppercase text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold">{count}</p></div>
        ))}
      </div>

      {centers.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-white p-6 text-sm text-slate-600">
          <MapPin className="mb-2 h-5 w-5 text-slate-400" />
          No collection center is assigned to this membership. Ask an organization Admin to create a center and assign your role to it.
        </div>
      ) : (
        <>
          <section className="rounded-2xl border bg-white p-5">
            <label htmlFor="collection-center-select" className="text-sm font-semibold text-slate-800">Assigned collection center</label>
            <select id="collection-center-select" value={selectedCenter} onChange={(event) => selectCenter(event.target.value)} className="mt-2 w-full max-w-lg rounded-lg border p-2 text-sm">
              {centers.map((center) => <option key={center._id} value={center._id}>{center.name} · {center.region || center.code}</option>)}
            </select>
          </section>

          <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><ClipboardList className="h-4 w-4" />Record a news submission</h2>
            <input required minLength={3} maxLength={260} aria-label="Headline" placeholder="Headline" value={form.headline} onChange={(event) => setForm({ ...form, headline: event.target.value })} className="w-full rounded-lg border p-2 text-sm" />
            <div className="grid gap-3 md:grid-cols-2">
              <input maxLength={160} aria-label="Source name" placeholder="Source name" value={form.sourceName} onChange={(event) => setForm({ ...form, sourceName: event.target.value })} className="rounded-lg border p-2 text-sm" />
              <input type="url" maxLength={600} aria-label="Source URL" placeholder="Source URL (optional)" value={form.originalUrl} onChange={(event) => setForm({ ...form, originalUrl: event.target.value })} className="rounded-lg border p-2 text-sm" />
            </div>
            <textarea maxLength={2500} aria-label="Excerpt" placeholder="Short excerpt" value={form.excerpt} onChange={(event) => setForm({ ...form, excerpt: event.target.value })} className="w-full rounded-lg border p-2 text-sm" rows={2} />
            <textarea maxLength={20000} aria-label="Submission details" placeholder="Submission details" value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} className="w-full rounded-lg border p-2 text-sm" rows={4} />
            <div className="grid gap-3 sm:grid-cols-2">
              <input maxLength={60} aria-label="Category" placeholder="Category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="rounded-lg border p-2 text-sm" />
              <input maxLength={60} aria-label="Language" placeholder="Language" value={form.language} onChange={(event) => setForm({ ...form, language: event.target.value })} className="rounded-lg border p-2 text-sm" />
            </div>
            <button disabled={saving} className="rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Submit news item"}</button>
          </form>

          <section className="rounded-2xl border bg-white p-5">
            <h2 className="font-semibold text-slate-900">Collection activity</h2>
            {submissions.length ? <div className="mt-4 divide-y">{submissions.map((item) => (
              <article key={item._id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-slate-900">{item.headline}</h3>
                    <p className="mt-1 text-xs text-slate-500">{item.sourceNameSnapshot || "Manual submission"} · {item.collectionCenter?.name} · {new Date(item.createdAt).toLocaleString()}</p>
                    <p className="mt-1 text-xs capitalize text-slate-600">Status: {String(item.collectionStatus || "submitted").replaceAll("_", " ")} · Duplicate check: {String(item.duplicateStatus || "unique").replaceAll("_", " ")}</p>
                    {item.collectionAssignedTo?.fullName ? <p className="mt-1 text-xs text-slate-600">Assigned to: {item.collectionAssignedTo.fullName}</p> : null}
                  </div>
                  {isManager ? (
                    <div className="flex flex-wrap gap-2">
                      <select aria-label={`Assign ${item.headline}`} value={item.collectionAssignedTo?._id || ""} onChange={(event) => assignOperator(item, event.target.value)} className="rounded-md border p-1.5 text-xs">
                        <option value="">Unassigned</option>
                        {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.fullName}</option>)}
                      </select>
                      {["triaged", "accepted", "rejected"].map((status) => <button key={status} type="button" onClick={() => changeStatus(item, status)} className="rounded-md border px-2 py-1 text-xs font-semibold capitalize">{status}</button>)}
                    </div>
                  ) : null}
                </div>
                {item.duplicateMatches?.length ? <ul className="mt-2 list-disc pl-5 text-xs text-amber-800">{item.duplicateMatches.slice(0, 3).map((match) => <li key={`${match.targetType}-${match.targetId}`}>Possible duplicate: {match.title}</li>)}</ul> : null}
                {item.excerpt ? <p className="mt-2 text-sm text-slate-600">{item.excerpt}</p> : null}
              </article>
            ))}</div> : <p className="mt-3 text-sm text-slate-500">No submissions in this assigned center yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
