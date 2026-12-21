import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Columns,
  Copy,
  FileDown,
  FileText,
  Image as ImageIcon,
  LayoutTemplate,
  Loader2,
  Plus,
  Printer,
  Save,
  Trash2,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import MediaAssetPicker from "../components/dashboard/MediaAssetPicker.jsx";
import NewspaperDesignerCanvas from "../components/dashboard/NewspaperDesignerCanvas.jsx";
import SaveAsTemplateModal from "../components/dashboard/SaveAsTemplateModal.jsx";
import TemplatePickerModal from "../components/dashboard/TemplatePickerModal.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { fetchEditionArticlesWorkspace } from "../services/editionService.js";
import {
  createNewspaperPage,
  deleteNewspaperPage,
  fetchNewspaperPages,
  updateNewspaperPage,
} from "../services/newspaperPageService.js";
import {
  createNewspaperTemplate,
  fetchNewspaperTemplate,
  fetchNewspaperTemplates,
} from "../services/newspaperTemplateService.js";
import { applyTemplateToPageData } from "../utils/newspaperTemplateHelpers.js";
import {
  applyLayoutPreset,
  autoArrangeNonOverlapping,
  computeAlignedPosition,
  computeColumnSpanPosition,
  findNextNonOverlappingSlot,
  getColumnTracks,
  wouldCollide,
} from "../utils/newspaperLayoutPresets.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const PAGE_SIZE_PRESETS = {
  A3: { label: "A3", width: 297, height: 420, unit: "mm" },
  A4: { label: "A4", width: 210, height: 297, unit: "mm" },
  LETTER: { label: "Letter", width: 216, height: 279, unit: "mm" },
  CUSTOM: { label: "Custom", width: 297, height: 420, unit: "mm" },
};

const makeId = () => `el_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const DEFAULT_TYPO = {
  fontFamily: "Arial",
  fontSize: 16,
  fontWeight: "normal",
  color: "#111827",
  textAlign: "left",
  lineHeight: 1.4,
};

const PREFERRED_SIZES = {
  article: { width: 42, height: 32 },
  image: { width: 35, height: 24 },
  text: { width: 40, height: 12 },
  shape: { width: 25, height: 12 },
};

const normalizeElement = (el, index) => {
  const type = ["article", "image", "text", "shape"].includes(el?.type) ? el.type : "text";
  return {
    _cid: el?._id || el?._cid || makeId(),
    _id: el?._id,
    type,
    position: {
      x: clamp(num(el?.position?.x, 5), 0, 100),
      y: clamp(num(el?.position?.y, 5), 0, 100),
      width: clamp(num(el?.position?.width, 30), 0.1, 100),
      height: clamp(num(el?.position?.height, 20), 0.1, 100),
    },
    zIndex: clamp(Math.round(num(el?.zIndex, index + 1)), 0, 10000),
    article: typeof el?.article === "object" ? (el.article?._id || el.article?.id || null) : (el?.article || null),
    image: {
      url: el?.image?.url || "",
      caption: el?.image?.caption || "",
      altText: el?.image?.altText || "",
      fit: ["cover", "contain", "fill"].includes(el?.image?.fit) ? el.image.fit : "cover",
      cropPosition: ["center", "top", "bottom", "left", "right"].includes(el?.image?.cropPosition)
        ? el.image.cropPosition
        : "center",
    },
    text: {
      content: el?.text?.content || "",
      typography: { ...DEFAULT_TYPO, ...(el?.text?.typography || {}) },
    },
    shape: {
      shapeType: ["rectangle", "circle", "line"].includes(el?.shape?.shapeType) ? el.shape.shapeType : "rectangle",
      fillColor: el?.shape?.fillColor || "#E5E7EB",
      borderColor: el?.shape?.borderColor || "#111827",
      borderWidth: clamp(num(el?.shape?.borderWidth, 1), 0, 50),
    },
    typography: { ...DEFAULT_TYPO, ...(el?.typography || {}) },
  };
};

const normalizePage = (p) => ({
  _id: p?._id || p?.id,
  pageNumber: p?.pageNumber || 1,
  name: p?.name || `Page ${p?.pageNumber || 1}`,
  pageSize: ["A3", "A4", "LETTER", "CUSTOM"].includes(p?.pageSize) ? p.pageSize : "A3",
  orientation: p?.orientation === "landscape" ? "landscape" : "portrait",
  customDimensions: {
    width: num(p?.customDimensions?.width, 297),
    height: num(p?.customDimensions?.height, 420),
    unit: p?.customDimensions?.unit === "px" ? "px" : "mm",
  },
  margins: {
    top: clamp(num(p?.margins?.top, 10), 0, 100),
    right: clamp(num(p?.margins?.right, 10), 0, 100),
    bottom: clamp(num(p?.margins?.bottom, 10), 0, 100),
    left: clamp(num(p?.margins?.left, 10), 0, 100),
  },
  columns: {
    count: clamp(Math.round(num(p?.columns?.count, 4)), 1, 12),
    gap: clamp(num(p?.columns?.gap, 5), 0, 100),
  },
  elements: Array.isArray(p?.elements) ? p.elements.map(normalizeElement) : [],
  templateId: p?.templateId || null,
  masthead: p?.masthead || { enabled: false, title: "", tagline: "", showDivider: true },
  header: p?.header || { enabled: false, title: "", subtitle: "", showDate: true },
  footer: p?.footer || { enabled: false, leftText: "", showPageNumber: true },
  status: p?.status === "Final" ? "Final" : "Draft",
});

const toPayloadElement = (el) => {
  const base = {
    type: el.type,
    position: {
      x: clamp(num(el.position.x), 0, 100),
      y: clamp(num(el.position.y), 0, 100),
      width: clamp(num(el.position.width, 1), 0.1, 100),
      height: clamp(num(el.position.height, 1), 0.1, 100),
    },
    zIndex: clamp(Math.round(num(el.zIndex, 1)), 0, 10000),
  };
  if (el.type === "article") base.article = el.article || null;
  if (el.type === "image") {
    base.image = {
      url: el.image?.url || "",
      caption: el.image?.caption || "",
      altText: el.image?.altText || "",
      fit: ["cover", "contain", "fill"].includes(el.image?.fit) ? el.image.fit : "cover",
      cropPosition: ["center", "top", "bottom", "left", "right"].includes(el.image?.cropPosition)
        ? el.image.cropPosition
        : "center",
    };
  }
  if (el.type === "text") {
    base.text = {
      content: el.text?.content || "",
      typography: {
        ...DEFAULT_TYPO,
        ...(el.text?.typography || {}),
        fontSize: clamp(num(el.text?.typography?.fontSize, 16), 1, 300),
        lineHeight: clamp(num(el.text?.typography?.lineHeight, 1.4), 0.5, 5),
      },
    };
  }
  if (el.type === "shape") {
    base.shape = {
      shapeType: el.shape?.shapeType || "rectangle",
      fillColor: el.shape?.fillColor || "#E5E7EB",
      borderColor: el.shape?.borderColor || "#111827",
      borderWidth: clamp(num(el.shape?.borderWidth, 1), 0, 50),
    };
  }
  base.typography = {
    ...DEFAULT_TYPO,
    ...(el.typography || {}),
    fontSize: clamp(num(el.typography?.fontSize, 16), 1, 300),
    lineHeight: clamp(num(el.typography?.lineHeight, 1.4), 0.5, 5),
  };
  return base;
};

const toPayload = (page) => ({
  pageNumber: clamp(Math.round(num(page.pageNumber, 1)), 1, 500),
  name: page.name?.trim() || `Page ${page.pageNumber || 1}`,
  pageSize: page.pageSize,
  orientation: page.orientation,
  customDimensions: {
    width: clamp(num(page.customDimensions?.width, 297), 50, 2000),
    height: clamp(num(page.customDimensions?.height, 420), 50, 2000),
    unit: page.customDimensions?.unit === "px" ? "px" : "mm",
  },
  margins: {
    top: clamp(num(page.margins?.top, 10), 0, 100),
    right: clamp(num(page.margins?.right, 10), 0, 100),
    bottom: clamp(num(page.margins?.bottom, 10), 0, 100),
    left: clamp(num(page.margins?.left, 10), 0, 100),
  },
  columns: {
    count: clamp(Math.round(num(page.columns?.count, 4)), 1, 12),
    gap: clamp(num(page.columns?.gap, 5), 0, 100),
  },
  elements: (page.elements || []).map(toPayloadElement),
  templateId: page.templateId || null,
  masthead: page.masthead || { enabled: false, title: "", tagline: "", showDivider: true },
  header: page.header || { enabled: false, title: "", subtitle: "", showDate: true },
  footer: page.footer || { enabled: false, leftText: "", showPageNumber: true },
  status: page.status === "Final" ? "Final" : "Draft",
});

const getCanvasAspect = (page) => {
  const preset = PAGE_SIZE_PRESETS[page.pageSize] || PAGE_SIZE_PRESETS.A3;
  const w = page.pageSize === "CUSTOM" ? num(page.customDimensions?.width, preset.width) : preset.width;
  const h = page.pageSize === "CUSTOM" ? num(page.customDimensions?.height, preset.height) : preset.height;
  const portrait = page.orientation !== "landscape";
  const finalW = portrait ? w : h;
  const finalH = portrait ? h : w;
  return finalW > 0 && finalH > 0 ? finalW / finalH : 0.707;
};

const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#2A9D8F] focus:ring-2 focus:ring-[#2A9D8F]/15";
const labelClass = "mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500";
const alignBtnClass = "flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-[#2A9D8F] hover:text-[#0B132B] disabled:opacity-40";

const NewspaperPageDesignerPage = () => {
  const { editionId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeRole } = useOrganization();
  const canManageEditions = hasRolePermission(activeRole, PERMISSIONS.EDITIONS_MANAGE);
  const canManageAssignedPages = hasRolePermission(
    activeRole,
    PERMISSIONS.ASSIGNED_PAGES_MANAGE
  );
  const canDesignPages = canManageEditions || canManageAssignedPages;
  const canManageTemplates = canManageEditions;

  const [workspace, setWorkspace] = useState(null);
  const [pages, setPages] = useState([]);
  const [activePageId, setActivePageId] = useState(null);
  const [selectedElementId, setSelectedElementId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");
  const [dirty, setDirty] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [preventOverlap, setPreventOverlap] = useState(true);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [templatesList, setTemplatesList] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [saveAsTemplateOpen, setSaveAsTemplateOpen] = useState(false);
  const [saveTemplateBusy, setSaveTemplateBusy] = useState(false);
  const [saveTemplateError, setSaveTemplateError] = useState("");
  const handledTemplateQueryRef = useRef("");

  const edition = workspace?.edition || null;
  const isEditableEdition = !!edition && !["Published", "Archived"].includes(edition.status);
  const canEdit = canDesignPages && isEditableEdition;

  const activePage = useMemo(() => pages.find((p) => p._id === activePageId) || null, [pages, activePageId]);
  const selectedElement = useMemo(() => activePage?.elements?.find((e) => e._cid === selectedElementId) || null, [activePage, selectedElementId]);
  const columnTracks = useMemo(() => (activePage ? getColumnTracks(activePage) : []), [activePage]);

  const articleOptions = useMemo(() => {
    const selectedArticles = workspace?.selectedArticles || [];
    return selectedArticles
      .map((entry) => entry?.article)
      .filter(Boolean)
      .map((a) => ({
        id: a.id || a._id,
        title: a.title || "Untitled article",
        status: a.status,
        section: a.category?.name || a.section || "General",
        language: a.language || "",
        summary: a.summary || "",
        content: a.content || "",
      }));
  }, [workspace]);

  const placedArticleIds = useMemo(
    () =>
      new Set(
        (activePage?.elements || [])
          .filter((e) => e.type === "article" && e.article)
          .map((e) => e.article)
      ),
    [activePage]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [wsRes, pagesRes] = await Promise.all([
        fetchEditionArticlesWorkspace(editionId, {}),
        fetchNewspaperPages(editionId),
      ]);
      const wsData = wsRes?.data || {};
      const pageList = Array.isArray(pagesRes?.data) ? pagesRes.data.map(normalizePage) : [];
      setWorkspace(wsData);
      setPages(pageList);
      setActivePageId((prev) => {
        if (prev && pageList.some((p) => p._id === prev)) return prev;
        return pageList[0]?._id || null;
      });
      setDirty(false);
    } catch (err) {
      setError(err?.message || "Unable to load newspaper page designer.");
    } finally {
      setLoading(false);
    }
  }, [editionId]);

  useEffect(() => { loadData(); }, [loadData]);

  const loadTemplatesCatalog = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const list = await fetchNewspaperTemplates();
      setTemplatesList(list);
    } catch {
      // Keep non-blocking; error shown only when opening picker if list fails
    } finally {
      setTemplatesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplatesCatalog();
  }, [loadTemplatesCatalog]);

  const applyTemplateToDesigner = useCallback(
    async (template, mode = "replace") => {
      if (!template || !canEdit) return;
      setError("");
      setBanner("");
      try {
        if (!activePage) {
          const appliedDraft = applyTemplateToPageData({
            template,
            existingPage: {
              pageNumber: 1,
              name: template.name || "Page 1",
              status: "Draft",
              elements: [],
            },
            mode: "replace",
          });
          const res = await createNewspaperPage(editionId, toPayload(appliedDraft));
          const created = normalizePage(res?.data);
          setPages((prev) => [...prev, created].sort((a, b) => a.pageNumber - b.pageNumber));
          setActivePageId(created._id);
          setSelectedElementId(null);
          setDirty(false);
          setTemplatePickerOpen(false);
          setBanner(`Created Page ${created.pageNumber} from template "${template.name}".`);
          return;
        }

        const updatedPage = normalizePage(
          applyTemplateToPageData({
            template,
            existingPage: activePage,
            mode,
          })
        );
        setPages((prev) =>
          prev.map((p) => (p._id === activePage._id ? updatedPage : p))
        );
        setSelectedElementId(null);
        setDirty(true);
        setTemplatePickerOpen(false);
        setBanner(
          mode === "preserve"
            ? `Applied template "${template.name}" while preserving placed articles & images. Click Save Page to persist.`
            : `Applied template "${template.name}". Click Save Page to persist.`
        );
      } catch (err) {
        setError(err?.response?.data?.message || err?.message || "Unable to apply template.");
      }
    },
    [activePage, canEdit, editionId]
  );

  useEffect(() => {
    if (loading || !canEdit) return;
    const tplId = searchParams.get("templateId");
    const openTpl = searchParams.get("openTemplates");
    const sig = `${tplId || ""}:${openTpl || ""}`;
    if ((!tplId && openTpl !== "1") || handledTemplateQueryRef.current === sig) return;
    handledTemplateQueryRef.current = sig;

    if (openTpl === "1") {
      setTemplatePickerOpen(true);
      searchParams.delete("openTemplates");
      setSearchParams(searchParams, { replace: true });
      return;
    }

    if (tplId) {
      fetchNewspaperTemplate(tplId)
        .then((tpl) => {
          if (!tpl) return;
          if (activePage && (activePage.elements || []).length > 0) {
            setTemplatePickerOpen(true);
            setBanner(`Template "${tpl.name}" loaded. Choose Apply & Preserve or Replace inside Templates.`);
          } else {
            applyTemplateToDesigner(tpl, "replace");
          }
        })
        .catch(() => {
          setError("Could not load the requested template.");
        })
        .finally(() => {
          searchParams.delete("templateId");
          setSearchParams(searchParams, { replace: true });
        });
    }
  }, [loading, canEdit, searchParams, setSearchParams, activePage, applyTemplateToDesigner]);

  const handleSaveAsTemplate = async (templatePayload) => {
    setSaveTemplateBusy(true);
    setSaveTemplateError("");
    try {
      const created = await createNewspaperTemplate(templatePayload);
      setSaveAsTemplateOpen(false);
      setBanner(`Saved layout as reusable template "${created.name}".`);
      await loadTemplatesCatalog();
    } catch (err) {
      setSaveTemplateError(
        err?.response?.data?.message || "Failed to save layout as template."
      );
    } finally {
      setSaveTemplateBusy(false);
    }
  };

  const updateActivePage = (updater) => {
    setPages((prev) => prev.map((p) => {
      if (p._id !== activePageId) return p;
      return typeof updater === "function" ? updater(p) : { ...p, ...updater };
    }));
    setDirty(true);
  };

  const updateElement = (cid, patch) => {
    updateActivePage((p) => ({
      ...p,
      elements: p.elements.map((el) => (el._cid === cid ? { ...el, ...patch } : el)),
    }));
  };

  const updateElementNested = (cid, key, patch) => {
    updateActivePage((p) => ({
      ...p,
      elements: p.elements.map((el) => (el._cid === cid ? { ...el, [key]: { ...(el[key] || {}), ...patch } } : el)),
    }));
  };

  const commitElementPosition = (cid, nextPos) => {
    if (!activePage || !canEdit) return false;
    const clampedPos = {
      x: clamp(num(nextPos.x), 0, 100),
      y: clamp(num(nextPos.y), 0, 100),
      width: clamp(num(nextPos.width, 1), 0.1, 100),
      height: clamp(num(nextPos.height, 1), 0.1, 100),
    };
    if (clampedPos.x + clampedPos.width > 100) {
      clampedPos.width = Math.max(0.1, 100 - clampedPos.x);
    }
    if (clampedPos.y + clampedPos.height > 100) {
      clampedPos.height = Math.max(0.1, 100 - clampedPos.y);
    }

    if (preventOverlap) {
      const hit = wouldCollide(activePage.elements, cid, clampedPos);
      if (hit) {
        setError("Element overlap prevented. Disable 'Prevent overlap' to intentionally stack elements.");
        return false;
      }
    }

    setError("");
    updateElement(cid, { position: clampedPos });
    return true;
  };

  const addElement = (type, preselectedArticleId = null) => {
    if (!activePage || !canEdit) return;
    if ((activePage.elements || []).length >= 200) {
      setError("A page cannot contain more than 200 elements.");
      return;
    }

    const pref = PREFERRED_SIZES[type] || PREFERRED_SIZES.text;
    const slotPos = findNextNonOverlappingSlot(activePage.elements || [], pref, activePage);
    const defaultArtId =
      preselectedArticleId ||
      (type === "article"
        ? articleOptions.find((a) => !placedArticleIds.has(a.id))?.id || null
        : null);

    const el = {
      _cid: makeId(),
      type,
      position: slotPos,
      zIndex: (activePage.elements?.length || 0) + 1,
      article: defaultArtId,
      image: { url: "", caption: "", altText: "", fit: "cover", cropPosition: "center" },
      text: { content: type === "text" ? "New text block" : "", typography: { ...DEFAULT_TYPO } },
      shape: { shapeType: "rectangle", fillColor: "#E5E7EB", borderColor: "#111827", borderWidth: 1 },
      typography: { ...DEFAULT_TYPO },
    };

    updateActivePage((p) => ({ ...p, elements: [...p.elements, el] }));
    setSelectedElementId(el._cid);
    setBanner(
      defaultArtId
        ? "Placed approved article onto non-overlapping canvas slot."
        : `Added ${type} element to page.`
    );
    setError("");
  };

  const removeElement = (cid) => {
    if (!activePage || !canEdit) return;
    updateActivePage((p) => ({ ...p, elements: p.elements.filter((e) => e._cid !== cid) }));
    setSelectedElementId((prev) => (prev === cid ? null : prev));
  };

  const duplicateElement = (cid) => {
    if (!activePage || !canEdit) return;
    const source = activePage.elements.find((e) => e._cid === cid);
    if (!source) return;
    const slotPos = findNextNonOverlappingSlot(
      activePage.elements || [],
      { width: source.position.width, height: source.position.height },
      activePage
    );
    const copy = {
      ...JSON.parse(JSON.stringify(source)),
      _cid: makeId(),
      _id: undefined,
      position: slotPos,
      zIndex: (activePage.elements.length || 0) + 1,
    };
    updateActivePage((p) => ({ ...p, elements: [...p.elements, copy] }));
    setSelectedElementId(copy._cid);
    setBanner("Duplicated element cleanly without overlap.");
  };

  const moveElementLayer = (cid, dir) => {
    if (!activePage || !canEdit) return;
    updateActivePage((p) => {
      const els = [...p.elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
      const idx = els.findIndex((e) => e._cid === cid);
      if (idx < 0) return p;
      const swapWith = dir === "up" ? idx + 1 : idx - 1;
      if (swapWith < 0 || swapWith >= els.length) return p;
      const a = els[idx], b = els[swapWith];
      const az = a.zIndex; a.zIndex = b.zIndex; b.zIndex = az;
      return { ...p, elements: els };
    });
  };

  const handleApplyPreset = (presetId) => {
    if (!activePage || !canEdit) return;
    const nextPage = applyLayoutPreset(activePage, presetId);
    updateActivePage(() => nextPage);
    setSelectedElementId(null);
    setError("");
    setBanner("Applied layout preset while preserving all placed articles and images.");
  };

  const handleAutoArrange = () => {
    if (!activePage || !canEdit) return;
    const arranged = autoArrangeNonOverlapping(activePage.elements, activePage, 2);
    updateActivePage({ elements: arranged });
    setError("");
    setBanner("Adjusted element positions to eliminate overlapping frames.");
  };

  const handleAlignSelected = (mode) => {
    if (!selectedElement || !activePage || !canEdit) return;
    const aligned = computeAlignedPosition(selectedElement.position, mode, activePage);
    commitElementPosition(selectedElement._cid, aligned);
  };

  const handleColumnSnap = (startCol, endCol) => {
    if (!selectedElement || !activePage || !canEdit) return;
    const snapped = computeColumnSpanPosition(selectedElement.position, startCol, endCol, activePage);
    commitElementPosition(selectedElement._cid, snapped);
  };

  const handleCreatePage = async () => {
    if (!canEdit) return;
    setSaving(true);
    setError("");
    setBanner("");
    try {
      const used = new Set(pages.map((p) => p.pageNumber));
      let nextNum = 1;
      const max = edition?.pageCount || 500;
      while (used.has(nextNum) && nextNum <= max) nextNum += 1;
      if (nextNum > max) {
        throw new Error(`All page slots are used (edition page count: ${max}).`);
      }
      const payload = toPayload({
        pageNumber: nextNum,
        name: `Page ${nextNum}`,
        pageSize: "A3",
        orientation: "portrait",
        customDimensions: { width: 297, height: 420, unit: "mm" },
        margins: { top: 10, right: 10, bottom: 10, left: 10 },
        columns: { count: 4, gap: 5 },
        elements: [],
        status: "Draft",
      });
      const res = await createNewspaperPage(editionId, payload);
      const created = normalizePage(res?.data);
      setPages((prev) => [...prev, created].sort((a, b) => a.pageNumber - b.pageNumber));
      setActivePageId(created._id);
      setSelectedElementId(null);
      setBanner(`Page ${created.pageNumber} created.`);
      setDirty(false);
    } catch (err) {
      setError(err?.message || "Unable to create page.");
    } finally {
      setSaving(false);
    }
  };

  const handleSavePage = async () => {
    if (!activePage || !canEdit) return false;
    setSaving(true);
    setError("");
    setBanner("");
    try {
      const payload = toPayload(activePage);
      const res = await updateNewspaperPage(editionId, activePage._id, payload);
      const updated = normalizePage(res?.data);
      setPages((prev) => prev.map((p) => (p._id === updated._id ? updated : p)).sort((a, b) => a.pageNumber - b.pageNumber));
      setActivePageId(updated._id);
      setBanner(`Page ${updated.pageNumber} saved.`);
      setDirty(false);
      return true;
    } catch (err) {
      setError(err?.message || "Unable to save page.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleExportNavigate = async (event, targetPath, { requireSavedPage = false } = {}) => {
    if (requireSavedPage && !activePage?._id) {
      event.preventDefault();
      setError("Save the page before exporting a single page.");
      return;
    }
    if (dirty && canEdit && activePage?._id) {
      event.preventDefault();
      const savedOk = await handleSavePage();
      if (savedOk) {
        navigate(targetPath);
      }
    }
  };

  const handleDeletePage = async () => {
    if (!activePage || !canEdit) return;
    setSaving(true);
    setError("");
    setBanner("");
    try {
      await deleteNewspaperPage(editionId, activePage._id);
      const remaining = pages.filter((p) => p._id !== activePage._id).sort((a, b) => a.pageNumber - b.pageNumber);
      setPages(remaining);
      setActivePageId(remaining[0]?._id || null);
      setSelectedElementId(null);
      setDeleteConfirm(false);
      setBanner("Page deleted.");
      setDirty(false);
    } catch (err) {
      setError(err?.message || "Unable to delete page.");
    } finally {
      setSaving(false);
    }
  };

  const renderArticleCard = (_el, art) => {
    const articleBody = (art?.summary || art?.content || "").trim();
    const articleStory =
      art?.content &&
      art?.content.trim() &&
      art?.content.trim() !== (art?.summary || "").trim()
        ? art.content.trim()
        : "";
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-50 p-2">
        <div className="mb-1 shrink-0 flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wide text-[#2A9D8F]">
          <FileText className="h-3 w-3" /> {art?.section || "Article"}
        </div>
        <p className="shrink-0 font-serif text-[12px] font-bold leading-snug text-[#0B132B]">
          {art?.title || "Select an approved article"}
        </p>
        <p className="mt-1 shrink-0 text-[9px] text-slate-500">
          {art ? `${art.status}${art.language ? ` · ${art.language}` : ""}` : "No article linked"}
        </p>
        {art?.summary ? (
          <p className="mt-1.5 shrink-0 text-[9px] font-medium leading-[1.45] text-slate-700">
            {art.summary}
          </p>
        ) : null}
        {articleStory ? (
          <div className="mt-1 min-h-0 flex-1 overflow-hidden whitespace-pre-wrap text-[9px] leading-[1.45] text-slate-600">
            {articleStory}
          </div>
        ) : null}
        {!articleBody && art ? (
          <p className="mt-2 text-[9px] italic text-slate-400">No summary or story content available.</p>
        ) : null}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <LoadingSpinner label="Loading newspaper page designer..." />
      </div>
    );
  }

  if (error && !edition) {
    return (
      <div className="space-y-4">
        <Link to={`/dashboard/editions/${editionId}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B132B]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Edition
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
      </div>
    );
  }

  const canvasAspect = activePage ? getCanvasAspect(activePage) : 0.707;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link to={`/dashboard/editions/${editionId}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-[#0B132B]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Edition Workspace
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B132B] px-3 py-1 text-[11px] font-semibold text-white">
              <LayoutTemplate className="h-3.5 w-3.5" /> Page Designer
            </span>
            {edition?.editionCode && <span className="rounded-full border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">{edition.editionCode}</span>}
            {edition?.status && <span className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">{edition.status}</span>}
            {dirty && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">Unsaved changes</span>}
          </div>
          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B] sm:text-3xl">{edition?.name || "Edition"} — Newspaper Pages</h1>
          <p className="mt-1 text-xs text-slate-500">
            {edition?.newspaper?.name || "Newspaper"} • {edition?.pageCount || "—"} target pages • {pages.length} designed page{pages.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTemplatePickerOpen(true)}
            disabled={!canEdit || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <LayoutTemplate className="h-4 w-4 text-[#2A9D8F]" /> Templates
          </button>
          {canManageTemplates ? <button
            type="button"
            onClick={() => {
              setSaveTemplateError("");
              setSaveAsTemplateOpen(true);
            }}
            disabled={!canEdit || !activePage || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BookmarkPlus className="h-4 w-4 text-[#0B132B]" /> Save as Template
          </button> : null}
          <Link
            to={`/dashboard/editions/${editionId}/print`}
            onClick={(e) => handleExportNavigate(e, `/dashboard/editions/${editionId}/print`)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Export Edition
          </Link>
          <Link
            to={activePage?._id ? `/dashboard/editions/${editionId}/print?pageId=${encodeURIComponent(activePage._id)}` : `/dashboard/editions/${editionId}/print`}
            onClick={(e) =>
              handleExportNavigate(
                e,
                activePage?._id
                  ? `/dashboard/editions/${editionId}/print?pageId=${encodeURIComponent(activePage._id)}`
                  : `/dashboard/editions/${editionId}/print`,
                { requireSavedPage: true }
              )
            }
            className={`inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 ${!activePage?._id ? "opacity-60" : ""}`}
            title={activePage?._id ? "Export current page as PDF" : "Save/select a page first"}
          >
            <FileDown className="h-4 w-4" /> Export This Page
          </Link>
          <button type="button" onClick={handleCreatePage} disabled={!canEdit || saving} className="inline-flex items-center gap-2 rounded-lg bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#162247] disabled:cursor-not-allowed disabled:opacity-50">
            <Plus className="h-4 w-4" /> New Page
          </button>
          <button type="button" onClick={handleSavePage} disabled={!canEdit || !activePage || saving || !dirty} className="inline-flex items-center gap-2 rounded-lg bg-[#2A9D8F] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#23867a] disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save Page
          </button>
        </div>
      </div>

      {!canDesignPages && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          You have view access only. Page creation and editing require assigned page-design permission.
        </div>
      )}
      {canDesignPages && !isEditableEdition && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          This edition is {edition?.status || "not editable"}. Published or archived editions cannot be modified.
        </div>
      )}
      {banner && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">{banner}</div>}
      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[260px_minmax(0,1fr)_360px]">
        {/* Left: pages & edition articles quick drawer */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0B132B]">Pages</h2>
                <p className="text-[11px] text-slate-500">{pages.length} / {edition?.pageCount || "—"} target</p>
              </div>
              <button type="button" onClick={handleCreatePage} disabled={!canEdit || saving} className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40" title="Add page">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {pages.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-5 text-center">
                <LayoutTemplate className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-600">No pages yet</p>
                <p className="mt-1 text-[11px] text-slate-500">Create the first page to start designing this edition.</p>
                {canEdit && (
                  <div className="mt-3 flex flex-col gap-2">
                    <button type="button" onClick={handleCreatePage} disabled={saving} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B132B] px-3 py-2 text-[11px] font-semibold text-white">
                      <Plus className="h-3.5 w-3.5" /> Create Page
                    </button>
                    <button type="button" onClick={() => setTemplatePickerOpen(true)} disabled={saving} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                      <LayoutTemplate className="h-3.5 w-3.5 text-[#2A9D8F]" /> Start from Template
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {pages.map((p) => {
                  const active = p._id === activePageId;
                  return (
                    <li key={p._id}>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePageId(p._id);
                          setSelectedElementId(null);
                          setBanner("");
                          setError("");
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${active ? "border-[#0B132B] bg-[#0B132B] text-white shadow-sm" : "border-slate-200 bg-slate-50/50 text-slate-700 hover:border-slate-300 hover:bg-white"}`}
                      >
                        <div className="min-w-0">
                          <p className={`truncate text-xs font-semibold ${active ? "text-white" : "text-[#0B132B]"}`}>{p.name || `Page ${p.pageNumber}`}</p>
                          <p className={`mt-0.5 text-[11px] ${active ? "text-slate-300" : "text-slate-500"}`}>Page {p.pageNumber} • {p.pageSize} • {p.elements?.length || 0} elements</p>
                        </div>
                        <span className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.status === "Final" ? (active ? "bg-emerald-400/20 text-emerald-100" : "bg-emerald-100 text-emerald-700") : (active ? "bg-white/10 text-slate-200" : "bg-slate-200 text-slate-600")}`}>{p.status}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Multi-Article Quick Placement Drawer */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="border-b border-slate-100 pb-2.5">
              <h2 className="text-sm font-semibold text-[#0B132B]">Edition Articles ({articleOptions.length})</h2>
              <p className="text-[11px] text-slate-500">Click Place to add multiple stories to this page</p>
            </div>
            {articleOptions.length === 0 ? (
              <p className="mt-3 text-[11px] text-slate-500">No approved articles attached to this edition yet.</p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
                {articleOptions.map((art) => {
                  const isPlaced = placedArticleIds.has(art.id);
                  return (
                    <li
                      key={art.id}
                      className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="line-clamp-2 font-semibold text-[#0B132B]">{art.title}</p>
                        <p className="mt-0.5 text-[10px] text-slate-500">{art.section}</p>
                      </div>
                      {isPlaced ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> Placed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEdit || !activePage}
                          onClick={() => addElement("article", art.id)}
                          className="shrink-0 rounded-md bg-[#0B132B] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#132043] disabled:opacity-40"
                        >
                          + Place
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Center: interactive drag/resize canvas */}
        <NewspaperDesignerCanvas
          activePage={activePage}
          canvasAspect={canvasAspect}
          canEdit={canEdit}
          selectedElementId={selectedElementId}
          onSelectElement={setSelectedElementId}
          articleOptions={articleOptions}
          preventOverlap={preventOverlap}
          onTogglePreventOverlap={setPreventOverlap}
          onAddElement={addElement}
          onDuplicateElement={duplicateElement}
          onRemoveElement={removeElement}
          onMoveLayer={moveElementLayer}
          onCommitElementPosition={commitElementPosition}
          onAutoArrange={handleAutoArrange}
          onApplyPreset={handleApplyPreset}
          onCollisionBlocked={setError}
          renderArticleCard={renderArticleCard}
        />

        {/* Right: inspector */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-[#0B132B]">Inspector</h2>
            <p className="text-[11px] text-slate-500">
              {selectedElement ? `Editing ${selectedElement.type} element` : "Page settings & element properties"}
            </p>
          </div>

          {!activePage ? (
            <p className="mt-4 text-xs text-slate-500">Select a page to configure settings.</p>
          ) : (
            <div className="mt-4 space-y-5">
              <details open={!selectedElement} className="group rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                <summary className="cursor-pointer list-none text-xs font-semibold text-[#0B132B]">Page Settings</summary>
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>Page Number</label>
                      <input type="number" min={1} max={edition?.pageCount || 500} className={fieldClass} disabled={!canEdit} value={activePage.pageNumber} onChange={(e) => updateActivePage({ pageNumber: clamp(Math.round(num(e.target.value, 1)), 1, 500) })} />
                    </div>
                    <div>
                      <label className={labelClass}>Status</label>
                      <select className={fieldClass} disabled={!canEdit} value={activePage.status} onChange={(e) => updateActivePage({ status: e.target.value })}>
                        <option value="Draft">Draft</option>
                        <option value="Final">Final</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Page Name</label>
                    <input className={fieldClass} disabled={!canEdit} value={activePage.name} onChange={(e) => updateActivePage({ name: e.target.value })} maxLength={150} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>Page Size</label>
                      <select className={fieldClass} disabled={!canEdit} value={activePage.pageSize} onChange={(e) => updateActivePage({ pageSize: e.target.value })}>
                        <option value="A3">A3</option>
                        <option value="A4">A4</option>
                        <option value="LETTER">Letter</option>
                        <option value="CUSTOM">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Orientation</label>
                      <select className={fieldClass} disabled={!canEdit} value={activePage.orientation} onChange={(e) => updateActivePage({ orientation: e.target.value })}>
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </div>
                  </div>
                  {activePage.pageSize === "CUSTOM" && (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className={labelClass}>Width</label>
                        <input type="number" min={50} max={2000} className={fieldClass} disabled={!canEdit} value={activePage.customDimensions.width} onChange={(e) => updateActivePage((p) => ({ ...p, customDimensions: { ...p.customDimensions, width: num(e.target.value, 297) } }))} />
                      </div>
                      <div>
                        <label className={labelClass}>Height</label>
                        <input type="number" min={50} max={2000} className={fieldClass} disabled={!canEdit} value={activePage.customDimensions.height} onChange={(e) => updateActivePage((p) => ({ ...p, customDimensions: { ...p.customDimensions, height: num(e.target.value, 420) } }))} />
                      </div>
                      <div>
                        <label className={labelClass}>Unit</label>
                        <select className={fieldClass} disabled={!canEdit} value={activePage.customDimensions.unit} onChange={(e) => updateActivePage((p) => ({ ...p, customDimensions: { ...p.customDimensions, unit: e.target.value } }))}>
                          <option value="mm">mm</option>
                          <option value="px">px</option>
                        </select>
                      </div>
                    </div>
                  )}
                  <div>
                    <label className={labelClass}>Margins (%)</label>
                    <div className="grid grid-cols-4 gap-2">
                      {["top", "right", "bottom", "left"].map((side) => (
                        <div key={side}>
                          <span className="mb-1 block text-[10px] text-slate-500 capitalize">{side}</span>
                          <input type="number" min={0} max={100} className={fieldClass} disabled={!canEdit} value={activePage.margins[side]} onChange={(e) => updateActivePage((p) => ({ ...p, margins: { ...p.margins, [side]: clamp(num(e.target.value, 0), 0, 100) } }))} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>Columns</label>
                      <input type="number" min={1} max={12} className={fieldClass} disabled={!canEdit} value={activePage.columns.count} onChange={(e) => updateActivePage((p) => ({ ...p, columns: { ...p.columns, count: clamp(Math.round(num(e.target.value, 1)), 1, 12) } }))} />
                    </div>
                    <div>
                      <label className={labelClass}>Gutter (%)</label>
                      <input type="number" min={0} max={100} className={fieldClass} disabled={!canEdit} value={activePage.columns.gap} onChange={(e) => updateActivePage((p) => ({ ...p, columns: { ...p.columns, gap: clamp(num(e.target.value, 0), 0, 100) } }))} />
                    </div>
                  </div>
                  {canEdit && (
                    <button type="button" onClick={() => setDeleteConfirm(true)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40">
                      <Trash2 className="h-3.5 w-3.5" /> Delete Page
                    </button>
                  )}
                </div>
              </details>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#0B132B]">Elements ({activePage.elements.length})</h3>
                </div>
                {activePage.elements.length === 0 ? (
                  <p className="mt-2 text-[11px] text-slate-500">No elements yet. Add an article, image, text, or shape from the canvas toolbar.</p>
                ) : (
                  <ul className="mt-2 max-h-44 space-y-1.5 overflow-auto pr-1">
                    {[...activePage.elements].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0)).map((el) => (
                      <li key={el._cid}>
                        <button type="button" onClick={() => setSelectedElementId(el._cid)} className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-[11px] ${selectedElementId === el._cid ? "border-[#2A9D8F] bg-[#2A9D8F]/5 text-[#0B132B]" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="font-semibold capitalize">{el.type}</span>
                            <span className="truncate text-slate-400">
                              {el.type === "article"
                                ? articleOptions.find((a) => a.id === el.article)?.title || "No article"
                                : el.type === "text"
                                  ? el.text?.content?.slice(0, 18) || "Text"
                                  : el.type === "image"
                                    ? el.image?.caption || "Image"
                                    : el.shape?.shapeType || "Shape"}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-400">z{el.zIndex}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {selectedElement && (
                <div className="space-y-3 rounded-xl border border-[#2A9D8F]/30 bg-[#2A9D8F]/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0B132B]">Selected: <span className="capitalize">{selectedElement.type}</span></h3>
                    <div className="flex items-center gap-1">
                      <button type="button" disabled={!canEdit} onClick={() => moveElementLayer(selectedElement._cid, "up")} className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-white disabled:opacity-40" title="Bring forward"><ChevronUp className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => moveElementLayer(selectedElement._cid, "down")} className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-white disabled:opacity-40" title="Send backward"><ChevronDown className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => duplicateElement(selectedElement._cid)} className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-white disabled:opacity-40" title="Duplicate"><Copy className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => removeElement(selectedElement._cid)} className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40" title="Remove"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>

                  {/* Alignment & Column Snap Controls */}
                  <div>
                    <span className={labelClass}>Align within Margins</span>
                    <div className="grid grid-cols-7 gap-1">
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("left")} className={alignBtnClass} title="Align left"><AlignStartHorizontal className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("center-x")} className={alignBtnClass} title="Center horizontally"><AlignCenterHorizontal className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("right")} className={alignBtnClass} title="Align right"><AlignEndHorizontal className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("top")} className={alignBtnClass} title="Align top"><AlignStartVertical className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("center-y")} className={alignBtnClass} title="Center vertically"><AlignCenterVertical className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("bottom")} className={alignBtnClass} title="Align bottom"><AlignEndVertical className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={!canEdit} onClick={() => handleAlignSelected("full-w")} className="rounded-md border border-slate-200 bg-white px-1 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#2A9D8F] disabled:opacity-40" title="Full printable width">Full</button>
                    </div>
                  </div>

                  {columnTracks.length > 1 && (
                    <div>
                      <span className={labelClass}>Snap to Column</span>
                      <div className="flex flex-wrap gap-1">
                        {columnTracks.map((track) => (
                          <button
                            key={track.index}
                            type="button"
                            disabled={!canEdit}
                            onClick={() => handleColumnSnap(track.index, track.index)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#2A9D8F] disabled:opacity-40"
                          >
                            <Columns className="h-3 w-3 text-[#2A9D8F]" />
                            Col {track.index + 1}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div><label className={labelClass}>X (%)</label><input type="number" min={0} max={100} step={0.5} className={fieldClass} disabled={!canEdit} value={selectedElement.position.x} onChange={(e) => commitElementPosition(selectedElement._cid, { ...selectedElement.position, x: clamp(num(e.target.value, 0), 0, 100) })} /></div>
                    <div><label className={labelClass}>Y (%)</label><input type="number" min={0} max={100} step={0.5} className={fieldClass} disabled={!canEdit} value={selectedElement.position.y} onChange={(e) => commitElementPosition(selectedElement._cid, { ...selectedElement.position, y: clamp(num(e.target.value, 0), 0, 100) })} /></div>
                    <div><label className={labelClass}>Width (%)</label><input type="number" min={0.1} max={100} step={0.5} className={fieldClass} disabled={!canEdit} value={selectedElement.position.width} onChange={(e) => commitElementPosition(selectedElement._cid, { ...selectedElement.position, width: clamp(num(e.target.value, 1), 0.1, 100) })} /></div>
                    <div><label className={labelClass}>Height (%)</label><input type="number" min={0.1} max={100} step={0.5} className={fieldClass} disabled={!canEdit} value={selectedElement.position.height} onChange={(e) => commitElementPosition(selectedElement._cid, { ...selectedElement.position, height: clamp(num(e.target.value, 1), 0.1, 100) })} /></div>
                  </div>
                  <div>
                    <label className={labelClass}>Z-Index</label>
                    <input type="number" min={0} max={10000} className={fieldClass} disabled={!canEdit} value={selectedElement.zIndex} onChange={(e) => updateElement(selectedElement._cid, { zIndex: clamp(Math.round(num(e.target.value, 1)), 0, 10000) })} />
                  </div>

                  {selectedElement.type === "article" && (
                    <div>
                      <label className={labelClass}>Approved Edition Article</label>
                      <select className={fieldClass} disabled={!canEdit} value={selectedElement.article || ""} onChange={(e) => updateElement(selectedElement._cid, { article: e.target.value || null })}>
                        <option value="">Select article...</option>
                        {articleOptions.map((a) => (
                          <option key={a.id} value={a.id}>{a.title}</option>
                        ))}
                      </select>
                      <p className="mt-1 text-[10px] text-slate-500">Only approved articles selected in this edition can be placed.</p>
                    </div>
                  )}

                  {selectedElement.type === "image" && (
                    <div className="space-y-2.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setMediaPickerOpen(true)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#0B132B] hover:bg-slate-50"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-blue-700" />
                          Choose from Media Library
                        </button>
                      )}
                      <div><label className={labelClass}>Image URL</label><input className={fieldClass} disabled={!canEdit} value={selectedElement.image?.url || ""} onChange={(e) => updateElementNested(selectedElement._cid, "image", { url: e.target.value })} placeholder="https://..." /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Fit / Crop Mode</label>
                          <select className={fieldClass} disabled={!canEdit} value={selectedElement.image?.fit || "cover"} onChange={(e) => updateElementNested(selectedElement._cid, "image", { fit: e.target.value })}>
                            <option value="cover">Cover (Crop)</option>
                            <option value="contain">Contain (Full)</option>
                            <option value="fill">Stretch</option>
                          </select>
                        </div>
                        <div>
                          <label className={labelClass}>Crop Focus</label>
                          <select className={fieldClass} disabled={!canEdit} value={selectedElement.image?.cropPosition || "center"} onChange={(e) => updateElementNested(selectedElement._cid, "image", { cropPosition: e.target.value })}>
                            <option value="center">Center</option>
                            <option value="top">Top</option>
                            <option value="bottom">Bottom</option>
                            <option value="left">Left</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                      </div>
                      <div><label className={labelClass}>Caption</label><input className={fieldClass} disabled={!canEdit} value={selectedElement.image?.caption || ""} onChange={(e) => updateElementNested(selectedElement._cid, "image", { caption: e.target.value })} maxLength={500} /></div>
                      <div><label className={labelClass}>Alt Text</label><input className={fieldClass} disabled={!canEdit} value={selectedElement.image?.altText || ""} onChange={(e) => updateElementNested(selectedElement._cid, "image", { altText: e.target.value })} maxLength={300} /></div>
                    </div>
                  )}

                  {selectedElement.type === "text" && (
                    <div className="space-y-2">
                      <div><label className={labelClass}>Text Content</label><textarea rows={5} className={fieldClass} disabled={!canEdit} value={selectedElement.text?.content || ""} onChange={(e) => updateElementNested(selectedElement._cid, "text", { content: e.target.value })} maxLength={20000} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className={labelClass}>Font Family</label><input className={fieldClass} disabled={!canEdit} value={selectedElement.text?.typography?.fontFamily || "Arial"} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), fontFamily: e.target.value } })} /></div>
                        <div><label className={labelClass}>Font Size</label><input type="number" min={1} max={300} className={fieldClass} disabled={!canEdit} value={selectedElement.text?.typography?.fontSize ?? 16} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), fontSize: clamp(num(e.target.value, 16), 1, 300) } })} /></div>
                        <div><label className={labelClass}>Weight</label>
                          <select className={fieldClass} disabled={!canEdit} value={selectedElement.text?.typography?.fontWeight || "normal"} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), fontWeight: e.target.value } })}>
                            <option value="normal">Normal</option><option value="bold">Bold</option><option value="600">600</option><option value="700">700</option><option value="800">800</option>
                          </select>
                        </div>
                        <div><label className={labelClass}>Align</label>
                          <select className={fieldClass} disabled={!canEdit} value={selectedElement.text?.typography?.textAlign || "left"} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), textAlign: e.target.value } })}>
                            <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option><option value="justify">Justify</option>
                          </select>
                        </div>
                        <div><label className={labelClass}>Color</label><input type="color" className="h-9 w-full rounded-lg border border-slate-300 bg-white px-1 py-1" disabled={!canEdit} value={selectedElement.text?.typography?.color || "#111827"} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), color: e.target.value } })} /></div>
                        <div><label className={labelClass}>Line Height</label><input type="number" min={0.5} max={5} step={0.1} className={fieldClass} disabled={!canEdit} value={selectedElement.text?.typography?.lineHeight ?? 1.4} onChange={(e) => updateElementNested(selectedElement._cid, "text", { typography: { ...(selectedElement.text?.typography || {}), lineHeight: clamp(num(e.target.value, 1.4), 0.5, 5) } })} /></div>
                      </div>
                    </div>
                  )}

                  {selectedElement.type === "shape" && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className={labelClass}>Shape Type</label>
                          <select className={fieldClass} disabled={!canEdit} value={selectedElement.shape?.shapeType || "rectangle"} onChange={(e) => updateElementNested(selectedElement._cid, "shape", { shapeType: e.target.value })}>
                            <option value="rectangle">Rectangle</option><option value="circle">Circle</option><option value="line">Line</option>
                          </select>
                        </div>
                        <div><label className={labelClass}>Border Width</label><input type="number" min={0} max={50} className={fieldClass} disabled={!canEdit} value={selectedElement.shape?.borderWidth ?? 1} onChange={(e) => updateElementNested(selectedElement._cid, "shape", { borderWidth: clamp(num(e.target.value, 1), 0, 50) })} /></div>
                        <div><label className={labelClass}>Fill Color</label><input type="color" className="h-9 w-full rounded-lg border border-slate-300 bg-white px-1 py-1" disabled={!canEdit} value={selectedElement.shape?.fillColor || "#E5E7EB"} onChange={(e) => updateElementNested(selectedElement._cid, "shape", { fillColor: e.target.value })} /></div>
                        <div><label className={labelClass}>Border Color</label><input type="color" className="h-9 w-full rounded-lg border border-slate-300 bg-white px-1 py-1" disabled={!canEdit} value={selectedElement.shape?.borderColor || "#111827"} onChange={(e) => updateElementNested(selectedElement._cid, "shape", { borderColor: e.target.value })} /></div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {mediaPickerOpen && selectedElement?.type === "image" && (
        <MediaAssetPicker
          onSelect={(asset) => {
            updateElementNested(selectedElement._cid, "image", {
              url: asset.url,
              caption: asset.caption || selectedElement.image?.caption || "",
              altText: asset.altText || selectedElement.image?.altText || "",
            });
            setBanner("Linked Media Library image to selected image frame.");
          }}
          onClose={() => setMediaPickerOpen(false)}
        />
      )}

      <ConfirmDialog
        open={deleteConfirm}
        title="Delete Newspaper Page"
        message={activePage ? `Delete "${activePage.name}" (Page ${activePage.pageNumber})? This cannot be undone.` : "Delete this page?"}
        confirmLabel="Delete Page"
        tone="danger"
        loading={saving}
        onCancel={() => setDeleteConfirm(false)}
        onConfirm={handleDeletePage}
      />

      <TemplatePickerModal
        isOpen={templatePickerOpen}
        templates={templatesList}
        isLoading={templatesLoading}
        hasExistingContent={Boolean(activePage && (activePage.elements || []).length > 0)}
        onClose={() => setTemplatePickerOpen(false)}
        onApplyTemplate={applyTemplateToDesigner}
      />

      {canManageTemplates ? <SaveAsTemplateModal
        isOpen={saveAsTemplateOpen}
        activePage={activePage}
        isSaving={saveTemplateBusy}
        error={saveTemplateError}
        onClose={() => setSaveAsTemplateOpen(false)}
        onSave={handleSaveAsTemplate}
      /> : null}
    </div>
  );
};

export default NewspaperPageDesignerPage;
