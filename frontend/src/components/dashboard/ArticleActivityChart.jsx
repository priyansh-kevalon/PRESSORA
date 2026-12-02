import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3 } from "lucide-react";

const ArticleActivityChart = ({ data = [] }) => {
  const hasActivity = data.some(
    (point) => (point.created || 0) > 0 || (point.published || 0) > 0
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#0B132B]">
            Article Activity Analytics
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            7-day MongoDB trend of created vs. published articles
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-700" />
            Created
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Published
          </span>
        </div>
      </div>

      {!hasActivity ? (
        <div className="flex h-64 flex-col items-center justify-center text-center">
          <BarChart3 className="h-8 w-8 text-slate-300" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#0B132B]">
            No article activity in the last 7 days
          </p>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Create or publish articles in this organization to populate live
            editorial analytics.
          </p>
        </div>
      ) : (
        <div className="mt-5 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={data}
              margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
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
                  border: "none",
                  borderRadius: "8px",
                  color: "#FFFFFF",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="created"
                name="Created"
                stroke="#1D4ED8"
                strokeWidth={2}
                fill="#DBEAFE"
                fillOpacity={0.55}
              />
              <Area
                type="monotone"
                dataKey="published"
                name="Published"
                stroke="#059669"
                strokeWidth={2}
                fill="#D1FAE5"
                fillOpacity={0.5}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};

export default ArticleActivityChart;
