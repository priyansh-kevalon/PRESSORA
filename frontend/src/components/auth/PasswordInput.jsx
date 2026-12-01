import { useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import {
  PASSWORD_STRENGTH_RULES,
  getPasswordStrength,
} from "../../utils/passwordStrength.js";

const PasswordInput = ({
  id,
  name,
  label,
  value,
  onChange,
  placeholder = "••••••••",
  error = "",
  showStrength = false,
  autoComplete = "current-password",
}) => {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? getPasswordStrength(value) : null;

  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`w-full rounded-lg border bg-white py-2.5 pr-10 pl-3.5 text-sm text-[#0B132B] placeholder-slate-400 focus:outline-none ${
            error
              ? "border-rose-500 focus:border-rose-600"
              : "border-slate-300 focus:border-blue-700"
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 transition hover:text-[#0B132B]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}

      {showStrength && value.length > 0 && (
        <div className="mt-2.5 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-600">Password Strength</span>
            <span className="font-semibold text-[#0B132B]">{strength.label}</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((segment) => (
              <div
                key={segment}
                className={`h-1.5 rounded-full transition-colors ${
                  strength.score >= segment ? strength.barClass : "bg-slate-200"
                }`}
              />
            ))}
          </div>
          <ul className="grid grid-cols-2 gap-1 pt-1">
            {PASSWORD_STRENGTH_RULES.map((rule) => {
              const ok = rule.test(value);
              return (
                <li
                  key={rule.label}
                  className={`flex items-center gap-1.5 text-[11px] ${
                    ok ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{rule.label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

export default PasswordInput;
