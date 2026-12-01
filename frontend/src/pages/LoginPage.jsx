import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Info, Lock } from "lucide-react";

const LoginPage = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [noticeVisible, setNoticeVisible] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    setNoticeVisible(true);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 transition hover:text-[#111315]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to PRESSORA</span>
      </Link>

      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-rose-800 uppercase">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Newsroom Workspace</span>
        </div>

        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#111315]">
          Sign in to PRESSORA
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Access your editorial desks, translation queues, and print layouts.
        </p>

        {noticeVisible && (
          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>
              Authentication endpoints are not yet enabled in this phase. This
              screen previews the workspace sign-in flow without performing fake
              authentication.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-stone-700"
            >
              Editorial Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="editor@publication.org"
              className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#111315] placeholder-stone-400 focus:border-rose-800 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-stone-700"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#111315] placeholder-stone-400 focus:border-rose-800 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[#111315] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-stone-800"
          >
            Continue to Workspace
          </button>
        </form>

        <p className="mt-6 border-t border-stone-100 pt-4 text-center text-xs text-stone-500">
          Setting up a new publication?{" "}
          <Link to="/get-started" className="font-semibold text-rose-800 hover:underline">
            Get Started
          </Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
