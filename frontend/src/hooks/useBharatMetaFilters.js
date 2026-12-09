import { useCallback, useEffect, useState } from "react";
import {
  fetchIndiaDistricts,
  fetchIndiaStates,
  fetchLanguages,
} from "../services/metaService.js";
import { FALLBACK_LANGUAGES } from "../utils/bharatMeta.js";

/**
 * Loads India States, dynamic Districts, and Languages for dashboard filter bars
 * and resets the selected district whenever the selected state changes.
 */
export const useBharatMetaFilters = () => {
  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [filters, setFilters] = useState({
    language: "",
    state: "",
    district: "",
  });

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchIndiaStates(), fetchLanguages()]).then(
      ([statesRes, langRes]) => {
        if (!active) return;
        const loadedStates = statesRes.value?.data?.states;
        if (Array.isArray(loadedStates) && loadedStates.length > 0) {
          setStates(loadedStates);
        }
        const loadedLanguages = langRes.value?.data?.languages;
        if (Array.isArray(loadedLanguages) && loadedLanguages.length > 0) {
          setLanguages(loadedLanguages);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const stateCode = filters.state.trim();
    if (!stateCode) {
      setDistricts([]);
      return;
    }
    let active = true;
    fetchIndiaDistricts(stateCode)
      .then((res) => {
        if (active) {
          setDistricts(res?.data?.districts || []);
        }
      })
      .catch(() => {
        if (active) setDistricts([]);
      });
    return () => {
      active = false;
    };
  }, [filters.state]);

  const setLanguage = useCallback((language) => {
    setFilters((prev) => ({ ...prev, language }));
  }, []);

  const setState = useCallback((state) => {
    setFilters((prev) => ({ ...prev, state, district: "" }));
  }, []);

  const setDistrict = useCallback((district) => {
    setFilters((prev) => ({ ...prev, district }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ language: "", state: "", district: "" });
  }, []);

  const hasActiveFilters = Boolean(
    filters.language || filters.state || filters.district
  );

  return {
    states,
    districts,
    languages,
    filters,
    hasActiveFilters,
    setLanguage,
    setState,
    setDistrict,
    resetFilters,
  };
};

export default useBharatMetaFilters;
