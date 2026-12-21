import { useContext } from "react";
import { AudienceContext } from "../context/audienceContextValue.js";

export const useAudience = () => {
  const context = useContext(AudienceContext);
  if (!context) throw new Error("useAudience must be used within an AudienceProvider.");
  return context;
};
