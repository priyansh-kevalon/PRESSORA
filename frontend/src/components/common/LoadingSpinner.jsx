import BrandLogo from "./BrandLogo.jsx";

const LoadingSpinner = ({ label = "Loading...", branded = false }) => (
  <div
    className={
      branded
        ? "flex flex-col items-center justify-center gap-4 text-center"
        : "inline-flex items-center gap-2 text-sm text-stone-600"
    }
  >
    {branded && <BrandLogo size="md" />}
    <div className="inline-flex items-center gap-2 text-sm text-stone-600">
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-stone-900"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  </div>
);

export default LoadingSpinner;
