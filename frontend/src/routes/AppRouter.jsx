import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import DashboardLayout from "../components/dashboard/DashboardLayout.jsx";
import ProtectedRoute from "../components/auth/ProtectedRoute.jsx";
import RoleProtectedRoute from "../components/auth/RoleProtectedRoute.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";

import HomePage from "../pages/HomePage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import RegisterPage from "../pages/RegisterPage.jsx";

const FeaturesPage = lazy(() => import("../pages/FeaturesPage.jsx"));
const SolutionsPage = lazy(() => import("../pages/SolutionsPage.jsx"));
const AboutPage = lazy(() => import("../pages/AboutPage.jsx"));
const PricingPage = lazy(() => import("../pages/PricingPage.jsx"));
const ContactPage = lazy(() => import("../pages/ContactPage.jsx"));
const ForgotPasswordPage = lazy(() => import("../pages/ForgotPasswordPage.jsx"));
const ResetPasswordPage = lazy(() => import("../pages/ResetPasswordPage.jsx"));
const VerifyEmailPage = lazy(() => import("../pages/VerifyEmailPage.jsx"));
const AcceptInvitationPage = lazy(() => import("../pages/AcceptInvitationPage.jsx"));
const SystemStatusPage = lazy(() => import("../pages/SystemStatusPage.jsx"));
const NotFoundPage = lazy(() => import("../pages/NotFoundPage.jsx"));

const DashboardRedirectPage = lazy(() => import("../pages/DashboardRedirectPage.jsx"));
const AdminDashboardPage = lazy(() => import("../pages/AdminDashboardPage.jsx"));
const EditorDashboardPage = lazy(() => import("../pages/EditorDashboardPage.jsx"));
const JournalistDashboardPage = lazy(() => import("../pages/JournalistDashboardPage.jsx"));
const DashboardArticlesPage = lazy(() => import("../pages/DashboardArticlesPage.jsx"));
const ArticleWorkflowWorkspacePage = lazy(() =>
  import("../pages/ArticleWorkflowWorkspacePage.jsx")
);
const DashboardReviewPage = lazy(() => import("../pages/DashboardReviewPage.jsx"));
const DashboardAnalyticsPage = lazy(() => import("../pages/DashboardAnalyticsPage.jsx"));
const DashboardNewsroomPage = lazy(() => import("../pages/DashboardNewsroomPage.jsx"));
const OrganizationSettingsPage = lazy(() => import("../pages/OrganizationSettingsPage.jsx"));
const UserManagementPage = lazy(() => import("../pages/UserManagementPage.jsx"));
const UserProfilePage = lazy(() => import("../pages/UserProfilePage.jsx"));
const NewspapersPage = lazy(() => import("../pages/NewspapersPage.jsx"));
const NewspaperDetailsPage = lazy(() => import("../pages/NewspaperDetailsPage.jsx"));
const EditionsPage = lazy(() => import("../pages/EditionsPage.jsx"));
const CreateEditionPage = lazy(() => import("../pages/CreateEditionPage.jsx"));
const EditionDetailPage = lazy(() => import("../pages/EditionDetailPage.jsx"));
const NewspaperPageDesignerPage = lazy(() => import("../pages/NewspaperPageDesignerPage.jsx"));
const EditionPrintPreviewPage = lazy(() => import("../pages/EditionPrintPreviewPage.jsx"));
const AiNewsroomPage = lazy(() => import("../pages/AiNewsroomPage.jsx"));
const NewsSourcesPage = lazy(() => import("../pages/NewsSourcesPage.jsx"));
const NewsSourceDetailPage = lazy(() => import("../pages/NewsSourceDetailPage.jsx"));
const NewsSourceHistoryPage = lazy(() => import("../pages/NewsSourceHistoryPage.jsx"));
const CollectedNewsPage = lazy(() => import("../pages/CollectedNewsPage.jsx"));
const NewsImportPage = lazy(() => import("../pages/NewsImportPage.jsx"));
const DashboardModulePage = lazy(() => import("../pages/DashboardModulePage.jsx"));
const VerificationWorkbenchPage = lazy(() => import("../pages/VerificationWorkbenchPage.jsx"));
const VerificationReportWorkspacePage = lazy(() =>
  import("../pages/VerificationReportWorkspacePage.jsx")
);
const DashboardNotFoundPage = lazy(() =>
  import("../pages/DashboardNotFoundPage.jsx")
);

const RouteFallback = () => (
  <div className="flex min-h-[260px] items-center justify-center p-8">
    <LoadingSpinner label="Loading workspace..." />
  </div>
);

const AppRouter = () => (
  <Suspense fallback={<RouteFallback />}>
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
        <Route path="articles/:articleId" element={<ArticleWorkflowWorkspacePage />} />
        <Route
          path="review"
          element={
            <RoleProtectedRoute allowedRoles={["Admin", "Editor"]}>
              <DashboardReviewPage />
            </RoleProtectedRoute>
          }
        />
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
        <Route
          path="editions/:editionId/pages"
          element={<NewspaperPageDesignerPage />}
        />
        <Route
          path="editions/:editionId/print"
          element={<EditionPrintPreviewPage />}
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
        <Route path="*" element={<DashboardNotFoundPage />} />
      </Route>
    </Routes>
  </Suspense>
);

export default AppRouter;
