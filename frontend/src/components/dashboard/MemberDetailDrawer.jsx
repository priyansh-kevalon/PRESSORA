import { useEffect, useState } from "react";
import { Activity, FileText, X } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import UserAvatar from "../common/UserAvatar.jsx";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";
import { fetchOrganizationMemberDetail } from "../../services/organizationService.js";

const MemberDetailDrawer = ({ open, orgId, membershipId, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !orgId || !membershipId) {
      setDetail(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    fetchOrganizationMemberDetail(orgId, membershipId)
      .then((res) => {
        if (active) setDetail(res?.data || null);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load member details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, orgId, membershipId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-detail-title"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2
            id="member-detail-title"
            className="font-serif text-xl font-semibold text-[#0B132B]"
          >
            Member Profile &amp; Activity
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close member details"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {loading && (
            <div className="py-12 text-center">
              <LoadingSpinner label="Loading member details..." />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              {error}
            </div>
          )}

          {!loading && !error && detail?.member && (
            <>
              <div className="flex items-start gap-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <UserAvatar
                  name={detail.member.user.fullName}
                  src={detail.member.user.profileImage}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="font-serif text-xl font-semibold text-[#0B132B]">
                    {detail.member.user.fullName}
                  </h3>
                  <p className="truncate text-xs text-slate-600">
                    {detail.member.user.email}
                  </p>
                  {detail.member.user.jobTitle && (
                    <p className="mt-1 text-xs font-medium text-blue-700">
                      {detail.member.user.jobTitle}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                      {detail.member.role}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        detail.member.status === "active"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      {detail.member.status}
                    </span>
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Organization</dt>
                  <dd className="mt-0.5 font-semibold text-[#0B132B]">
                    {detail.member.organization.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date Joined</dt>
                  <dd className="mt-0.5 font-mono text-[#0B132B]">
                    {new Date(detail.member.createdAt).toLocaleDateString()}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Email Verified</dt>
                  <dd className="mt-0.5 font-medium text-[#0B132B]">
                    {detail.member.user.isEmailVerified ? "Verified" : "Pending"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Last Login</dt>
                  <dd className="mt-0.5 font-mono text-[#0B132B]">
                    {detail.member.user.lastLoginAt
                      ? new Date(detail.member.user.lastLoginAt).toLocaleDateString()
                      : "Never"}
                  </dd>
                </div>
              </dl>

              <div>
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <FileText className="h-4 w-4 text-blue-700" />
                  <h4 className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
                    Recent Articles ({detail.articles.length})
                  </h4>
                </div>
                {detail.articles.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No articles authored in this organization yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5">
                    {detail.articles.map((art) => (
                      <li
                        key={art.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0B132B]">
                            {art.title}
                          </p>
                          <p className="text-slate-500">{art.section}</p>
                        </div>
                        <ArticleStatusBadge status={art.status} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Activity className="h-4 w-4 text-blue-700" />
                  <h4 className="text-xs font-semibold tracking-wider text-slate-600 uppercase">
                    Organization Activity ({detail.activities.length})
                  </h4>
                </div>
                {detail.activities.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No recorded editorial actions yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2.5 border-l border-slate-200 pl-3.5 text-xs">
                    {detail.activities.map((act) => (
                      <li key={act.id}>
                        <p className="font-medium text-[#0B132B]">{act.summary}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default MemberDetailDrawer;
