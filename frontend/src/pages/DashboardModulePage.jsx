import { Link } from "react-router-dom";
import { ArrowRight, Layers } from "lucide-react";
import { useOrganization } from "../hooks/useOrganization.js";

const DashboardModulePage = ({ title, category, description }) => {
  const { activeOrganization } = useOrganization();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
          <Layers className="h-4 w-4" />
          <span>{category}</span>
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
          {description}
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600">
          <p className="font-semibold text-[#0B132B]">
            Workspace Context:{" "}
            {activeOrganization ? activeOrganization.name : "No Active Organization"}
          </p>
          <p className="mt-1">
            This module is registered in the multi-tenant PRESSORA navigation
            architecture and will connect to dedicated backend pipelines in the
            upcoming phase. Use Articles or Editorial Review to manage live
            newsroom stories today.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/dashboard/articles"
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
          >
            <span>Open Articles</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/dashboard/review"
            className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50"
          >
            Editorial Review Queue
          </Link>
        </div>
      </div>
    </div>
  );
};

export default DashboardModulePage;
