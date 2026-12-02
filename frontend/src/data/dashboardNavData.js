export const DASHBOARD_NAV_GROUPS = [
  {
    group: "Core Workspace",
    items: [
      { id: "dashboard", label: "Dashboard", to: "/dashboard", icon: "LayoutDashboard" },
      { id: "newsroom", label: "Newsroom", to: "/dashboard/newsroom", icon: "Building2" },
      { id: "articles", label: "Articles", to: "/dashboard/articles", icon: "FileText" },
      { id: "review", label: "Editorial Review", to: "/dashboard/review", icon: "ClipboardCheck" },
    ],
  },
  {
    group: "Automation & Print",
    items: [
      { id: "ai-generator", label: "AI News Generator", to: "/dashboard/ai-generator", icon: "Sparkles" },
      { id: "sources", label: "News Sources", to: "/dashboard/sources", icon: "Rss" },
      { id: "newspapers", label: "Newspapers", to: "/dashboard/newspapers", icon: "Newspaper" },
      { id: "editions", label: "Editions", to: "/dashboard/editions", icon: "Layers" },
      { id: "media", label: "Media Library", to: "/dashboard/media", icon: "Image" },
    ],
  },
  {
    group: "Insights & Administration",
    items: [
      { id: "analytics", label: "Analytics", to: "/dashboard/analytics", icon: "BarChart3" },
      {
        id: "users",
        label: "User Management",
        to: "/dashboard/users",
        icon: "Users",
        roles: ["Admin"],
      },
      {
        id: "org-settings",
        label: "Organization Settings",
        to: "/dashboard/settings/organization",
        icon: "Settings",
      },
    ],
  },
];
