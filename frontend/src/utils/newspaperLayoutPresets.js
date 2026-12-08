const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round1 = (n) => Math.round(Number(n || 0) * 10) / 10;

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Computes printable bounds (margins) inside a page in 0..100 percentages.
 */
export const getPrintableBounds = (page) => {
  const left = clamp(num(page?.margins?.left, 10), 0, 45);
  const right = clamp(num(page?.margins?.right, 10), 0, 45);
  const top = clamp(num(page?.margins?.top, 10), 0, 45);
  const bottom = clamp(num(page?.margins?.bottom, 10), 0, 45);

  const maxX = Math.max(left + 10, 100 - right);
  const maxY = Math.max(top + 10, 100 - bottom);

  return {
    left: round1(left),
    top: round1(top),
    right: round1(right),
    bottom: round1(bottom),
    width: round1(maxX - left),
    height: round1(maxY - top),
    maxX: round1(maxX),
    maxY: round1(maxY),
  };
};

/**
 * Computes exact column tracks `[ { index, x, width } ]` in percentages
 * honoring page margins, column count, and gutter percentage.
 */
export const getColumnTracks = (page) => {
  const bounds = getPrintableBounds(page);
  const count = clamp(Math.round(num(page?.columns?.count, 4)), 1, 12);
  const rawGap = clamp(num(page?.columns?.gap, 5), 0, 20);
  const maxAllowedGap = count > 1 ? Math.min(rawGap, (bounds.width * 0.5) / (count - 1)) : 0;
  const colWidth =
    count === 1
      ? bounds.width
      : (bounds.width - maxAllowedGap * (count - 1)) / count;

  return Array.from({ length: count }, (_, idx) => ({
    index: idx,
    x: round1(bounds.left + idx * (colWidth + maxAllowedGap)),
    width: round1(colWidth),
    gap: round1(maxAllowedGap),
  }));
};

/**
 * Checks whether two rectangular element positions overlap beyond tolerance.
 */
export const rectsOverlap = (a, b, tolerance = 0.4) => {
  if (!a || !b) return false;
  const ax1 = num(a.x);
  const ay1 = num(a.y);
  const ax2 = ax1 + Math.max(0.1, num(a.width));
  const ay2 = ay1 + Math.max(0.1, num(a.height));

  const bx1 = num(b.x);
  const by1 = num(b.y);
  const bx2 = bx1 + Math.max(0.1, num(b.width));
  const by2 = by1 + Math.max(0.1, num(b.height));

  return (
    ax1 < bx2 - tolerance &&
    ax2 > bx1 + tolerance &&
    ay1 < by2 - tolerance &&
    ay2 > by1 + tolerance
  );
};

/**
 * Returns element IDs involved in collisions. Thin horizontal divider lines
 * (`shapeType === "line"`) and intentional backdrop shapes below content can be
 * treated softly if needed, but content elements (article/image/text) always flag.
 */
export const detectElementOverlaps = (elements = []) => {
  const collidingIds = new Set();
  const pairs = [];

  for (let i = 0; i < elements.length; i += 1) {
    const a = elements[i];
    if (a?.type === "shape" && a?.shape?.shapeType === "line") continue;

    for (let j = i + 1; j < elements.length; j += 1) {
      const b = elements[j];
      if (b?.type === "shape" && b?.shape?.shapeType === "line") continue;

      if (rectsOverlap(a?.position, b?.position, 0.4)) {
        const aId = a._cid || a._id || a.id || `idx-${i}`;
        const bId = b._cid || b._id || b.id || `idx-${j}`;
        collidingIds.add(aId);
        collidingIds.add(bId);
        pairs.push([aId, bId]);
      }
    }
  }

  return { collidingIds, pairs };
};

/**
 * Checks if changing/moving `candidateId` to `candidatePos` overlaps any other
 * non-line element on the page.
 */
export const wouldCollide = (elements = [], candidateId, candidatePos) => {
  for (const other of elements) {
    const otherId = other._cid || other._id || other.id;
    if (otherId === candidateId) continue;
    if (other?.type === "shape" && other?.shape?.shapeType === "line") continue;
    if (rectsOverlap(candidatePos, other?.position, 0.4)) {
      return other;
    }
  }
  return null;
};

/**
 * Finds the first non-overlapping slot `(x, y, width, height)` inside the page's
 * printable margin box when placing a new element.
 */
export const findNextNonOverlappingSlot = (
  existingElements = [],
  preferredSize = { width: 40, height: 28 },
  page = {}
) => {
  const bounds = getPrintableBounds(page);
  const w = round1(clamp(num(preferredSize.width, 40), 8, bounds.width));
  const h = round1(clamp(num(preferredSize.height, 28), 6, bounds.height));

  const tracks = getColumnTracks(page);
  const xCandidates = [
    ...new Set([
      ...tracks.map((t) => clamp(t.x, bounds.left, bounds.maxX - w)),
      bounds.left,
      round1(clamp(bounds.maxX - w, bounds.left, bounds.maxX - w)),
    ]),
  ].sort((a, b) => a - b);

  for (let y = bounds.top; y <= bounds.maxY - h + 0.1; y += 2) {
    const ry = round1(y);
    for (const x of xCandidates) {
      const candidate = { x: round1(x), y: ry, width: w, height: h };
      const collides = existingElements.some(
        (other) =>
          !(other?.type === "shape" && other?.shape?.shapeType === "line") &&
          rectsOverlap(candidate, other?.position, 0.4)
      );
      if (!collides) {
        return candidate;
      }
    }
  }

  // Fallback near bottom edge staggered smoothly inside printable area
  const stagger = (existingElements.length % 5) * 2.5;
  return {
    x: round1(clamp(bounds.left + stagger, bounds.left, bounds.maxX - w)),
    y: round1(clamp(bounds.top + stagger, bounds.top, bounds.maxY - h)),
    width: w,
    height: h,
  };
};

/**
 * Computes aligned or column-snapped position inside page printable bounds.
 */
export const computeAlignedPosition = (elPos, mode, page) => {
  const bounds = getPrintableBounds(page);
  const pos = {
    x: num(elPos?.x, bounds.left),
    y: num(elPos?.y, bounds.top),
    width: clamp(num(elPos?.width, 30), 2, bounds.width),
    height: clamp(num(elPos?.height, 20), 2, bounds.height),
  };

  if (mode === "left") pos.x = bounds.left;
  if (mode === "center-x") pos.x = bounds.left + (bounds.width - pos.width) / 2;
  if (mode === "right") pos.x = bounds.maxX - pos.width;
  if (mode === "full-w") {
    pos.x = bounds.left;
    pos.width = bounds.width;
  }

  if (mode === "top") pos.y = bounds.top;
  if (mode === "center-y") pos.y = bounds.top + (bounds.height - pos.height) / 2;
  if (mode === "bottom") pos.y = bounds.maxY - pos.height;
  if (mode === "full-h") {
    pos.y = bounds.top;
    pos.height = bounds.height;
  }

  return {
    x: round1(clamp(pos.x, 0, 100 - pos.width)),
    y: round1(clamp(pos.y, 0, 100 - pos.height)),
    width: round1(pos.width),
    height: round1(pos.height),
  };
};

/**
 * Snaps element X and Width to span columns `startCol..endCol` (0-based).
 */
export const computeColumnSpanPosition = (elPos, startCol, endCol, page) => {
  const tracks = getColumnTracks(page);
  const s = clamp(Math.min(startCol, endCol), 0, tracks.length - 1);
  const e = clamp(Math.max(startCol, endCol), 0, tracks.length - 1);
  const first = tracks[s];
  const last = tracks[e];
  const x = first.x;
  const width = round1(last.x + last.width - first.x);

  return {
    x,
    y: round1(num(elPos?.y, 10)),
    width: Math.max(4, width),
    height: round1(clamp(num(elPos?.height, 25), 2, 100)),
  };
};

/**
 * Re-spaces all non-line elements cleanly from top to bottom inside their
 * horizontal lanes with a fixed vertical gap (`gapPct`) to clear overlaps.
 */
export const autoArrangeNonOverlapping = (elements = [], page = {}, gapPct = 2) => {
  const bounds = getPrintableBounds(page);
  const sorted = [...elements].sort(
    (a, b) => num(a?.position?.y) - num(b?.position?.y) || num(a?.position?.x) - num(b?.position?.x)
  );
  const placed = [];

  for (const el of sorted) {
    if (el?.type === "shape" && el?.shape?.shapeType === "line") {
      placed.push(el);
      continue;
    }

    const w = clamp(num(el?.position?.width, 30), 2, bounds.width);
    const h = clamp(num(el?.position?.height, 20), 2, bounds.height);
    const x = clamp(num(el?.position?.x, bounds.left), bounds.left, bounds.maxX - w);

    let y = clamp(num(el?.position?.y, bounds.top), bounds.top, bounds.maxY - h);
    let safety = 0;
    while (safety < 60) {
      safety += 1;
      const blocking = placed.find(
        (p) =>
          !(p?.type === "shape" && p?.shape?.shapeType === "line") &&
          rectsOverlap({ x, y, width: w, height: h }, p.position, 0.2)
      );
      if (!blocking) break;
      const nextY = round1(num(blocking.position.y) + num(blocking.position.height) + gapPct);
      if (nextY + h <= bounds.maxY) {
        y = nextY;
      } else {
        // If vertical column full, use first clean slot across the page
        const fallback = findNextNonOverlappingSlot(placed, { width: w, height: h }, page);
        placed.push({ ...el, position: fallback });
        y = null;
        break;
      }
    }

    if (y !== null) {
      placed.push({
        ...el,
        position: { x: round1(x), y: round1(y), width: round1(w), height: round1(h) },
      });
    }
  }

  return placed;
};

/**
 * Reusable Newspaper Layout Presets matching Print/Broadsheet patterns.
 */
export const NEWSPAPER_LAYOUT_PRESETS = Object.freeze([
  {
    id: "single-column",
    name: "Single-Column Feature",
    description: "Clean single editorial column with lead headline, story body, and inset photo",
    columns: { count: 1, gap: 0 },
    slots: [
      {
        type: "text",
        position: { x: 8, y: 8, width: 84, height: 8 },
        text: {
          content: "SPECIAL FEATURE REPORT",
          typography: { fontFamily: "Georgia", fontSize: 20, fontWeight: "bold", color: "#0B132B", textAlign: "left", lineHeight: 1.2 },
        },
      },
      {
        type: "shape",
        position: { x: 8, y: 17, width: 84, height: 1.5 },
        shape: { shapeType: "line", fillColor: "#0B132B", borderColor: "#0B132B", borderWidth: 2 },
      },
      {
        type: "image",
        position: { x: 8, y: 20, width: 84, height: 26 },
        image: { url: "", caption: "Feature photograph", altText: "Feature image", fit: "cover", cropPosition: "center" },
      },
      {
        type: "article",
        position: { x: 8, y: 48, width: 84, height: 42 },
      },
    ],
  },
  {
    id: "two-column",
    name: "Two-Column Broadsheet",
    description: "Balanced two-column front page for primary and secondary approved articles",
    columns: { count: 2, gap: 4 },
    slots: [
      {
        type: "article",
        position: { x: 8, y: 8, width: 40, height: 50 },
      },
      {
        type: "article",
        position: { x: 52, y: 8, width: 40, height: 50 },
      },
      {
        type: "image",
        position: { x: 8, y: 61, width: 40, height: 28 },
        image: { url: "", caption: "Column photo", altText: "Edition image", fit: "cover", cropPosition: "center" },
      },
      {
        type: "text",
        position: { x: 52, y: 61, width: 40, height: 28 },
        text: {
          content: "EDITORIAL BRIEFS\nAdd key highlights or desk notes for this page.",
          typography: { fontFamily: "Arial", fontSize: 13, fontWeight: "normal", color: "#111827", textAlign: "left", lineHeight: 1.45 },
        },
      },
    ],
  },
  {
    id: "three-column",
    name: "Three-Column Daily",
    description: "Classic 3-column daily news grid supporting three simultaneous stories",
    columns: { count: 3, gap: 3 },
    slots: [
      {
        type: "text",
        position: { x: 8, y: 7, width: 84, height: 7 },
        text: {
          content: "TOP NATIONAL HEADLINES",
          typography: { fontFamily: "Georgia", fontSize: 18, fontWeight: "bold", color: "#0B132B", textAlign: "center", lineHeight: 1.2 },
        },
      },
      {
        type: "article",
        position: { x: 8, y: 16, width: 26, height: 72 },
      },
      {
        type: "article",
        position: { x: 37, y: 16, width: 26, height: 72 },
      },
      {
        type: "article",
        position: { x: 66, y: 16, width: 26, height: 72 },
      },
    ],
  },
  {
    id: "mixed-editorial",
    name: "Mixed Editorial Grid",
    description: "Wide lead showcase on top paired with three-column analysis stories below",
    columns: { count: 3, gap: 3 },
    slots: [
      {
        type: "article",
        position: { x: 8, y: 8, width: 55, height: 38 },
      },
      {
        type: "image",
        position: { x: 66, y: 8, width: 26, height: 38 },
        image: { url: "", caption: "Lead visual", altText: "Lead visual", fit: "cover", cropPosition: "center" },
      },
      {
        type: "shape",
        position: { x: 8, y: 48, width: 84, height: 1.5 },
        shape: { shapeType: "line", fillColor: "#CBD5E1", borderColor: "#0B132B", borderWidth: 1.5 },
      },
      {
        type: "article",
        position: { x: 8, y: 52, width: 26, height: 38 },
      },
      {
        type: "article",
        position: { x: 37, y: 52, width: 26, height: 38 },
      },
      {
        type: "text",
        position: { x: 66, y: 52, width: 26, height: 38 },
        text: {
          content: "DESK ANALYSIS & NOTES\nAdd editorial commentary or sidebar quotes.",
          typography: { fontFamily: "Georgia", fontSize: 13, fontWeight: "normal", color: "#111827", textAlign: "left", lineHeight: 1.45 },
        },
      },
    ],
  },
]);

const DEFAULT_TYPO = {
  fontFamily: "Arial",
  fontSize: 16,
  fontWeight: "normal",
  color: "#111827",
  textAlign: "left",
  lineHeight: 1.4,
};

const makeCid = () =>
  `el_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

/**
 * Applies a layout preset to an active page WITHOUT losing any placed article IDs
 * or uploaded/linked images. Overflow articles/images beyond the preset's native slots
 * are placed automatically into clean non-overlapping positions below.
 */
export const applyLayoutPreset = (page, presetId) => {
  const preset = NEWSPAPER_LAYOUT_PRESETS.find((p) => p.id === presetId);
  if (!preset || !page) return page;

  const currentElements = [...(page.elements || [])].sort(
    (a, b) => num(a.zIndex) - num(b.zIndex)
  );
  const preservedArticles = currentElements
    .filter((el) => el.type === "article" && el.article)
    .map((el) => el.article);
  const preservedImages = currentElements
    .filter((el) => el.type === "image" && el.image?.url)
    .map((el) => ({ ...el.image }));

  let artIdx = 0;
  let imgIdx = 0;

  const builtElements = preset.slots.map((slot, index) => {
    const base = {
      _cid: makeCid(),
      type: slot.type,
      position: { ...slot.position },
      zIndex: index + 1,
      article: null,
      image: {
        url: "",
        caption: "",
        altText: "",
        fit: "cover",
        cropPosition: "center",
        ...(slot.image || {}),
      },
      text: {
        content: slot.text?.content || "",
        typography: { ...DEFAULT_TYPO, ...(slot.text?.typography || {}) },
      },
      shape: {
        shapeType: "rectangle",
        fillColor: "#E5E7EB",
        borderColor: "#111827",
        borderWidth: 1,
        ...(slot.shape || {}),
      },
      typography: { ...DEFAULT_TYPO, ...(slot.text?.typography || {}) },
    };

    if (slot.type === "article" && artIdx < preservedArticles.length) {
      base.article = preservedArticles[artIdx];
      artIdx += 1;
    }

    if (slot.type === "image" && imgIdx < preservedImages.length) {
      base.image = { ...base.image, ...preservedImages[imgIdx] };
      imgIdx += 1;
    }

    return base;
  });

  const updatedPagePreview = {
    ...page,
    columns: { ...preset.columns },
  };

  // Preserve any extra placed articles beyond the preset's built-in article slots
  while (artIdx < preservedArticles.length) {
    const slotPos = findNextNonOverlappingSlot(
      builtElements,
      { width: 42, height: 32 },
      updatedPagePreview
    );
    builtElements.push({
      _cid: makeCid(),
      type: "article",
      position: slotPos,
      zIndex: builtElements.length + 1,
      article: preservedArticles[artIdx],
      image: { url: "", caption: "", altText: "", fit: "cover", cropPosition: "center" },
      text: { content: "", typography: { ...DEFAULT_TYPO } },
      shape: { shapeType: "rectangle", fillColor: "#E5E7EB", borderColor: "#111827", borderWidth: 1 },
      typography: { ...DEFAULT_TYPO },
    });
    artIdx += 1;
  }

  // Preserve any extra placed images beyond the preset's built-in image slots
  while (imgIdx < preservedImages.length) {
    const slotPos = findNextNonOverlappingSlot(
      builtElements,
      { width: 35, height: 24 },
      updatedPagePreview
    );
    builtElements.push({
      _cid: makeCid(),
      type: "image",
      position: slotPos,
      zIndex: builtElements.length + 1,
      article: null,
      image: { fit: "cover", cropPosition: "center", ...preservedImages[imgIdx] },
      text: { content: "", typography: { ...DEFAULT_TYPO } },
      shape: { shapeType: "rectangle", fillColor: "#E5E7EB", borderColor: "#111827", borderWidth: 1 },
      typography: { ...DEFAULT_TYPO },
    });
    imgIdx += 1;
  }

  return {
    ...page,
    columns: { ...preset.columns },
    elements: builtElements,
  };
};
