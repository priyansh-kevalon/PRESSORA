import { Navigate, useLocation } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import LoginForm from "../components/auth/LoginForm.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";

const LoginPage = () => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  const fromPath = location.state?.from?.pathname;
  const redirectTarget =
    typeof fromPath === "string" && fromPath.startsWith("/") && fromPath !== "/login"
      ? fromPath
      : "/dashboard";

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner branded label="Checking active session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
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
