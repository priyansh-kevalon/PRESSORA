import { Route, Routes } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import HomePage from "../pages/HomePage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import GetStartedPage from "../pages/GetStartedPage.jsx";
import SystemStatusPage from "../pages/SystemStatusPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";

const AppRouter = () => (
  <Routes>
    <Route element={<AppLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/get-started" element={<GetStartedPage />} />
      <Route path="/system-status" element={<SystemStatusPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Routes>
);

export default AppRouter;
