import { useState } from "react";
import { Outlet } from "react-router-dom";
import DashboardSidebar from "./DashboardSidebar.jsx";
import DashboardTopbar from "./DashboardTopbar.jsx";
import CreateOrganizationModal from "./CreateOrganizationModal.jsx";

const DashboardLayout = () => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-[#0B132B]">
      <DashboardSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenCreateOrg={() => setCreateOrgOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ openCreateOrgModal: () => setCreateOrgOpen(true) }} />
          </div>
        </main>
      </div>

      <CreateOrganizationModal
        open={createOrgOpen}
        onClose={() => setCreateOrgOpen(false)}
      />
    </div>
  );
};

export default DashboardLayout;
