import { Navigate, useLocation } from "react-router-dom";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";
import { resolvePostLoginDashboardTarget } from "../utils/loginRedirect.js";

const DashboardRedirectPage = () => {
  const { loading, isAuthenticated, getDashboardPathForRole } = useAuth();
  const { activeOrganization, activeRole, loading: orgLoading } = useOrganization();
  const location = useLocation();

  if (loading || (isAuthenticated && orgLoading)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner branded label="Routing to your newsroom workspace..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const targetPath = resolvePostLoginDashboardTarget({
    intendedFrom: location.state?.intendedFrom,
    activeRole,
    isOwner: activeOrganization?.isOwner === true,
    fallbackPath: getDashboardPathForRole(activeRole),
  });

  return <Navigate to={targetPath} replace />;
};

export default DashboardRedirectPage;
