import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Sparkles } from "lucide-react";
import { PRICING_TIERS } from "../data/landingData.js";

const GetStartedPage = () => {
  const [searchParams] = useSearchParams();
  const initialPlan = searchParams.get("plan") || "newsroom";

  const [selectedPlan, setSelectedPlan] = useState(
    PRICING_TIERS.some((t) => t.id === initialPlan) ? initialPlan : "newsroom"
  );
  const [publicationName, setPublicationName] = useState("");
  const [editorialEmail, setEditorialEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!publicationName.trim() || !editorialEmail.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 transition hover:text-[#111315]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to PRESSORA</span>
      </Link>

      <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-rose-800 uppercase">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Workspace Onboarding Preview</span>
        </div>

        <h1 className="mt-2 font-serif text-3xl font-semibold text-[#111315]">
          Configure Your Newsroom Workspace
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Select an illustrative edition tier and enter your publication profile
          to preview PRESSORA onboarding.
        </p>

        {submitted ? (
          <div className="mt-8 rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-700" />
            <h2 className="mt-3 font-serif text-xl font-semibold text-[#111315]">
              Onboarding Preview Ready
            </h2>
            <p className="mt-2 text-sm text-stone-700">
              Profile prepared for <span className="font-semibold">{publicationName}</span>{" "}
              ({selectedPlan} plan). Backend tenant provisioning is scheduled for
              the next implementation phase.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="rounded-lg bg-[#111315] px-4 py-2 text-xs font-medium text-white transition hover:bg-stone-800"
              >
                Return Home
              </Link>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-800 transition hover:bg-stone-50"
              >
                Edit Selection
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <span className="block text-xs font-medium text-stone-700">
                Illustrative Plan Tier
              </span>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {PRICING_TIERS.map((tier) => {
                  const active = selectedPlan === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setSelectedPlan(tier.id)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        active
                          ? "border-[#111315] bg-[#FAF8F5] ring-1 ring-[#111315]"
                          : "border-stone-200 bg-white hover:border-stone-300"
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#111315]">
                        {tier.name}
                      </p>
                      <p className="mt-1 font-mono text-xs text-stone-500">
                        {tier.annualPrice}
                        {tier.annualPrice !== "Custom" ? "/mo" : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pub-name"
                  className="block text-xs font-medium text-stone-700"
                >
                  Publication Name
                </label>
                <input
                  id="pub-name"
                  type="text"
                  required
                  value={publicationName}
                  onChange={(e) => setPublicationName(e.target.value)}
                  placeholder="The Meridian Chronicle"
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#111315] placeholder-stone-400 focus:border-rose-800 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="pub-email"
                  className="block text-xs font-medium text-stone-700"
                >
                  Managing Editor Email
                </label>
                <input
                  id="pub-email"
                  type="email"
                  required
                  value={editorialEmail}
                  onChange={(e) => setEditorialEmail(e.target.value)}
                  placeholder="desk@publication.org"
                  className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-[#111315] placeholder-stone-400 focus:border-rose-800 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#111315] px-5 py-3 text-sm font-medium text-white transition hover:bg-stone-800"
            >
              Preview Workspace Setup
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default GetStartedPage;
