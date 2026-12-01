import { Link, useLocation, useNavigate } from "react-router-dom";
import { Globe, Mail, Newspaper, Rss } from "lucide-react";
import BrandLogo from "../common/BrandLogo.jsx";
import { NAV_LINKS } from "../../data/landingData.js";

const RESOURCE_LINKS = [
  { label: "Platform Preview", type: "hash", target: "platform-preview" },
  { label: "FAQ", type: "hash", target: "faq" },
  { label: "System Status", type: "route", target: "/system-status" },
  { label: "Workspace Login", type: "route", target: "/login" },
];

const Footer = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionLink = (event, sectionId) => {
    event.preventDefault();
    if (location.pathname !== "/") {
      navigate(`/#${sectionId}`);
      return;
    }
    if (sectionId === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <footer className="border-t border-stone-800 bg-[#111315] text-stone-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <a
              href="#top"
              onClick={(e) => handleSectionLink(e, "top")}
              className="inline-block"
            >
              <BrandLogo dark />
            </a>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-stone-400">
              AI-powered newspaper automation and editorial management built for
              global newsrooms that value journalistic rigor, speed, and
              human-in-the-loop authority.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <a
                href="#contact"
                onClick={(e) => handleSectionLink(e, "contact")}
                aria-label="Global Edition Inquiry"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-400 transition hover:border-stone-700 hover:text-white"
              >
                <Globe className="h-4 w-4" />
              </a>
              <a
                href="#platform-preview"
                onClick={(e) => handleSectionLink(e, "platform-preview")}
                aria-label="Newsroom Showcase"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-400 transition hover:border-stone-700 hover:text-white"
              >
                <Newspaper className="h-4 w-4" />
              </a>
              <a
                href="mailto:editorial@pressora.example"
                aria-label="Email PRESSORA"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-400 transition hover:border-stone-700 hover:text-white"
              >
                <Mail className="h-4 w-4" />
              </a>
              <a
                href="#solutions"
                onClick={(e) => handleSectionLink(e, "solutions")}
                aria-label="PRESSORA Editorial Wire"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-800 bg-stone-900 text-stone-400 transition hover:border-stone-700 hover:text-white"
              >
                <Rss className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-stone-400 uppercase">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {NAV_LINKS.map((item) => (
                <li key={item.sectionId}>
                  <a
                    href={`#${item.sectionId}`}
                    onClick={(e) => handleSectionLink(e, item.sectionId)}
                    className="text-stone-300 transition hover:text-white"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold tracking-[0.16em] text-stone-400 uppercase">
              Resources &amp; Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {RESOURCE_LINKS.map((item) => (
                <li key={item.label}>
                  {item.type === "route" ? (
                    <Link
                      to={item.target}
                      className="text-stone-300 transition hover:text-white"
                    >
                      {item.label}
                    </Link>
                  ) : (
                    <a
                      href={`#${item.target}`}
                      onClick={(e) => handleSectionLink(e, item.target)}
                      className="text-stone-300 transition hover:text-white"
                    >
                      {item.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-stone-800/80 pt-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} PRESSORA. All rights reserved.</p>
          <p>Global Newsroom Automation &amp; Editorial Management Platform</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
