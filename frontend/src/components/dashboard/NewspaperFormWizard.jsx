import { useEffect, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Newspaper,
  Upload,
  X,
} from "lucide-react";
import {
  createNewspaper,
  updateNewspaper,
} from "../../services/newspaperService.js";
import { uploadMediaImage } from "../../services/mediaService.js";

const STEPS = [
  { id: 1, label: "Basic Information" },
  { id: 2, label: "Publication Details" },
  { id: 3, label: "Branding" },
  { id: 4, label: "Contact Information" },
  { id: 5, label: "Review & Save" },
];

const LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Hindi",
  "Arabic",
  "Portuguese",
  "Japanese",
  "Mandarin",
];

const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const FREQUENCIES = [
  "Daily",
  "Weekly",
  "Biweekly",
  "Monthly",
  "Weekend",
  "Special",
];

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const slugify = (val = "") =>
  val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  logo: "",
  coverImage: "",
  language: "English",
  timezone: "UTC",
  publicationFrequency: "Daily",
  publicationDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  primaryColor: "#0B132B",
  secondaryColor: "#1D4ED8",
  publisherName: "",
  editorName: "",
  contactEmail: "",
  website: "",
  address: "",
  status: "Active",
};

const NewspaperFormWizard = ({
  open,
  initialNewspaper = null,
  onClose,
  onSaved,
}) => {
  const isEditing = Boolean(initialNewspaper?.id);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState("");

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError("");
    if (initialNewspaper) {
      setForm({
        name: initialNewspaper.name || "",
        slug: initialNewspaper.slug || "",
        description: initialNewspaper.description || "",
        logo: initialNewspaper.logo || "",
        coverImage: initialNewspaper.coverImage || "",
        language: initialNewspaper.language || "English",
        timezone: initialNewspaper.timezone || "UTC",
        publicationFrequency: initialNewspaper.publicationFrequency || "Daily",
        publicationDays: Array.isArray(initialNewspaper.publicationDays)
          ? initialNewspaper.publicationDays
          : [],
        primaryColor: initialNewspaper.primaryColor || "#0B132B",
        secondaryColor: initialNewspaper.secondaryColor || "#1D4ED8",
        publisherName: initialNewspaper.publisherName || "",
        editorName: initialNewspaper.editorName || "",
        contactEmail: initialNewspaper.contactEmail || "",
        website: initialNewspaper.website || "",
        address: initialNewspaper.address || "",
        status: initialNewspaper.status || "Active",
      });
      setSlugTouched(true);
    } else {
      setForm(INITIAL_FORM);
      setSlugTouched(false);
    }
  }, [open, initialNewspaper]);

  if (!open) return null;

  const updateField = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "name" && !slugTouched) {
        next.slug = slugify(value);
      }
      return next;
    });
    if (error) setError("");
  };

  const toggleDay = (day) => {
    setForm((prev) => {
      const exists = prev.publicationDays.includes(day);
      return {
        ...prev,
        publicationDays: exists
          ? prev.publicationDays.filter((d) => d !== day)
          : [...prev.publicationDays, day],
      };
    });
  };

  const handleFileUpload = async (field, event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Only PNG, JPEG, and WEBP image files are permitted.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Uploaded image must be smaller than 2MB.");
      return;
    }

    setUploadingField(field);
    setError("");
    try {
      const res = await uploadMediaImage(file);
      const url = res?.data?.file?.url || "";
      updateField(field, url);
    } catch (err) {
      setError(err.message || "Failed to upload image file.");
    } finally {
      setUploadingField("");
    }
  };

  const validateStep = (currentStep) => {
    if (currentStep === 1) {
      if (form.name.trim().length < 2) {
        return "Newspaper name must be at least 2 characters.";
      }
      const normalizedSlug = slugify(form.slug || form.name);
      if (!normalizedSlug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
        return "Slug must contain only lowercase letters, numbers, and hyphens.";
      }
    }

    if (currentStep === 2) {
      if (!form.language.trim()) return "Publication language is required.";
      if (!form.timezone.trim()) return "Timezone is required.";
    }

    if (currentStep === 3) {
      if (!/^#[0-9A-Fa-f]{6}$/.test(form.primaryColor.trim())) {
        return "Primary color must be a valid 6-digit hex code (e.g. #0B132B).";
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(form.secondaryColor.trim())) {
        return "Secondary color must be a valid 6-digit hex code (e.g. #1D4ED8).";
      }
    }

    if (currentStep === 4) {
      if (
        form.contactEmail.trim() &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactEmail.trim())
      ) {
        return "Please enter a valid contact email address.";
      }
      if (
        form.website.trim() &&
        !/^https?:\/\/.+/i.test(form.website.trim())
      ) {
        return "Website URL must begin with http:// or https://.";
      }
    }

    return "";
  };

  const handleNext = () => {
    const msg = validateStep(step);
    if (msg) {
      setError(msg);
      return;
    }
    setError("");
    setStep((prev) => Math.min(prev + 1, 5));
  };

  const handleSubmit = async () => {
    for (let s = 1; s <= 4; s += 1) {
      const msg = validateStep(s);
      if (msg) {
        setStep(s);
        setError(msg);
        return;
      }
    }

    setSubmitting(true);
    setError("");
    const payload = {
      ...form,
      name: form.name.trim(),
      slug: slugify(form.slug || form.name),
      description: form.description.trim(),
      logo: form.logo.trim(),
      coverImage: form.coverImage.trim(),
      language: form.language.trim(),
      timezone: form.timezone.trim(),
      publisherName: form.publisherName.trim(),
      editorName: form.editorName.trim(),
      contactEmail: form.contactEmail.trim(),
      website: form.website.trim(),
      address: form.address.trim(),
    };

    try {
      const res = isEditing
        ? await updateNewspaper(initialNewspaper.id, payload)
        : await createNewspaper(payload);
      onSaved?.(res?.data?.newspaper);
      onClose();
    } catch (err) {
      setError(err.message || "Unable to save newspaper.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="newspaper-wizard-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B132B] text-white">
              <Newspaper className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="newspaper-wizard-title"
                className="font-serif text-lg font-bold text-[#0B132B]"
              >
                {isEditing ? `Edit ${initialNewspaper.name}` : "Create New Newspaper"}
              </h2>
              <p className="text-xs text-slate-500">
                Step {step} of 5 — {STEPS[step - 1].label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close newspaper form"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-3">
          <ol className="grid grid-cols-5 gap-2">
            {STEPS.map((item) => {
              const isDone = step > item.id;
              const isCurrent = step === item.id;
              return (
                <li key={item.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (item.id < step) {
                        setError("");
                        setStep(item.id);
                      }
                    }}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition ${
                      isDone
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                        ? "bg-[#0B132B] text-white"
                        : "border border-slate-300 bg-white text-slate-400"
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : item.id}
                  </button>
                  <span
                    className={`hidden truncate text-[11px] font-medium sm:inline ${
                      isCurrent ? "text-[#0B132B]" : "text-slate-500"
                    }`}
                  >
                    {item.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="np-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Newspaper Name *
                  </label>
                  <input
                    id="np-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    placeholder="e.g. The Morning Chronicle"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="np-slug"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publication Slug *
                  </label>
                  <input
                    id="np-slug"
                    type="text"
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      updateField("slug", e.target.value);
                    }}
                    placeholder="morning-chronicle"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="np-description"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Editorial Description
                </label>
                <textarea
                  id="np-description"
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  placeholder="Describe coverage focus, readership, and masthead mission..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="np-logo"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Masthead Logo (Upload or URL)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="np-logo"
                      type="text"
                      value={form.logo}
                      onChange={(e) => updateField("logo", e.target.value)}
                      placeholder="/api/media/files/... or https://..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
                    />
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-100">
                      {uploadingField === "logo" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleFileUpload("logo", e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="np-cover"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cover Banner Image (Upload or URL)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="np-cover"
                      type="text"
                      value={form.coverImage}
                      onChange={(e) => updateField("coverImage", e.target.value)}
                      placeholder="/api/media/files/... or https://..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#0B132B] focus:border-blue-700 focus:outline-none"
                    />
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-100">
                      {uploadingField === "coverImage" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="h-3.5 w-3.5" />
                      )}
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleFileUpload("coverImage", e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="np-language"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Language *
                  </label>
                  <select
                    id="np-language"
                    value={form.language}
                    onChange={(e) => updateField("language", e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="np-timezone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Timezone *
                  </label>
                  <select
                    id="np-timezone"
                    value={form.timezone}
                    onChange={(e) => updateField("timezone", e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]"
                  >
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="np-frequency"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publication Frequency
                  </label>
                  <select
                    id="np-frequency"
                    value={form.publicationFrequency}
                    onChange={(e) =>
                      updateField("publicationFrequency", e.target.value)
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]"
                  >
                    {FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>
                        {freq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">
                  Publication Days
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DAYS.map((day) => {
                    const active = form.publicationDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[#0B132B] bg-[#0B132B] text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isEditing && (
                <div>
                  <label
                    htmlFor="np-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publication Status
                  </label>
                  <select
                    id="np-status"
                    value={form.status}
                    onChange={(e) => updateField("status", e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Archived">Archived</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="np-primary-color"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Primary Brand Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Primary brand color picker"
                      value={form.primaryColor}
                      onChange={(e) =>
                        updateField("primaryColor", e.target.value.toUpperCase())
                      }
                      className="h-9 w-11 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                    />
                    <input
                      id="np-primary-color"
                      type="text"
                      value={form.primaryColor}
                      onChange={(e) =>
                        updateField("primaryColor", e.target.value.toUpperCase())
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-[#0B132B]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="np-secondary-color"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Secondary Accent Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Secondary accent color picker"
                      value={form.secondaryColor}
                      onChange={(e) =>
                        updateField(
                          "secondaryColor",
                          e.target.value.toUpperCase()
                        )
                      }
                      className="h-9 w-11 cursor-pointer rounded border border-slate-300 bg-white p-0.5"
                    />
                    <input
                      id="np-secondary-color"
                      type="text"
                      value={form.secondaryColor}
                      onChange={(e) =>
                        updateField(
                          "secondaryColor",
                          e.target.value.toUpperCase()
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-[#0B132B]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="np-publisher"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Publisher Name
                  </label>
                  <input
                    id="np-publisher"
                    type="text"
                    value={form.publisherName}
                    onChange={(e) => updateField("publisherName", e.target.value)}
                    placeholder="e.g. Chronicle Media Group"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="np-editor"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Chief Editor Name
                  </label>
                  <input
                    id="np-editor"
                    type="text"
                    value={form.editorName}
                    onChange={(e) => updateField("editorName", e.target.value)}
                    placeholder="e.g. Clara Bennett"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
                  />
                </div>
              </div>

              {/* Live Masthead Preview */}
              <div
                className="rounded-xl border border-slate-200 p-4 text-white"
                style={{
                  background: `linear-gradient(135deg, ${form.primaryColor}, ${form.secondaryColor})`,
                }}
              >
                <p className="text-[10px] font-semibold tracking-widest uppercase opacity-80">
                  Masthead Brand Preview
                </p>
                <p className="mt-1 font-serif text-xl font-bold">
                  {form.name || "Your Newspaper Name"}
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  {form.publisherName
                    ? `Published by ${form.publisherName}`
                    : "Independent Print & Digital Edition"}
                </p>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="np-contact-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Newsroom Contact Email
                  </label>
                  <input
                    id="np-contact-email"
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => updateField("contactEmail", e.target.value)}
                    placeholder="desk@chronicle.example"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="np-website"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Official Website
                  </label>
                  <input
                    id="np-website"
                    type="url"
                    value={form.website}
                    onChange={(e) => updateField("website", e.target.value)}
                    placeholder="https://chronicle.example"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="np-address"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Press / Bureau Address
                </label>
                <textarea
                  id="np-address"
                  rows={3}
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="220 Fleet Street, Press District"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B]"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-serif text-base font-bold text-[#0B132B]">
                  {form.name}
                </h3>
                <p className="mt-0.5 font-mono text-slate-500">
                  Slug: /{slugify(form.slug || form.name)}
                </p>
                {form.description && (
                  <p className="mt-2 text-slate-700">{form.description}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="font-semibold text-slate-500 uppercase">
                    Publication Schedule
                  </p>
                  <p className="mt-1.5 font-medium text-[#0B132B]">
                    {form.language} · {form.publicationFrequency}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Timezone: {form.timezone}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    Days: {form.publicationDays.join(", ") || "None selected"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 p-3.5">
                  <p className="font-semibold text-slate-500 uppercase">
                    Branding & Masthead
                  </p>
                  <p className="mt-1.5 text-slate-700">
                    Publisher: {form.publisherName || "—"}
                  </p>
                  <p className="mt-0.5 text-slate-700">
                    Editor: {form.editorName || "—"}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className="inline-block h-4 w-4 rounded border border-slate-300"
                      style={{ backgroundColor: form.primaryColor }}
                    />
                    <span
                      className="inline-block h-4 w-4 rounded border border-slate-300"
                      style={{ backgroundColor: form.secondaryColor }}
                    />
                    <span className="font-mono text-slate-500">
                      {form.primaryColor} / {form.secondaryColor}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <p className="font-semibold text-slate-500 uppercase">
                  Contact Information
                </p>
                <p className="mt-1 text-slate-700">
                  Email: {form.contactEmail || "—"} · Website:{" "}
                  {form.website || "—"}
                </p>
                {form.address && (
                  <p className="mt-0.5 text-slate-600">{form.address}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              setError("");
              if (step > 1) setStep((prev) => prev - 1);
              else onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {step > 1 && <ChevronLeft className="h-3.5 w-3.5" />}
            <span>{step > 1 ? "Back" : "Cancel"}</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B132B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#132043]"
            >
              <span>Next Step</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>
                {submitting
                  ? "Saving..."
                  : isEditing
                  ? "Save Newspaper Changes"
                  : "Create Newspaper"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewspaperFormWizard;
