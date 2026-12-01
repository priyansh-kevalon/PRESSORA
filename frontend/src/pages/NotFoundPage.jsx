import { Link } from "react-router-dom";

const NotFoundPage = () => (
  <div className="mx-auto max-w-md px-4 py-20 text-center">
    <p className="text-xs font-semibold tracking-widest text-blue-700 uppercase">
      404
    </p>
    <h1 className="mt-2 font-serif text-3xl font-bold text-[#0B132B]">
      Page not found
    </h1>
    <p className="mt-2 text-sm text-slate-600">
      The requested route does not exist in this application.
    </p>
    <Link
      to="/"
      className="mt-6 inline-block rounded-lg bg-[#0B132B] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#132043]"
    >
      Return to Home
    </Link>
  </div>
);

export default NotFoundPage;
