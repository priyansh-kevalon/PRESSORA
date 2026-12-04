import { Link } from "react-router-dom";

const DashboardNotFoundPage = () => (
  <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
    <p className="text-xs font-semibold tracking-widest text-blue-700 uppercase">
      Dashboard Route
    </p>
    <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B132B]">
      Page not found
    </h1>
    <p className="mt-3 text-sm text-slate-600">
      The dashboard page you requested does not exist or may have moved.
    </p>
    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
      <Link
        to="/dashboard"
        className="inline-flex rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#132043]"
      >
        Go to Dashboard
      </Link>
      <Link
        to="/dashboard/articles"
        className="inline-flex rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
      >
        View Articles
      </Link>
    </div>
  </div>
);

export default DashboardNotFoundPage;
