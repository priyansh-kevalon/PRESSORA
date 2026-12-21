import { Navigate } from "react-router-dom";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useOrganization } from "../../hooks/useOrganization.js";

const OrganizationOwnerRoute = ({ children }) => {
  const { activeOrganization, loading } = useOrganization();

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center p-8">
        <LoadingSpinner label="Checking organization ownership..." />
      </div>
    );
  }

  if (!activeOrganization?.isOwner) {
    return <Navigate to="/dashboard/settings/organization" replace />;
  }

  return children;
};

export default OrganizationOwnerRoute;
