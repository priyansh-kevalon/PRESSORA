import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import OverviewStatCards from "../components/dashboard/OverviewStatCards.jsx";
import EditorialWorkflowPanel from "../components/dashboard/EditorialWorkflowPanel.jsx";
import ArticleActivityChart from "../components/dashboard/ArticleActivityChart.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import {
  fetchDashboardOverview,
  fetchDashboardWorkflow,
} from "../services/dashboardService.js";

const DashboardAnalyticsPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const [overview, setOverview] = useState(null);
  const [workflow, setWorkflow] = useState({ stages: [], chartSeries: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchDashboardOverview(activeOrganization?.id || ""),
      fetchDashboardWorkflow(activeOrganization?.id || ""),
    ])
      .then(([ovRes, wfRes]) => {
        if (!active) return;
        setOverview(ovRes?.data || null);
        setWorkflow(wfRes?.data || { stages: [], chartSeries: [] });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeOrganization?.id]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-700 uppercase">
          <BarChart3 className="h-4 w-4" />
          <span>Editorial Analytics</span>
        </div>
        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
          Newsroom Output &amp; Workflow Telemetry
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Real-time MongoDB article volume and 7-day publishing velocity for{" "}
          {activeOrganization?.name || "your workspace"}.
        </p>
      </div>

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <LoadingSpinner label="Aggregating organization analytics..." />
        </div>
      ) : (
        <>
          <OverviewStatCards
            stats={overview?.stats}
            personalStats={overview?.personalStats}
            newspaperStats={overview?.newspaperStats}
            editionStats={overview?.editionStats}
            workflowStages={workflow.stages || []}
            memberCount={overview?.memberCount ?? 0}
            role={activeRole}
          />
          <ArticleActivityChart
            data={workflow.chartSeries || []}
            stages={workflow.stages || []}
          />
          <EditorialWorkflowPanel
            stages={workflow.stages || []}
            role={activeRole}
          />
        </>
      )}
    </div>
  );
};

export default DashboardAnalyticsPage;
