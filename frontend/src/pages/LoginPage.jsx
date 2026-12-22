import { Navigate, useLocation } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import LoginForm from "../components/auth/LoginForm.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";
import { resolveStaffLoginRedirect } from "../utils/loginRedirect.js";

const LoginPage = () => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  const redirectTarget = resolveStaffLoginRedirect(location.state?.from);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner branded label="Checking active session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return (
      <Navigate
        to={redirectTarget.to}
        state={redirectTarget.state}
        replace
      />
    );
  }

  return (
    <AuthLayout
      eyebrow="Workspace Sign-In"
      title="Sign in to PRESSORA"
      subtitle="Enter your editorial credentials to access your assigned newsroom desk."
    >
      <LoginForm />
    </AuthLayout>
  );
};

export default LoginPage;
