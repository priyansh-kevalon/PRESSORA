import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Mail } from "lucide-react";

const FinalCtaSection = () => {
  const [formState, setFormState] = useState({
    name: "",
    email: "",
    publication: "",
    message: "",
  });
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormState((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!formState.name.trim() || !formState.email.trim()) {
      return;
    }
    setSubmitted(true);
  };

  return (
    <section
      id="contact"
      className="scroll-mt-20 bg-[#181A1E] py-20 text-stone-100 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <p className="text-xs font-semibold tracking-[0.18em] text-rose-400 uppercase">
              Ready for Modern Publishing
            </p>
            <h2 className="mt-3 font-serif text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Transform Your Newsroom with PRESSORA.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-stone-300">
              Bring structured AI drafting, localized multi-language editions,
              and automated newspaper pagination to your editorial desks while
              keeping final journalistic sign-off firmly in human hands.
            </p>

            <div className="mt-8 flex flex-col gap-3.5 sm:flex-row">
              <Link
                to="/get-started"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-6 py-3.5 text-sm font-semibold text-[#111315] transition hover:bg-stone-200"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/system-status"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-stone-700 bg-stone-900 px-6 py-3.5 text-sm font-medium text-stone-200 transition hover:border-stone-500 hover:text-white"
              >
                <span>View System Status</span>
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="rounded-2xl border border-stone-800 bg-[#111315] p-6 sm:p-8 lg:col-span-6"
          >
            <div className="flex items-center justify-between gap-2 border-b border-stone-800 pb-4">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 text-rose-400" aria-hidden="true" />
                <h3 className="font-serif text-xl font-semibold text-white">
                  Request an Editorial Walkthrough
                </h3>
              </div>
              <span className="text-[11px] text-stone-400">Contact Preview</span>
            </div>

            {submitted ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                <h4 className="mt-4 font-serif text-xl font-semibold text-white">
                  Inquiry Recorded in Preview Mode
                </h4>
                <p className="mt-2 text-sm text-stone-400">
                  Thank you, <span className="text-stone-200">{formState.name}</span>.
                  External CRM/email delivery is not connected in this frontend
                  foundation phase.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setFormState({ name: "", email: "", publication: "", message: "" });
                  }}
                  className="mt-6 rounded-lg border border-stone-700 px-4 py-2 text-xs font-medium text-stone-200 transition hover:bg-stone-800"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-medium text-stone-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      required
                      value={formState.name}
                      onChange={handleChange}
                      placeholder="Elena Rostova"
                      className="mt-1.5 w-full rounded-lg border border-stone-800 bg-stone-900 px-3.5 py-2.5 text-sm text-white placeholder-stone-500 focus:border-rose-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-medium text-stone-300"
                    >
                      Work Email
                    </label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      required
                      value={formState.email}
                      onChange={handleChange}
                      placeholder="editor@publication.org"
                      className="mt-1.5 w-full rounded-lg border border-stone-800 bg-stone-900 px-3.5 py-2.5 text-sm text-white placeholder-stone-500 focus:border-rose-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-publication"
                    className="block text-xs font-medium text-stone-300"
                  >
                    Publication / Media Group
                  </label>
                  <input
                    id="contact-publication"
                    name="publication"
                    type="text"
                    value={formState.publication}
                    onChange={handleChange}
                    placeholder="The Meridian Chronicle"
                    className="mt-1.5 w-full rounded-lg border border-stone-800 bg-stone-900 px-3.5 py-2.5 text-sm text-white placeholder-stone-500 focus:border-rose-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-medium text-stone-300"
                  >
                    Editorial Workflow Goals
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={3}
                    value={formState.message}
                    onChange={handleChange}
                    placeholder="Multi-language editions, print automation, desk approvals..."
                    className="mt-1.5 w-full rounded-lg border border-stone-800 bg-stone-900 px-3.5 py-2.5 text-sm text-white placeholder-stone-500 focus:border-rose-700 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-800 px-5 py-3 text-sm font-medium text-white transition hover:bg-rose-700"
                >
                  <span>Request Newsroom Demo</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default FinalCtaSection;
