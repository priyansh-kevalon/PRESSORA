import { Navigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout.jsx";
import RegisterForm from "../components/auth/RegisterForm.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useAuth } from "../hooks/useAuth.js";

const RegisterPage = () => {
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
      eyebrow="Create Newsroom Account"
      title="Register for PRESSORA"
      subtitle="Create your editorial account. All public registrations start with the Journalist role and require email verification."
    >
      <RegisterForm />
    </AuthLayout>
  );
};

export default RegisterPage;
