import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import AuthLayout from "../components/auth/AuthLayout.jsx";

const ForgotPasswordPage = () => (
  <AuthLayout
    eyebrow="Account Recovery"
    title="Password reset unavailable"
    subtitle="Automated self-service password reset via email is disabled in this environment."
  >
    <div className="space-y-5">
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="font-semibold">Email-based password reset is unavailable</p>
          <p className="leading-relaxed text-amber-800">
            PRESSORA does not send automated recovery emails here. If you cannot sign in with
            your password, contact your organization or platform administrator for assistance.
          </p>
        </div>
      </div>

      <Link
        to="/login"
        className="inline-flex w-full items-center justify-center rounded-lg bg-[#0B132B] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#132043]"
      >
        Return to Login
      </Link>
    </div>
  </AuthLayout>
);

export default ForgotPasswordPage;
