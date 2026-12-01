import { Outlet } from "react-router-dom";
import Header from "./Header.jsx";
import Footer from "./Footer.jsx";

const AppLayout = () => (
  <div id="top" className="flex min-h-screen flex-col bg-[#FAF8F5] text-[#111315]">
    <Header />
    <main className="flex-1">
      <Outlet />
    </main>
    <Footer />
  </div>
);

export default AppLayout;
