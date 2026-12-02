import { FileText } from "lucide-react";
import ArticleStatusBadge from "./ArticleStatusBadge.jsx";

const RecentArticlesTable = ({
  articles = [],
  role,
  onStatusChange,
  onCreateClick,
  hasOrganization,
}) => {
  const canReview = role === "Admin" || role === "Editor";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Recent Articles
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Latest newsroom stories scoped to your active organization
          </p>
        </div>
      </div>

      {articles.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <FileText className="h-8 w-8 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#0B132B]">
            No articles found
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            {hasOrganization
              ? "Start by creating your first draft article for editorial review."
              : "Create a newsroom organization first to start authoring articles."}
          </p>
          {hasOrganization && onCreateClick && (
            <button
              type="button"
              onClick={onCreateClick}
              className="mt-4 rounded-lg bg-[#0B132B] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#132043]"
            >
              Create First Article
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 pr-4">Headline</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Author</th>
                <th className="py-3 pr-4">Last Updated</th>
                {onStatusChange && <th className="py-3">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {articles.map((article) => (
                <tr key={article.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 pr-4">
                    <p className="font-medium text-[#0B132B]">{article.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {article.section}
                    </p>
                  </td>
                  <td className="py-3.5 pr-4">
                    <ArticleStatusBadge status={article.status} />
                  </td>
                  <td className="py-3.5 pr-4 text-xs text-slate-600">
                    {article.author?.fullName || "Unknown"}
                  </td>
                  <td className="py-3.5 pr-4 font-mono text-xs text-slate-500">
                    {new Date(article.updatedAt).toLocaleDateString()}
                  </td>
                  {onStatusChange && (
                    <td className="py-3.5">
                      {canReview ? (
                        <select
                          aria-label={`Change status for ${article.title}`}
                          value={article.status}
                          onChange={(e) =>
                            onStatusChange(article.id, e.target.value)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0B132B]"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Submitted">Submitted</option>
                          <option value="Under Review">Under Review</option>
                          <option value="Approved">Approved</option>
                          <option value="Rejected">Rejected</option>
                          <option value="Published">Published</option>
                        </select>
                      ) : article.status === "Draft" ||
                        article.status === "Rejected" ? (
                        <button
                          type="button"
                          onClick={() => onStatusChange(article.id, "Submitted")}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                        >
                          Submit
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">In Desk</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default RecentArticlesTable;
