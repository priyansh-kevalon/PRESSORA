import { useState } from "react";
import { resolveMediaUrl } from "../../utils/mediaUrl.js";

const getInitials = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const SIZE_CLASSES = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-xs",
  lg: "h-14 w-14 text-base",
};

const UserAvatar = ({ name = "", src = "", size = "md" }) => {
  const [failedSrc, setFailedSrc] = useState(null);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const resolvedSrc = resolveMediaUrl(src);

  if (resolvedSrc && failedSrc !== resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={name || "User avatar"}
        onError={() => {
          if (failedSrc !== resolvedSrc) {
            setFailedSrc(resolvedSrc);
          }
        }}
        className={`${sizeClass} shrink-0 rounded-full border border-slate-200 object-cover`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center rounded-full border border-slate-200 bg-[#0B132B] font-semibold text-white`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
};

export default UserAvatar;
