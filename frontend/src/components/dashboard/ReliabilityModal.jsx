import { useState } from "react";
import { ShieldCheck, X } from "lucide-react";

const ReliabilityModal = ({
  source,
  onClose,
  onSubmit,
  submitting = false,
  error = "",
}) => {
  const [reliabilityRating, setReliabilityRating] = useState(
    source?.reliabilityRating || "pending"
  );
  const [verificationNotes, setVerificationNotes] = useState(
    source?.verificationNotes || ""
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      reliabilityRating,
      verificationNotes: verificationNotes.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B]/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="font-serif text-lg font-bold text-[#0B132B]">
                Verify Source Reliability
              </h2>
              <p className="text-xs text-slate-500">{source?.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Reliability Classification
            </label>
            <select
              value={reliabilityRating}
              onChange={(e) => setReliabilityRating(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="trusted">Trusted Official / Verified Source</option>
              <option value="pending">Pending Editorial Verification</option>
              <option value="unreliable">Unreliable / Flagged Caution</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Editorial Verification Notes
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              placeholder="Document ownership check, domain verification, and corroboration standards..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
            Note: Source-level trust signals editorial provenance only. Journalists
            and editors remain responsible for fact-checking individual claims before
            publication.
          </p>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043] disabled:opacity-50"
            >
              {submitting ? "Updating..." : "Save Verification"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReliabilityModal;
