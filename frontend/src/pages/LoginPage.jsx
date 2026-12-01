import { Navigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import LoginForm from "../components/auth/LoginForm.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";

const LoginPage = () => {
  const { isAuthenticated, loading, user, getDashboardPathForRole } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner label="Checking active session..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(user?.role)} replace />;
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
