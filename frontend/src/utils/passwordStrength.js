export const PASSWORD_STRENGTH_RULES = [
  { label: "8+ characters", test: (v) => v.length >= 8 },
  { label: "Uppercase letter", test: (v) => /[A-Z]/.test(v) },
  { label: "Lowercase letter", test: (v) => /[a-z]/.test(v) },
  { label: "Number", test: (v) => /\d/.test(v) },
  { label: "Special character", test: (v) => /[^A-Za-z0-9]/.test(v) },
];

export const getPasswordStrength = (value = "") => {
  const passed = PASSWORD_STRENGTH_RULES.filter((r) => r.test(value)).length;
  if (!value) return { score: 0, label: "", barClass: "bg-slate-200" };
  if (passed <= 2) return { score: passed, label: "Weak", barClass: "bg-rose-600" };
  if (passed === 3) return { score: passed, label: "Fair", barClass: "bg-amber-500" };
  if (passed === 4) return { score: passed, label: "Good", barClass: "bg-blue-600" };
  return { score: passed, label: "Strong", barClass: "bg-emerald-600" };
};

export const isStrongInvitationPassword = (password = "") =>
  getPasswordStrength(password).score >= PASSWORD_STRENGTH_RULES.length;
