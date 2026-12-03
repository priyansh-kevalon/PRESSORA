import { Navigate } from "react-router-dom";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { useOrganization } from "../hooks/useOrganization.js";

const DashboardRedirectPage = () => {
  const { loading, isAuthenticated, getDashboardPathForRole } = useAuth();
  const { activeRole, loading: orgLoading } = useOrganization();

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

  return <Navigate to={getDashboardPathForRole(activeRole)} replace />;
};

export default DashboardRedirectPage;
