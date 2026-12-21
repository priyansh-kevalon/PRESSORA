import { Navigate, useLocation } from "react-router-dom";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useAuth } from "../../hooks/useAuth.js";

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, suppressAuthRedirect } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner branded label="Verifying newsroom session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        state={suppressAuthRedirect ? null : { from: location }}
        replace
      />
    );
  }

  return children;
};

export default ProtectedRoute;
