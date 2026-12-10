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
import SafeMediaImage from "../common/SafeMediaImage.jsx";
import { fetchIndiaStates, fetchIndiaDistricts, fetchLanguages } from "../../services/metaService.js";
import {
  FALLBACK_LANGUAGES,
  applyDistributionUpdate,
  buildNewspaperPayload,
  coverageTypeOptions,
  findMatchingLanguage,
  languageLabel,
  mapNewspaperToFormState,
  slugifyNewspaper,
} from "../../utils/bharatMeta.js";

const STEPS = [
  { id: 1, label: "Basic Information" },
  { id: 2, label: "Publication & Coverage" },
  { id: 3, label: "Branding" },
  { id: 4, label: "Contact Information" },
  { id: 5, label: "Review & Save" },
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

const slugify = slugifyNewspaper;

const INITIAL_FORM = {
  name: "",
  slug: "",
  description: "",
  logo: "",
  coverImage: "",
  language: "English",
  languageCode: "en",
  supportedLanguages: [],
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
  distribution: {
    country: "India",
    state: "",
    stateCode: "",
    district: "",
    districtCode: "",
    city: "",
    coverageType: "",
    areaLabel: "",
  },
};

const NewspaperFormWizard = ({
  open,
  initialNewspaper = null,
  onClose,
  onSaved,
}) => {
  const editingId = initialNewspaper?.id || initialNewspaper?._id || "";
  const isEditing = Boolean(editingId);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploadingField, setUploadingField] = useState("");
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [metaLoading, setMetaLoading] = useState(false);
  const [districtsLoading, setDistrictsLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError("");
    if (initialNewspaper) {
      setForm(mapNewspaperToFormState(initialNewspaper, INITIAL_FORM));
      setSlugTouched(true);
    } else {
      setForm(mapNewspaperToFormState(null, INITIAL_FORM));
      setSlugTouched(false);
    }
  }, [open, initialNewspaper]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const loadMeta = async () => {
      setMetaLoading(true);
      try {
        const [statesRes, languagesRes] = await Promise.all([
          fetchIndiaStates(),
          fetchLanguages(),
        ]);
        if (cancelled) return;
        setStates(statesRes?.data?.states || []);
        setLanguages(languagesRes?.data?.languages || []);
      } catch {
        if (!cancelled) {
          // keep fallback; do not block existing workflow
          setStates([]);
          setLanguages([]);
        }
      } finally {
        if (!cancelled) setMetaLoading(false);
      }
    };
    loadMeta();
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Resolve stateCode from state name when editing legacy/partial records after states load
  useEffect(() => {
    if (!open || !states.length) return;
    setForm((prev) => {
      const dist = prev.distribution || {};
      if (dist.stateCode || !dist.state) return prev;
      const matched = states.find(
        (s) => String(s.name || "").toLowerCase() === String(dist.state).trim().toLowerCase()
      );
      if (!matched) return prev;
      return {
        ...prev,
        distribution: {
          ...dist,
          state: matched.name,
          stateCode: matched.code,
        },
      };
    });
  }, [open, states]);

  // Resolve languageCode and supportedLanguages codes after languages load
  useEffect(() => {
    if (!open || !languages.length) return;
    setForm((prev) => {
      let next = prev;
      if (!prev.languageCode && prev.language) {
        const match = findMatchingLanguage(prev.language, languages);
        if (match) {
          next = { ...next, languageCode: match.code || "", language: match.name || prev.language };
        }
      }
      if (Array.isArray(prev.supportedLanguages) && prev.supportedLanguages.length > 0) {
        const normalizedSupported = prev.supportedLanguages.map((entry) => {
          const matched = findMatchingLanguage(entry, languages);
          return matched?.code || entry;
        });
        const uniqueSupported = Array.from(new Set(normalizedSupported));
        if (uniqueSupported.join("|") !== prev.supportedLanguages.join("|")) {
          next = { ...next, supportedLanguages: uniqueSupported };
        }
      }
      return next;
    });
  }, [open, languages]);

  useEffect(() => {
    if (!open) return;
    const stateCode = form.distribution?.stateCode;
    if (!stateCode) {
      setDistricts([]);
      return;
    }
    let cancelled = false;
    const loadDistricts = async () => {
      setDistrictsLoading(true);
      try {
        const res = await fetchIndiaDistricts(stateCode);
        if (!cancelled) setDistricts(res?.data?.districts || []);
      } catch {
        if (!cancelled) setDistricts([]);
      } finally {
        if (!cancelled) setDistrictsLoading(false);
      }
    };
    loadDistricts();
    return () => {
      cancelled = true;
    };
  }, [open, form.distribution?.stateCode]);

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

  const updateDistribution = (field, value) => {
    setForm((prev) => ({
      ...prev,
      distribution: applyDistributionUpdate(prev.distribution, field, value, states, districts),
    }));
    if (error) setError("");
  };

  const handlePrimaryLanguageChange = (code) => {
    const catalog = languages.length ? languages : FALLBACK_LANGUAGES;
    const selected = findMatchingLanguage(code, catalog);
    setForm((prev) => ({
      ...prev,
      languageCode: selected?.code || code,
      language: selected?.name || prev.language || "",
    }));
    if (error) setError("");
  };

  const toggleSupportedLanguage = (code) => {
    setForm((prev) => {
      const exists = prev.supportedLanguages.includes(code);
      const supportedLanguages = exists
        ? prev.supportedLanguages.filter((c) => c !== code)
        : [...prev.supportedLanguages, code];
      return { ...prev, supportedLanguages };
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
      if (form.distribution?.district && !form.distribution?.state) {
        return "Select a state before selecting a district.";
      }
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
    const payload = buildNewspaperPayload(form, {
      states,
      districts,
      languages,
    });

    try {
      const res = isEditing
        ? await updateNewspaper(editingId, payload)
        : await createNewspaper(payload);
      onSaved?.(res?.data?.newspaper || res?.newspaper);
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
                  {form.logo && (
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        <SafeMediaImage
                          src={form.logo}
                          alt="Masthead logo preview"
                          className="h-full w-full object-cover"
                          fallbackClassName="flex h-full w-full items-center justify-center bg-slate-100 text-[10px] text-slate-400"
                          fallbackLabel="Unavailable"
                        />
                      </div>
                      <span className="truncate text-[11px] text-slate-500">
                        Logo preview
                      </span>
                    </div>
                  )}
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
                  {form.coverImage && (
                    <div className="mt-2 h-14 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      <SafeMediaImage
                        src={form.coverImage}
                        alt="Cover banner preview"
                        className="h-full w-full object-cover"
                        fallbackClassName="flex h-full w-full items-center justify-center gap-1 bg-slate-100 text-[11px] text-slate-400"
                        fallbackLabel="Cover preview unavailable"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="np-country" className="block text-xs font-semibold text-slate-700">Country</label>
                  <input id="np-country" type="text" value={form.distribution.country || "India"} onChange={(e) => updateDistribution("country", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#0B132B]" />
                </div>
                <div>
                  <label htmlFor="np-state" className="block text-xs font-semibold text-slate-700">State / UT</label>
                  <select id="np-state" value={form.distribution.stateCode || ""} onChange={(e) => updateDistribution("stateCode", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]">
                    <option value="">Select state / UT</option>
                    {states.map((s) => (<option key={s.code} value={s.code}>{s.name}</option>))}
                  </select>
                </div>
                <div>
                  <label htmlFor="np-district" className="block text-xs font-semibold text-slate-700">District</label>
                  <select id="np-district" value={form.distribution.district || ""} onChange={(e) => updateDistribution("district", e.target.value)} disabled={!form.distribution.stateCode || districtsLoading} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B] disabled:bg-slate-100">
                    <option value="">{districtsLoading ? "Loading districts..." : "Select district"}</option>
                    {districts.map((d) => (<option key={d.code || d.slug || d.name} value={d.name}>{d.name}</option>))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="np-city" className="block text-xs font-semibold text-slate-700">City</label>
                  <input id="np-city" type="text" value={form.distribution.city || ""} onChange={(e) => updateDistribution("city", e.target.value)} placeholder="e.g. Ahmedabad" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none" />
                </div>
                <div>
                  <label htmlFor="np-area" className="block text-xs font-semibold text-slate-700">Area / Locality</label>
                  <input id="np-area" type="text" value={form.distribution.areaLabel || ""} onChange={(e) => updateDistribution("areaLabel", e.target.value)} placeholder="e.g. Satellite" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#0B132B] focus:border-blue-700 focus:outline-none" />
                </div>
                <div>
                  <label htmlFor="np-coverage" className="block text-xs font-semibold text-slate-700">Coverage Type</label>
                  <select id="np-coverage" value={form.distribution.coverageType || ""} onChange={(e) => updateDistribution("coverageType", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]">
                    {coverageTypeOptions.map((opt) => (<option key={opt.value || "blank"} value={opt.value}>{opt.label}</option>))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="np-language" className="block text-xs font-semibold text-slate-700">Primary Language *</label>
                  <select id="np-language" value={form.languageCode || ""} onChange={(e) => handlePrimaryLanguageChange(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]">
                    <option value="">{metaLoading ? "Loading languages..." : "Select language"}</option>
                    {(languages.length ? languages : FALLBACK_LANGUAGES).map((lang) => (
                      <option key={lang.code || lang.name} value={lang.code || ""}>{languageLabel(lang) || lang.name}</option>
                    ))}
                  </select>
                  {!languages.length && !metaLoading && <p className="mt-1 text-[11px] text-slate-500">Using fallback language list.</p>}
                </div>
                <div>
                  <label htmlFor="np-timezone" className="block text-xs font-semibold text-slate-700">Timezone *</label>
                  <select id="np-timezone" value={form.timezone} onChange={(e) => updateField("timezone", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]">
                    {TIMEZONES.map((tz) => (<option key={tz} value={tz}>{tz}</option>))}
                  </select>
                </div>
                <div>
                  <label htmlFor="np-frequency" className="block text-xs font-semibold text-slate-700">Publication Frequency</label>
                  <select id="np-frequency" value={form.publicationFrequency} onChange={(e) => updateField("publicationFrequency", e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B132B]">
                    {FREQUENCIES.map((fq) => (<option key={fq} value={fq}>{fq}</option>))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">Supported Languages (multi-select)</p>
                <div className="mt-2 grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                  {(languages.length ? languages : FALLBACK_LANGUAGES).map((lang) => {
                    const code = lang.code || "";
                    const checked = form.supportedLanguages.includes(code);
                    return (
                      <label key={code || lang.name} className="inline-flex items-center gap-2 text-[11px] text-slate-700">
                        <input type="checkbox" checked={checked} onChange={() => toggleSupportedLanguage(code)} disabled={!code} className="h-3.5 w-3.5 rounded border-slate-300 text-[#0B132B]" />
                        <span className="truncate">{languageLabel(lang) || lang.name}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-slate-500">Selected: {form.supportedLanguages.length || 0}</p>
              </div>

              {isEditing && (
                <div>
                  <label htmlFor="np-status" className="block text-xs font-semibold text-slate-700">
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

              <div>
                <p className="text-xs font-semibold text-slate-700">Publishing Days</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DAYS.map((day) => {
                    const checked = form.publicationDays.includes(day);
                    return (
                      <label key={day} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-medium ${checked ? 'border-[#0B132B] bg-[#0B132B] text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleDay(day)} className="sr-only" />
                        {day.slice(0, 3)}
                      </label>
                    );
                  })}
                </div>
              </div>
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
                  <p className="font-semibold text-slate-500 uppercase">Publication &amp; Coverage</p>
                  <p className="mt-1.5 font-medium text-[#0B132B]">{form.language || "—"} • {form.publicationFrequency}</p>
                  <p className="mt-0.5 text-slate-600">Timezone: {form.timezone}</p>
                  <p className="mt-0.5 text-slate-600">Days: {form.publicationDays.join(", ") || "None selected"}</p>
                  <p className="mt-0.5 text-slate-600">Coverage: {[form.distribution?.city, form.distribution?.district, form.distribution?.state, form.distribution?.country || "India"].filter(Boolean).join(", ") || "—"}</p>
                  <p className="mt-0.5 text-slate-600">Type: {form.distribution?.coverageType || "—"}{form.distribution?.areaLabel ? ` • Area: ${form.distribution.areaLabel}` : ""}</p>
                  <p className="mt-0.5 text-slate-600">Supported: {(form.supportedLanguages || []).map((code) => (languages.length ? languages : FALLBACK_LANGUAGES).find((l) => l.code === code)?.name || code).join(", ") || "—"}</p>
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
