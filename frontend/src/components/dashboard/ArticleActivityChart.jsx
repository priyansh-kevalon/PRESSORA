import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";

const STAGE_BAR_COLORS = {
  Draft: "#64748B",
  Submitted: "#2563EB",
  "Under Review": "#D97706",
  "Changes Requested": "#EA580C",
  Approved: "#4F46E5",
  Rejected: "#E11D48",
  Published: "#059669",
};

const ArticleActivityChart = ({
  data = [],
  stages = [],
  trendTitle = "Article Publishing Trends",
  trendSubtitle = "7-day MongoDB trend of created vs. published articles",
  stagesTitle = "Editorial Workflow Distribution",
  stagesSubtitle = "Live article volume across all seven editorial stages",
  emptyDescription = "Create or publish articles in this organization to populate live editorial analytics.",
}) => {
  const [view, setView] = useState("trend");

  const totalCreated = data.reduce((sum, pt) => sum + (pt.created || 0), 0);
  const totalPublished = data.reduce((sum, pt) => sum + (pt.published || 0), 0);
  const hasTrendActivity = totalCreated > 0 || totalPublished > 0;
  const hasStageActivity = stages.some((item) => (item.count || 0) > 0);
  const showTabs = Array.isArray(stages) && stages.length > 0;

  return (
    <section
      aria-label="Article Publishing Trends"
      className="flex h-[420px] flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
    >
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            {view === "trend" ? trendTitle : stagesTitle}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {view === "trend" ? trendSubtitle : stagesSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {view === "trend" && (
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 px-2 py-1 font-medium text-blue-800">
                <span className="h-2 w-2 rounded-full bg-blue-700" />
                Created ({totalCreated})
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Published ({totalPublished})
              </span>
            </div>
          )}

          {showTabs && (
            <div
              role="tablist"
              aria-label="Analytics chart view"
              className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "trend"}
                onClick={() => setView("trend")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  view === "trend"
                    ? "bg-white text-[#0B132B] shadow-2xs"
                    : "text-slate-600 hover:text-[#0B132B]"
                }`}
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>7d Trend</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "stages"}
                onClick={() => setView("stages")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  view === "stages"
                    ? "bg-white text-[#0B132B] shadow-2xs"
                    : "text-slate-600 hover:text-[#0B132B]"
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Workflow Stages</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {view === "stages" && showTabs ? (
        !hasStageActivity ? (
          <div className="mt-4 flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#0B132B]">
              No articles in workflow yet
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Create or submit stories to visualize live distribution across the
              editorial pipeline.
            </p>
          </div>
        ) : (
          <div className="mt-4 min-h-0 flex-1 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stages}
                margin={{ top: 10, right: 12, left: -18, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#E2E8F0"
                  vertical={false}
                />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 10, fill: "#64748B" }}
                  axisLine={{ stroke: "#CBD5E1" }}
                  tickLine={false}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                  height={46}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748B" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0B132B",
                    border: "1px solid #1E293B",
                    borderRadius: "10px",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    boxShadow: "0 10px 25px -5px rgba(11, 19, 43, 0.25)",
                  }}
                />
                <Bar dataKey="count" name="Articles" radius={[6, 6, 0, 0]}>
                  {stages.map((entry) => (
                    <Cell
                      key={entry.stage}
                      fill={STAGE_BAR_COLORS[entry.stage] || "#2563EB"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )
      ) : !hasTrendActivity ? (
        <div className="mt-4 flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-[#0B132B]">
            No article activity in the last 7 days
          </p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            {emptyDescription}
          </p>
          <Link
            to="/dashboard/articles"
            className="mt-4 rounded-lg bg-[#0B132B] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#132043]"
          >
            Go to Articles
          </Link>
        </div>
      ) : (
        <div className="mt-4 min-h-0 flex-1 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
            >
              <defs>
                <linearGradient id="pressoraCreatedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient
                  id="pressoraPublishedGrad"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E2E8F0"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0B132B",
                  border: "1px solid #1E293B",
                  borderRadius: "10px",
                  color: "#FFFFFF",
                  fontSize: "12px",
                  boxShadow: "0 10px 25px -5px rgba(11, 19, 43, 0.25)",
                }}
              />
              <Area
                type="monotone"
                dataKey="created"
                name="Created"
                stroke="#1D4ED8"
                strokeWidth={2.25}
                dot={{ r: 2.5, fill: "#1D4ED8", strokeWidth: 0 }}
                fill="url(#pressoraCreatedGrad)"
                activeDot={{ r: 5, stroke: "#FFFFFF", strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="published"
                name="Published"
                stroke="#059669"
                strokeWidth={2.25}
                dot={{ r: 2.5, fill: "#059669", strokeWidth: 0 }}
                fill="url(#pressoraPublishedGrad)"
                activeDot={{ r: 5, stroke: "#FFFFFF", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};

export default ArticleActivityChart;
