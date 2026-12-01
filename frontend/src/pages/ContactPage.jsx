import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CheckCircle2,
  Clock,
  Info,
  Mail,
  MapPin,
  Send,
} from "lucide-react";
import PageHero from "../components/common/PageHero.jsx";
import { submitContactEnquiry } from "../services/contactService.js";

const INITIAL_FORM = {
  fullName: "",
  email: "",
  organization: "",
  subject: "",
  teamSize: "10-50 seats",
  languagesCount: "2-5 languages",
  message: "",
};

const ContactPage = () => {
  const [enquiryType, setEnquiryType] = useState("general");
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [statusNotice, setStatusNotice] = useState(null);

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim()) {
      nextErrors.fullName = "Full name is required.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = "Please enter a valid work email address.";
    }
    if (enquiryType === "business" && !form.organization.trim()) {
      nextErrors.organization = "Publication or organization name is required for business enquiries.";
    }
    if (enquiryType === "general" && !form.subject.trim()) {
      nextErrors.subject = "Please provide a brief subject.";
    }
    if (form.message.trim().length < 15) {
      nextErrors.message = "Please enter at least 15 characters describing your request.";
    }
    return nextErrors;
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatusNotice(null);

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        enquiryType,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        organization: form.organization.trim(),
        subject:
          enquiryType === "business"
            ? `Business Enquiry (${form.teamSize}, ${form.languagesCount})`
            : form.subject.trim(),
        ...(enquiryType === "business" && {
          teamSize: form.teamSize,
          languagesCount: form.languagesCount,
        }),
        message: form.message.trim(),
      };

      const response = await submitContactEnquiry(payload);
      setStatusNotice({
        type: "success",
        title: "Enquiry Submitted",
        detail:
          response?.message ||
          "Your message has been delivered to the PRESSORA API.",
      });
      setForm(INITIAL_FORM);
    } catch (err) {
      if (err.statusCode === 404) {
        setStatusNotice({
          type: "info",
          title: "Backend Contact Route Not Yet Mounted",
          detail:
            "Client-side validation passed and the request was sent to POST /api/v1/contact. That endpoint is scheduled for a later backend phase, so no message was stored.",
        });
      } else {
        setStatusNotice({
          type: "error",
          title: "Unable to Reach Contact Service",
          detail:
            err.message ||
            "Could not connect to the backend contact API. Check /system-status for live API availability.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageHero
        eyebrow="Contact & Enquiries"
        title="Connect with the PRESSORA Team"
        description="Reach out for editorial platform questions, technical architecture discussions, or tailored business licensing for your newsroom."
      />

      <section className="bg-slate-50 py-16 lg:py-20">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Contact Information Sidebar */}
          <aside className="space-y-6 lg:col-span-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-7">
              <h2 className="font-serif text-2xl font-semibold text-[#0B132B]">
                Contact Information
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Direct channels for editorial desks, technical evaluators, and
                media groups.
              </p>

              <dl className="mt-6 space-y-5 text-sm">
                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                  <div>
                    <dt className="font-semibold text-[#0B132B]">General &amp; Editorial</dt>
                    <dd className="text-slate-600">editorial@pressora.example</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                  <div>
                    <dt className="font-semibold text-[#0B132B]">Enterprise Licensing</dt>
                    <dd className="text-slate-600">enterprise@pressora.example</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                  <div>
                    <dt className="font-semibold text-[#0B132B]">Desk Coverage</dt>
                    <dd className="text-slate-600">Mon–Fri, 08:00–19:00 UTC</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                  <div>
                    <dt className="font-semibold text-[#0B132B]">Architecture</dt>
                    <dd className="text-slate-600">Global Cloud &amp; Multi-Region Ready</dd>
                  </div>
                </div>
              </dl>

              <div className="mt-7 border-t border-slate-100 pt-5">
                <Link
                  to="/system-status"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Inspect Live Backend &amp; Database Status &rarr;
                </Link>
              </div>
            </div>
          </aside>

          {/* Contact & Business Enquiry Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-2xs sm:p-9 lg:col-span-8">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0B132B]">
                  {enquiryType === "general"
                    ? "General Contact Form"
                    : "Business & Newsroom Enquiry"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Validated client-side and wired to{" "}
                  <code className="font-mono">POST /api/v1/contact</code>
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEnquiryType("general");
                    setErrors({});
                    setStatusNotice(null);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                    enquiryType === "general"
                      ? "bg-[#0B132B] text-white"
                      : "text-slate-600 hover:text-[#0B132B]"
                  }`}
                >
                  General Contact
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEnquiryType("business");
                    setErrors({});
                    setStatusNotice(null);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition ${
                    enquiryType === "business"
                      ? "bg-[#0B132B] text-white"
                      : "text-slate-600 hover:text-[#0B132B]"
                  }`}
                >
                  Business Enquiry
                </button>
              </div>
            </div>

            {statusNotice && (
              <div
                className={`mt-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${
                  statusNotice.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : statusNotice.type === "info"
                    ? "border-blue-200 bg-blue-50 text-blue-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                {statusNotice.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : (
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                )}
                <div>
                  <p className="font-semibold">{statusNotice.title}</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {statusNotice.detail}
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-fullName"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Full Name *
                  </label>
                  <input
                    id="contact-fullName"
                    name="fullName"
                    type="text"
                    value={form.fullName}
                    onChange={handleChange}
                    placeholder="Elena Rostova"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                  {errors.fullName && (
                    <p className="mt-1 text-xs text-rose-700">{errors.fullName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Work Email *
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="editor@publication.org"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-rose-700">{errors.email}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contact-organization"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publication / Organization {enquiryType === "business" ? "*" : "(Optional)"}
                  </label>
                  <input
                    id="contact-organization"
                    name="organization"
                    type="text"
                    value={form.organization}
                    onChange={handleChange}
                    placeholder="Global Daily Press"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                  />
                  {errors.organization && (
                    <p className="mt-1 text-xs text-rose-700">{errors.organization}</p>
                  )}
                </div>

                {enquiryType === "general" ? (
                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Subject *
                    </label>
                    <input
                      id="contact-subject"
                      name="subject"
                      type="text"
                      value={form.subject}
                      onChange={handleChange}
                      placeholder="Question about Smart Translation"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                    />
                    {errors.subject && (
                      <p className="mt-1 text-xs text-rose-700">{errors.subject}</p>
                    )}
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="contact-teamSize"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Editorial Team Size
                    </label>
                    <select
                      id="contact-teamSize"
                      name="teamSize"
                      value={form.teamSize}
                      onChange={handleChange}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                    >
                      <option value="1-10 seats">1–10 editorial seats</option>
                      <option value="10-50 seats">10–50 editorial seats</option>
                      <option value="50-200 seats">50–200 editorial seats</option>
                      <option value="200+ seats">200+ seats / Syndicate</option>
                    </select>
                  </div>
                )}
              </div>

              {enquiryType === "business" && (
                <div>
                  <label
                    htmlFor="contact-languagesCount"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publishing Languages Scope
                  </label>
                  <select
                    id="contact-languagesCount"
                    name="languagesCount"
                    value={form.languagesCount}
                    onChange={handleChange}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                  >
                    <option value="Single language">Single language</option>
                    <option value="2-5 languages">2–5 languages</option>
                    <option value="6-15 languages">6–15 languages</option>
                    <option value="15+ languages">15+ global editions</option>
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="contact-message"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {enquiryType === "business"
                    ? "Workflow & Deployment Requirements *"
                    : "Message *"}
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={4}
                  value={form.message}
                  onChange={handleChange}
                  placeholder="Share details about your newsroom workflows, print/PDF requirements, or timeline..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B132B] placeholder-slate-400 focus:border-blue-700 focus:outline-none"
                />
                {errors.message && (
                  <p className="mt-1 text-xs text-rose-700">{errors.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B132B] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#132043] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>
                  {submitting
                    ? "Submitting..."
                    : enquiryType === "business"
                    ? "Submit Business Enquiry"
                    : "Send Message"}
                </span>
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  );
};

export default ContactPage;
