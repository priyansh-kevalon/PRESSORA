import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import ProtectedRoute from "../components/auth/ProtectedRoute.jsx";
import RoleProtectedRoute from "../components/auth/RoleProtectedRoute.jsx";
import HomePage from "../pages/HomePage.jsx";
import FeaturesPage from "../pages/FeaturesPage.jsx";
import SolutionsPage from "../pages/SolutionsPage.jsx";
import AboutPage from "../pages/AboutPage.jsx";
import PricingPage from "../pages/PricingPage.jsx";
import ContactPage from "../pages/ContactPage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import RegisterPage from "../pages/RegisterPage.jsx";
import ForgotPasswordPage from "../pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "../pages/ResetPasswordPage.jsx";
import VerifyEmailPage from "../pages/VerifyEmailPage.jsx";
import DashboardRedirectPage from "../pages/DashboardRedirectPage.jsx";
import AdminDashboardPage from "../pages/AdminDashboardPage.jsx";
import EditorDashboardPage from "../pages/EditorDashboardPage.jsx";
import JournalistDashboardPage from "../pages/JournalistDashboardPage.jsx";
import SystemStatusPage from "../pages/SystemStatusPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";

const AppRouter = () => (
  <Routes>
    <Route element={<AppLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/solutions" element={<SolutionsPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/contact" element={<ContactPage />} />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/get-started" element={<Navigate to="/register" replace />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
      <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardRedirectPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dashboard/admin"
        element={
          <RoleProtectedRoute allowedRoles={["Admin"]}>
            <AdminDashboardPage />
          </RoleProtectedRoute>
        }
      />
      <Route
        path="/dashboard/editor"
        element={
          <RoleProtectedRoute allowedRoles={["Admin", "Editor"]}>
            <EditorDashboardPage />
          </RoleProtectedRoute>
        }
      />
      <Route
        path="/dashboard/journalist"
        element={
          <RoleProtectedRoute allowedRoles={["Admin", "Editor", "Journalist"]}>
            <JournalistDashboardPage />
          </RoleProtectedRoute>
        }
      />

      <Route path="/system-status" element={<SystemStatusPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Routes>
);

export default AppRouter;
