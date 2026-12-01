const LoadingSpinner = ({ label = "Loading..." }) => (
  <div className="inline-flex items-center gap-2 text-sm text-stone-600">
    <span
      className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-stone-900"
      aria-hidden="true"
    />
    <span>{label}</span>
  </div>
);

export default LoadingSpinner;
