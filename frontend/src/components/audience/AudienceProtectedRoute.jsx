import { Navigate, useLocation } from "react-router-dom";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useAudience } from "../../hooks/useAudience.js";

const AudienceProtectedRoute = ({ children, accountType }) => {
  const { account, loading, error, refreshAccount } = useAudience();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center p-8">
        <LoadingSpinner label="Loading audience account..." />
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="mx-auto my-10 max-w-xl rounded-xl bg-red-50 p-5 text-sm text-red-800">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => refreshAccount()}
          className="mt-3 font-semibold underline"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!account) {
    return <Navigate to="/reader/login" replace state={{ from: location }} />;
  }
  if (accountType && account.accountType !== accountType) {
    return (
      <Navigate
        to={account.accountType === "Participant" ? "/dashboard/participant" : "/dashboard/reader"}
        replace
      />
    );
  }
  return children;
};

export default AudienceProtectedRoute;
