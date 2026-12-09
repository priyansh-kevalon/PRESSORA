import { Globe, MapPin, RotateCcw } from "lucide-react";
import { FALLBACK_LANGUAGES, languageLabel } from "../../utils/bharatMeta.js";

const BharatFilterBar = ({
  title = "Filter by Language & Region",
  subtitle = "",
  filters = { language: "", state: "", district: "" },
  states = [],
  districts = [],
  languages = FALLBACK_LANGUAGES,
  onLanguageChange,
  onStateChange,
  onDistrictChange,
  onReset,
  hasActiveFilters = false,
  summaryText = "",
}) => {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0B132B]">
          <Globe className="h-4 w-4 text-blue-700" aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold text-[#0B132B]">{title}</p>
          {(subtitle || summaryText) && (
            <p className="mt-0.5 text-[11px] text-slate-500">
              {summaryText || subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap lg:items-center">
        <select
          aria-label="Filter dashboard by language"
          value={filters.language}
          onChange={(e) => onLanguageChange?.(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0B132B] focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Languages</option>
          {languages.map((lang) => (
            <option key={lang.code || lang.name} value={lang.name}>
              {languageLabel(lang)}
            </option>
          ))}
        </select>

        <div className="relative flex items-center">
          <MapPin
            className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <select
            aria-label="Filter dashboard by state"
            value={filters.state}
            onChange={(e) => onStateChange?.(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pr-3 pl-7 text-xs text-[#0B132B] focus:border-blue-600 focus:outline-none lg:w-44"
          >
            <option value="">All States / UTs</option>
            {states.map((st) => (
              <option key={st.code} value={st.code}>
                {st.name}
              </option>
            ))}
          </select>
        </div>

        <select
          aria-label="Filter dashboard by district"
          value={filters.district}
          disabled={!filters.state}
          onChange={(e) => onDistrictChange?.(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0B132B] focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
        >
          <option value="">
            {filters.state ? "All Districts" : "Select State First"}
          </option>
          {districts.map((dist) => (
            <option key={dist.code || dist.name} value={dist.name}>
              {dist.name}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default BharatFilterBar;
