import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import DashboardLayout from "../components/dashboard/DashboardLayout.jsx";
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
import DashboardArticlesPage from "../pages/DashboardArticlesPage.jsx";
import DashboardReviewPage from "../pages/DashboardReviewPage.jsx";
import DashboardAnalyticsPage from "../pages/DashboardAnalyticsPage.jsx";
import DashboardNewsroomPage from "../pages/DashboardNewsroomPage.jsx";
import OrganizationSettingsPage from "../pages/OrganizationSettingsPage.jsx";
import UserManagementPage from "../pages/UserManagementPage.jsx";
import UserProfilePage from "../pages/UserProfilePage.jsx";
import AcceptInvitationPage from "../pages/AcceptInvitationPage.jsx";
import NewspapersPage from "../pages/NewspapersPage.jsx";
import NewspaperDetailsPage from "../pages/NewspaperDetailsPage.jsx";
import EditionsPage from "../pages/EditionsPage.jsx";
import CreateEditionPage from "../pages/CreateEditionPage.jsx";
import EditionDetailPage from "../pages/EditionDetailPage.jsx";
import AiNewsroomPage from "../pages/AiNewsroomPage.jsx";
import NewsSourcesPage from "../pages/NewsSourcesPage.jsx";
import NewsSourceDetailPage from "../pages/NewsSourceDetailPage.jsx";
import NewsSourceHistoryPage from "../pages/NewsSourceHistoryPage.jsx";
import CollectedNewsPage from "../pages/CollectedNewsPage.jsx";
import NewsImportPage from "../pages/NewsImportPage.jsx";
import DashboardModulePage from "../pages/DashboardModulePage.jsx";
import VerificationWorkbenchPage from "../pages/VerificationWorkbenchPage.jsx";
import VerificationReportWorkspacePage from "../pages/VerificationReportWorkspacePage.jsx";
import SystemStatusPage from "../pages/SystemStatusPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";

const AppRouter = () => (
  <Routes>
    {/* Public Website & Auth Routes */}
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
      <Route path="/invitations/accept/:token" element={<AcceptInvitationPage />} />

      <Route path="/system-status" element={<SystemStatusPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>

    {/* Authenticated Multi-Tenant Newsroom Dashboard */}
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      <Route index element={<DashboardRedirectPage />} />
      <Route
        path="admin"
        element={
          <RoleProtectedRoute allowedRoles={["Admin"]}>
            <AdminDashboardPage />
          </RoleProtectedRoute>
        }
      />
      <Route
        path="editor"
        element={
          <RoleProtectedRoute allowedRoles={["Admin", "Editor"]}>
            <EditorDashboardPage />
          </RoleProtectedRoute>
        }
      />
      <Route
        path="journalist"
        element={
          <RoleProtectedRoute allowedRoles={["Admin", "Editor", "Journalist"]}>
            <JournalistDashboardPage />
          </RoleProtectedRoute>
        }
      />

      <Route path="newsroom" element={<DashboardNewsroomPage />} />
      <Route path="articles" element={<DashboardArticlesPage />} />
      <Route path="review" element={<DashboardReviewPage />} />
      <Route
        path="verification"
        element={<VerificationWorkbenchPage initialTab="overview" />}
      />
      <Route
        path="verification/reports"
        element={<VerificationWorkbenchPage initialTab="reports" />}
      />
      <Route
        path="verification/reports/:reportId"
        element={<VerificationReportWorkspacePage section="overview" />}
      />
      <Route
        path="verification/reports/:reportId/claims"
        element={<VerificationReportWorkspacePage section="claims" />}
      />
      <Route
        path="verification/reports/:reportId/evidence"
        element={<VerificationReportWorkspacePage section="evidence" />}
      />
      <Route
        path="verification/reports/:reportId/disagreements"
        element={<VerificationReportWorkspacePage section="disagreements" />}
      />
      <Route
        path="verification/reports/:reportId/requests"
        element={<VerificationReportWorkspacePage section="requests" />}
      />
      <Route
        path="verification/reports/:reportId/editorial-review"
        element={<VerificationReportWorkspacePage section="editorial-review" />}
      />
      <Route
        path="verification/reports/:reportId/history"
        element={<VerificationReportWorkspacePage section="history" />}
      />
      <Route path="analytics" element={<DashboardAnalyticsPage />} />
      <Route
        path="users"
        element={
          <RoleProtectedRoute allowedRoles={["Admin"]}>
            <UserManagementPage />
          </RoleProtectedRoute>
        }
      />
      <Route path="profile" element={<UserProfilePage />} />
      <Route
        path="settings/organization"
        element={<OrganizationSettingsPage />}
      />

      <Route path="ai-newsroom" element={<AiNewsroomPage />} />
      <Route
        path="ai-generator"
        element={<Navigate to="/dashboard/ai-newsroom" replace />}
      />
      <Route
        path="sources"
        element={<Navigate to="/dashboard/news-sources" replace />}
      />
      <Route path="news-sources" element={<NewsSourcesPage />} />
      <Route path="news-sources/:id" element={<NewsSourceDetailPage />} />
      <Route path="news-sources/:id/history" element={<NewsSourceHistoryPage />} />
      <Route path="collected-news" element={<CollectedNewsPage />} />
      <Route path="news-import" element={<NewsImportPage />} />
      <Route path="newspapers" element={<NewspapersPage />} />
      <Route
        path="newspapers/:newspaperId"
        element={<NewspaperDetailsPage />}
      />
      <Route path="editions" element={<EditionsPage />} />
      <Route
        path="editions/create"
        element={
          <RoleProtectedRoute allowedRoles={["Admin", "Editor"]}>
            <CreateEditionPage />
          </RoleProtectedRoute>
        }
      />
      <Route path="editions/:editionId" element={<EditionDetailPage />} />
      <Route
        path="media"
        element={
          <DashboardModulePage
            category="Assets"
            title="Media Library"
            description="Centralized photojournalism archive, caption verification, and CMYK print image readiness."
          />
        }
      />
    </Route>
  </Routes>
);

export default AppRouter;
