import { Link } from "react-router-dom";
import { Globe, Mail, Newspaper, Rss } from "lucide-react";
import BrandLogo from "../common/BrandLogo.jsx";
import {
  FOOTER_ACCOUNT_LINKS,
  FOOTER_PLATFORM_LINKS,
  NAV_ITEMS,
} from "../../data/navigationData.js";

const Footer = () => (
  <footer className="border-t border-slate-800 bg-[#0B132B] text-slate-300">
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
        <div className="md:col-span-4">
          <Link to="/" className="inline-block" aria-label="PRESSORA Home">
            <BrandLogo size="md" surface="dark" />
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            AI-powered newspaper automation and editorial management platform
            designed for global newsrooms demanding accuracy, multilingual
            precision, and full editorial governance.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <Link
              to="/solutions"
              aria-label="Global Newsroom Solutions"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#132043] text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <Globe className="h-4 w-4" />
            </Link>
            <Link
              to="/features"
              aria-label="Newspaper Automation Features"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#132043] text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <Newspaper className="h-4 w-4" />
            </Link>
            <Link
              to="/contact"
              aria-label="Contact Editorial Team"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#132043] text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <Mail className="h-4 w-4" />
            </Link>
            <Link
              to="/system-status"
              aria-label="System Health Status"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-800 bg-[#132043] text-slate-300 transition hover:border-blue-500/50 hover:text-white"
            >
              <Rss className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="md:col-span-2">
          <h3 className="text-xs font-semibold tracking-[0.16em] text-blue-400 uppercase">
            Navigation
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="text-slate-300 transition hover:text-white"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-3">
          <h3 className="text-xs font-semibold tracking-[0.16em] text-blue-400 uppercase">
            Platform
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {FOOTER_PLATFORM_LINKS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="text-slate-300 transition hover:text-white"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="md:col-span-3">
          <h3 className="text-xs font-semibold tracking-[0.16em] text-blue-400 uppercase">
            Company &amp; Access
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {FOOTER_ACCOUNT_LINKS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="text-slate-300 transition hover:text-white"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-800/90 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
        <p>&copy; {new Date().getFullYear()} PRESSORA. All rights reserved.</p>
        <p>AI-Powered Newspaper Automation &amp; Editorial Management Platform</p>
      </div>
    </div>
  </footer>
);

export default Footer;
