import { useState } from "react";
import { Outlet } from "react-router-dom";
import DashboardSidebar from "./DashboardSidebar.jsx";
import DashboardTopbar from "./DashboardTopbar.jsx";
import CreateOrganizationModal from "./CreateOrganizationModal.jsx";

const DashboardLayout = () => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [createOrgOpen, setCreateOrgOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-[#0B132B] print:block print:min-h-0 print:bg-white">
      <DashboardSidebar
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <DashboardTopbar
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          onOpenCreateOrg={() => setCreateOrgOpen(true)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <div className="mx-auto max-w-7xl print:mx-0 print:max-w-none">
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
