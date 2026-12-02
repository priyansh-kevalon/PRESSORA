import { Link } from "react-router-dom";
import {
  Download,
  FilePlus2,
  Layers,
  Newspaper,
  Sparkles,
} from "lucide-react";

const QuickActionsBar = ({
  onCreateArticle,
  hasOrganization,
  role = "Journalist",
}) => {
  const canCreateNewspaper = role === "Admin";
  const canCreateEdition = role === "Admin" || role === "Editor";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
            Quick Actions
          </h2>
          <p className="text-xs text-slate-500">
            Direct shortcuts for daily editorial and production tasks
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          disabled={!hasOrganization}
          onClick={onCreateArticle}
          className="flex items-center gap-2.5 rounded-xl border border-[#0B132B] bg-[#0B132B] px-4 py-3 text-left text-xs font-semibold text-white transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FilePlus2 className="h-4 w-4 shrink-0 text-blue-400" />
          <span>Create Article</span>
        </button>

        <Link
          to="/dashboard/ai-generator"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/40"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-blue-700" />
          <span>Generate AI News</span>
        </Link>

        <Link
          to="/dashboard/sources"
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/40"
        >
          <Download className="h-4 w-4 shrink-0 text-blue-700" />
          <span>Import News</span>
        </Link>

        <Link
          to={
            canCreateNewspaper
              ? "/dashboard/newspapers?create=1"
              : "/dashboard/newspapers"
          }
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/40"
        >
          <Newspaper className="h-4 w-4 shrink-0 text-blue-700" />
          <span>
            {canCreateNewspaper ? "Create Newspaper" : "View Newspapers"}
          </span>
        </Link>

        <Link
          to={
            canCreateEdition
              ? "/dashboard/editions/create"
              : "/dashboard/editions"
          }
          className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#0B132B] transition hover:border-blue-300 hover:bg-blue-50/40"
        >
          <Layers className="h-4 w-4 shrink-0 text-blue-700" />
          <span>{canCreateEdition ? "Create Edition" : "View Editions"}</span>
        </Link>
      </div>
    </section>
  );
};

export default QuickActionsBar;
