import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import BrandLogo from "../common/BrandLogo.jsx";
import newsroomDeskImg from "../../assets/newsroom-desk.jpg";

const AuthLayout = ({
  title,
  subtitle,
  eyebrow = "Newsroom Access",
  children,
}) => (
  <div className="bg-newsroom-grid min-h-[calc(100vh-140px)] bg-slate-50 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
    <div className="mx-auto max-w-6xl">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition hover:text-[#0B132B]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to PRESSORA Home</span>
      </Link>

      <div className="mt-5 grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:grid-cols-12">
        {/* Left Visual Editorial Panel */}
        <div className="bg-navy-grid relative flex flex-col justify-between bg-[#0B132B] p-8 text-white lg:col-span-5 lg:p-10">
          <div>
            <Link to="/" className="inline-block" aria-label="PRESSORA Home">
              <BrandLogo size="md" surface="dark" />
            </Link>
            <p className="mt-8 text-xs font-semibold tracking-[0.18em] text-blue-400 uppercase">
              Global Editorial Security
            </p>
            <h2 className="mt-3 font-serif text-3xl leading-snug font-semibold text-white">
              Disciplined Publishing Starts with Verified Access.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Role-isolated newsroom workspaces, encrypted sessions, and
              auditable editorial sign-off across print and digital desks.
            </p>
          </div>

          <div className="mt-8 space-y-5">
            <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#132043] p-1.5">
              <div className="aspect-[16/10] overflow-hidden rounded-lg">
                <img
                  src={newsroomDeskImg}
                  alt="PRESSORA editorial desk with broadsheet layout proof"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#132043]/70 p-4 text-xs text-slate-300">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-blue-400"
                aria-hidden="true"
              />
              <p>
                Protected with HttpOnly JWT cookies, CSRF verification, bcrypt
                password hashing, and strict role-based permissions.
              </p>
            </div>
          </div>
        </div>

        {/* Right Form Panel */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="p-7 sm:p-10 lg:col-span-7 lg:p-12"
        >
          <div className="mb-6 flex justify-center sm:justify-start">
            <Link to="/" aria-label="PRESSORA Home">
              <BrandLogo size="lg" />
            </Link>
          </div>
          <p className="text-xs font-semibold tracking-[0.16em] text-blue-700 uppercase">
            {eyebrow}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-[#0B132B]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {subtitle}
            </p>
          )}

          <div className="mt-7">{children}</div>
        </motion.div>
      </div>
    </div>
  </div>
);

export default AuthLayout;
