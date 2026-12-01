const BrandLogo = ({ dark = false }) => (
  <span className="inline-flex items-center gap-2.5">
    <span
      className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
        dark
          ? "border-slate-700 bg-[#132043] text-blue-400"
          : "border-slate-800 bg-[#0B132B] text-white"
      }`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
      >
        <path d="M5 4h11a3 3 0 0 1 3 3v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1Z" />
        <path d="M8 8h7" />
        <path d="M8 12h7" />
        <path d="M8 16h4" />
        <path d="M19 9h2v9a2 2 0 0 1-2 2" />
      </svg>
    </span>
    <span className="flex flex-col leading-none">
      <span
        className={`font-serif text-xl font-bold tracking-tight ${
          dark ? "text-white" : "text-[#0B132B]"
        }`}
      >
        PRESSORA
      </span>
      <span
        className={`mt-0.5 text-[10px] font-semibold tracking-[0.2em] uppercase ${
          dark ? "text-blue-400" : "text-blue-700"
        }`}
      >
        Editorial AI
      </span>
    </span>
  </span>
);

export default BrandLogo;
