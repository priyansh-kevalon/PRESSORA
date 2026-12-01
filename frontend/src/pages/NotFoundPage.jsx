import { Link } from "react-router-dom";

const NotFoundPage = () => (
  <div className="mx-auto max-w-md py-16 text-center">
    <p className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
      404
    </p>
    <h1 className="mt-2 font-serif text-3xl font-bold text-stone-900">
      Page not found
    </h1>
    <p className="mt-2 text-sm text-stone-600">
      The requested route does not exist in this application.
    </p>
    <Link
      to="/"
      className="mt-6 inline-block rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-800"
    >
      Return to System Status
    </Link>
  </div>
);

export default NotFoundPage;
