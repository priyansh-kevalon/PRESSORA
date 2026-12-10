import { useState } from "react";
import { ImageOff } from "lucide-react";
import { resolveMediaUrl } from "../../utils/mediaUrl.js";

/**
 * Renders a media <img> with safe URL resolution, single-shot onError handling
 * (no infinite retry loops), and a customizable fallback placeholder.
 */
const SafeMediaImage = ({
  src = "",
  alt = "",
  className = "",
  style,
  loading,
  fallback = null,
  fallbackLabel = "Image unavailable",
  fallbackClassName = "flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 px-2 text-center text-slate-400",
  backendOrigin,
}) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const resolvedSrc = resolveMediaUrl(
    src,
    backendOrigin !== undefined ? { backendOrigin } : undefined
  );
  const isUnavailable = !resolvedSrc || failedSrc === resolvedSrc;

  if (isUnavailable) {
    if (fallback !== null) {
      return fallback;
    }

    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel}
        className={fallbackClassName}
        style={style}
      >
        <ImageOff className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="text-[11px] font-medium text-slate-500">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      onError={() => {
        if (failedSrc !== resolvedSrc) {
          setFailedSrc(resolvedSrc);
        }
      }}
    />
  );
};

export default SafeMediaImage;
