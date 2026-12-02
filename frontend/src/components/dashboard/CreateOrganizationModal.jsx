import { useState } from "react";
import { Building2, Loader2, X } from "lucide-react";
import { useOrganization } from "../../hooks/useOrganization.js";

const CreateOrganizationModal = ({ open, onClose, onCreated }) => {
  const { createOrganization } = useOrganization();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [logo, setLogo] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (name.trim().length < 2) {
      setError("Organization name must be at least 2 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await createOrganization({
        name: name.trim(),
        ...(slug.trim() && { slug: slug.trim().toLowerCase() }),
        ...(logo.trim() && { logo: logo.trim() }),
      });
      setName("");
      setSlug("");
      setLogo("");
      onCreated?.(response?.data?.organization);
      onClose();
    } catch (err) {
      setError(err.message || "Failed to create organization.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-org-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="create-org-title"
                className="font-serif text-xl font-semibold text-[#0B132B]"
              >
                Create Organization
              </h2>
              <p className="text-xs text-slate-500">
                Isolated multi-tenant newsroom workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="org-name"
              className="block text-xs font-semibold text-slate-700"
            >
              Organization Name *
            </label>
            <input
              id="org-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Global Meridian Press"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
              required
            />
          </div>

          <div>
            <label
              htmlFor="org-slug"
              className="block text-xs font-semibold text-slate-700"
            >
              Unique Slug (Optional)
            </label>
            <input
              id="org-slug"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="global-meridian-press"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="org-logo"
              className="block text-xs font-semibold text-slate-700"
            >
              Logo URL (Optional)
            </label>
            <input
              id="org-logo"
              type="url"
              value={logo}
              onChange={(e) => setLogo(e.target.value)}
              placeholder="https://example.org/logo.png"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? "Creating..." : "Create Newsroom"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateOrganizationModal;
