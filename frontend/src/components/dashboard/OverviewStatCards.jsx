import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileEdit,
  FileText,
} from "lucide-react";

const OverviewStatCards = ({ stats, personalStats, role }) => {
  const cards =
    role === "Journalist"
      ? [
          {
            label: "My Articles",
            value: personalStats?.myArticles ?? 0,
            icon: FileText,
            accent: "text-[#0B132B] bg-slate-100",
          },
          {
            label: "My Drafts",
            value: personalStats?.myDrafts ?? 0,
            icon: FileEdit,
            accent: "text-slate-700 bg-slate-100",
          },
          {
            label: "Submitted Articles",
            value: personalStats?.mySubmitted ?? 0,
            icon: Clock,
            accent: "text-blue-700 bg-blue-50",
          },
          {
            label: "Org Approved",
            value: stats?.approvedArticles ?? 0,
            icon: FileCheck2,
            accent: "text-indigo-700 bg-indigo-50",
          },
          {
            label: "My Published",
            value: personalStats?.myPublished ?? 0,
            icon: CheckCircle2,
            accent: "text-emerald-700 bg-emerald-50",
          },
        ]
      : [
          {
            label: "Total Articles",
            value: stats?.totalArticles ?? 0,
            icon: FileText,
            accent: "text-[#0B132B] bg-slate-100",
          },
          {
            label: "Draft Articles",
            value: stats?.draftArticles ?? 0,
            icon: FileEdit,
            accent: "text-slate-700 bg-slate-100",
          },
          {
            label: "Pending Review",
            value: stats?.pendingReview ?? 0,
            icon: Clock,
            accent: "text-amber-700 bg-amber-50",
          },
          {
            label: "Approved Articles",
            value: stats?.approvedArticles ?? 0,
            icon: FileCheck2,
            accent: "text-blue-700 bg-blue-50",
          },
          {
            label: "Published Articles",
            value: stats?.publishedArticles ?? 0,
            icon: CheckCircle2,
            accent: "text-emerald-700 bg-emerald-50",
          },
        ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.04 }}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 font-serif text-3xl font-semibold text-[#0B132B]">
              {card.value}
            </p>
          </motion.div>
        );
      })}
    </div>
  );
};

export default OverviewStatCards;
