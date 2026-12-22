import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import DashboardLayout from "../components/dashboard/DashboardLayout.jsx";
import ProtectedRoute from "../components/auth/ProtectedRoute.jsx";
import RoleProtectedRoute from "../components/auth/RoleProtectedRoute.jsx";
import PlatformSuperAdminRoute from "../components/platform/PlatformSuperAdminRoute.jsx";
import PlatformSuperAdminLayout from "../components/platform/PlatformSuperAdminLayout.jsx";
import OrganizationOwnerRoute from "../components/dashboard/OrganizationOwnerRoute.jsx";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { LEGACY_WORKSPACE_ROLES } from "../data/dashboardNavData.js";
import { AudienceProvider } from "../context/AudienceContext.jsx";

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
const ReporterDashboardPage = lazy(() => import("../pages/ReporterDashboardPage.jsx"));
const ScopedManagerDashboardPage = lazy(() =>
  import("../pages/ScopedManagerDashboardPage.jsx")
);
const DesignerDashboardPage = lazy(() =>
  import("../pages/DesignerDashboardPage.jsx")
);
const PrepressDashboardPage = lazy(() =>
  import("../pages/PrepressDashboardPage.jsx")
);
const AdvertisingDashboardPage = lazy(() =>
  import("../pages/AdvertisingDashboardPage.jsx")
);
const CollectionManagerDashboardPage = lazy(() =>
  import("../pages/CollectionManagerDashboardPage.jsx")
);
const CollectionOperatorDashboardPage = lazy(() =>
  import("../pages/CollectionOperatorDashboardPage.jsx")
);
const VerificationOfficerDashboardPage = lazy(() =>
  import("../pages/VerificationOfficerDashboardPage.jsx")
);
const VerificationSupervisorDashboardPage = lazy(() =>
  import("../pages/VerificationSupervisorDashboardPage.jsx")
);
const AuditorDashboardPage = lazy(() =>
  import("../pages/AuditorDashboardPage.jsx")
);
const DrawOfficerDashboardPage = lazy(() =>
  import("../pages/DrawOfficerDashboardPage.jsx")
);
const DashboardArticlesPage = lazy(() => import("../pages/DashboardArticlesPage.jsx"));
const ArticleWorkflowWorkspacePage = lazy(() =>
  import("../pages/ArticleWorkflowWorkspacePage.jsx")
);
const DashboardReviewPage = lazy(() => import("../pages/DashboardReviewPage.jsx"));
const DashboardAnalyticsPage = lazy(() => import("../pages/DashboardAnalyticsPage.jsx"));
const DashboardNewsroomPage = lazy(() => import("../pages/DashboardNewsroomPage.jsx"));
const OrganizationSettingsPage = lazy(() => import("../pages/OrganizationSettingsPage.jsx"));
const OrganizationOwnerControlsPage = lazy(() =>
  import("../pages/OrganizationOwnerControlsPage.jsx")
);
const UserManagementPage = lazy(() => import("../pages/UserManagementPage.jsx"));
const UserProfilePage = lazy(() => import("../pages/UserProfilePage.jsx"));
const NewspapersPage = lazy(() => import("../pages/NewspapersPage.jsx"));
const NewspaperDetailsPage = lazy(() => import("../pages/NewspaperDetailsPage.jsx"));
const EditionsPage = lazy(() => import("../pages/EditionsPage.jsx"));
const CreateEditionPage = lazy(() => import("../pages/CreateEditionPage.jsx"));
const EditionDetailPage = lazy(() => import("../pages/EditionDetailPage.jsx"));
const NewspaperPageDesignerPage = lazy(() => import("../pages/NewspaperPageDesignerPage.jsx"));
const NewspaperTemplatesPage = lazy(() => import("../pages/NewspaperTemplatesPage.jsx"));
const EditionPrintPreviewPage = lazy(() => import("../pages/EditionPrintPreviewPage.jsx"));
const AiNewsroomPage = lazy(() => import("../pages/AiNewsroomPage.jsx"));
const NewsSourcesPage = lazy(() => import("../pages/NewsSourcesPage.jsx"));
const NewsSourceDetailPage = lazy(() => import("../pages/NewsSourceDetailPage.jsx"));
const NewsSourceHistoryPage = lazy(() => import("../pages/NewsSourceHistoryPage.jsx"));
const CollectedNewsPage = lazy(() => import("../pages/CollectedNewsPage.jsx"));
const NewsImportPage = lazy(() => import("../pages/NewsImportPage.jsx"));
const MediaLibraryPage = lazy(() => import("../pages/MediaLibraryPage.jsx"));
const VerificationWorkbenchPage = lazy(() => import("../pages/VerificationWorkbenchPage.jsx"));
const VerificationReportWorkspacePage = lazy(() =>
  import("../pages/VerificationReportWorkspacePage.jsx")
);
const DashboardNotFoundPage = lazy(() =>
  import("../pages/DashboardNotFoundPage.jsx")
);
const PlatformSuperAdminDashboardPage = lazy(() =>
  import("../pages/PlatformSuperAdminDashboardPage.jsx")
);
const PlatformOrganizationsPage = lazy(() =>
  import("../pages/PlatformOrganizationsPage.jsx")
);
const PlatformAccountsPage = lazy(() =>
  import("../pages/PlatformAccountsPage.jsx")
);
const PlatformAuditActivityPage = lazy(() =>
  import("../pages/PlatformAuditActivityPage.jsx")
);
const ChiefEditorDashboardPage = lazy(() =>
  import("../pages/ChiefEditorDashboardPage.jsx")
);
const AudienceAuthPage = lazy(() => import("../pages/AudienceAuthPage.jsx"));
const AudienceDashboardPage = lazy(() => import("../pages/AudienceDashboardPage.jsx"));
const AudienceLayout = lazy(() =>
  import("../components/audience/AudienceLayout.jsx")
);
const AudienceProtectedRoute = lazy(() =>
  import("../components/audience/AudienceProtectedRoute.jsx")
);

const DashboardRouteGate = () => {
  const { pathname } = useLocation();
  const isAudienceWorkspace =
    pathname.startsWith("/dashboard/reader") ||
    pathname.startsWith("/dashboard/participant");
  return isAudienceWorkspace ? (
    <AudienceProvider>
      <AudienceLayout />
    </AudienceProvider>
  ) : (
    <ProtectedRoute>
      <DashboardLayout />
    </ProtectedRoute>
  );
};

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

      <Route
        path="/platform/super-admin"
        element={
          <PlatformSuperAdminRoute>
            <PlatformSuperAdminLayout />
          </PlatformSuperAdminRoute>
        }
      >
        <Route index element={<PlatformSuperAdminDashboardPage />} />
        <Route path="organizations" element={<PlatformOrganizationsPage />} />
        <Route path="accounts" element={<PlatformAccountsPage />} />
        <Route path="activity" element={<PlatformAuditActivityPage />} />
      </Route>

      {/* Authenticated Multi-Tenant Newsroom Dashboard */}
      <Route
        path="/dashboard"
        element={<DashboardRouteGate />}
      >
        <Route index element={<DashboardRedirectPage />} />
        <Route
          path="reader"
          element={
            <AudienceProtectedRoute accountType="Reader">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="reader/bookmarks"
          element={
            <AudienceProtectedRoute accountType="Reader">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="reader/history"
          element={
            <AudienceProtectedRoute accountType="Reader">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="reader/profile"
          element={
            <AudienceProtectedRoute accountType="Reader">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="participant"
          element={
            <AudienceProtectedRoute accountType="Participant">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="participant/bookmarks"
          element={
            <AudienceProtectedRoute accountType="Participant">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="participant/history"
          element={
            <AudienceProtectedRoute accountType="Participant">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
        <Route
          path="participant/profile"
          element={
            <AudienceProtectedRoute accountType="Participant">
              <AudienceDashboardPage />
            </AudienceProtectedRoute>
          }
        />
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
        <Route
          path="reporter"
          element={
            <RoleProtectedRoute allowedRoles={["Reporter"]}>
              <ReporterDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="chief-editor"
          element={
            <RoleProtectedRoute allowedRoles={["ChiefEditor"]}>
              <ChiefEditorDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="state-manager"
          element={
            <RoleProtectedRoute allowedRoles={["StateManager"]}>
              <ScopedManagerDashboardPage role="StateManager" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="edition-manager"
          element={
            <RoleProtectedRoute allowedRoles={["EditionManager"]}>
              <ScopedManagerDashboardPage role="EditionManager" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="designer"
          element={
            <RoleProtectedRoute allowedRoles={["Designer"]}>
              <DesignerDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="prepress"
          element={
            <RoleProtectedRoute allowedRoles={["PrepressOperator"]}>
              <PrepressDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="advertising"
          element={
            <RoleProtectedRoute allowedRoles={["Admin", "AdvertisingManager"]}>
              <AdvertisingDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="collection-manager"
          element={
            <RoleProtectedRoute allowedRoles={["CollectionManager"]}>
              <CollectionManagerDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="collection-operator"
          element={
            <RoleProtectedRoute allowedRoles={["CollectionOperator"]}>
              <CollectionOperatorDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification-officer"
          element={
            <RoleProtectedRoute allowedRoles={["VerificationOfficer"]}>
              <VerificationOfficerDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification-supervisor"
          element={
            <RoleProtectedRoute allowedRoles={["VerificationSupervisor"]}>
              <VerificationSupervisorDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="auditor"
          element={
            <RoleProtectedRoute allowedRoles={["Admin", "Auditor"]}>
              <AuditorDashboardPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="draw-officer"
          element={
            <RoleProtectedRoute allowedRoles={["DrawOfficer"]}>
              <DrawOfficerDashboardPage />
            </RoleProtectedRoute>
          }
        />

        <Route
          path="newsroom"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <DashboardNewsroomPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="articles"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"]}>
              <DashboardArticlesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="articles/:articleId"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Reporter"]}>
              <ArticleWorkflowWorkspacePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="review"
          element={
            <RoleProtectedRoute allowedRoles={["Admin", "Editor", "ChiefEditor"]}>
              <DashboardReviewPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationWorkbenchPage initialTab="overview" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationWorkbenchPage initialTab="reports" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="overview" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/claims"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="claims" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/evidence"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="evidence" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/disagreements"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="disagreements" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/requests"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="requests" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/editorial-review"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="editorial-review" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="verification/reports/:reportId/history"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "VerificationOfficer", "VerificationSupervisor"]}>
              <VerificationReportWorkspacePage section="history" />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="analytics"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <DashboardAnalyticsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="users"
          element={
            <RoleProtectedRoute allowedRoles={["Admin"]}>
              <UserManagementPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="profile"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <UserProfilePage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="settings/organization"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <OrganizationSettingsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="organization-owner"
          element={
            <OrganizationOwnerRoute>
              <OrganizationOwnerControlsPage />
            </OrganizationOwnerRoute>
          }
        />

        <Route
          path="ai-newsroom"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <AiNewsroomPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="ai-generator"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <Navigate to="/dashboard/ai-newsroom" replace />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="sources"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <Navigate to="/dashboard/news-sources" replace />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="news-sources"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <NewsSourcesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="news-sources/:id"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <NewsSourceDetailPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="news-sources/:id/history"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <NewsSourceHistoryPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="collected-news"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <CollectedNewsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="news-import"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <NewsImportPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="newspapers"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer", "PrepressOperator"]}>
              <NewspapersPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="newspapers/:newspaperId"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer", "PrepressOperator"]}>
              <NewspaperDetailsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="editions"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer", "PrepressOperator"]}>
              <EditionsPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="editions/create"
          element={
            <RoleProtectedRoute allowedRoles={["Admin", "Editor", "ChiefEditor"]}>
              <CreateEditionPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="editions/:editionId/pages"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"]}>
              <NewspaperPageDesignerPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="templates"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer"]}>
              <NewspaperTemplatesPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="editions/:editionId/print"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor", "Designer", "PrepressOperator"]}>
              <EditionPrintPreviewPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="editions/:editionId"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <EditionDetailPage />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="media"
          element={
            <RoleProtectedRoute allowedRoles={[...LEGACY_WORKSPACE_ROLES, "ChiefEditor"]}>
              <MediaLibraryPage />
            </RoleProtectedRoute>
          }
        />
        <Route path="*" element={<DashboardNotFoundPage />} />
      </Route>

      <Route
        element={
          <AudienceProvider>
            <AppLayout />
          </AudienceProvider>
        }
      >
        <Route path="/reader/login" element={<AudienceAuthPage mode="login" />} />
        <Route path="/reader/register" element={<AudienceAuthPage mode="register" />} />
      </Route>
    </Routes>
  </Suspense>
);

export default AppRouter;
