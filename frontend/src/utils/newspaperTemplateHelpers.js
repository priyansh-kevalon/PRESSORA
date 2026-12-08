export const TEMPLATE_CATEGORIES = [
  "General News",
  "Editorial",
  "Front Page",
  "Business",
  "Sports",
  "Technology",
  "Magazine",
  "Minimal",
  "Custom",
];

export const TEMPLATE_PAGE_SIZES = ["A3", "A4", "LETTER", "CUSTOM"];
export const TEMPLATE_ORIENTATIONS = ["portrait", "landscape"];

export const buildEmptyTemplateDraft = () => ({
  name: "",
  description: "",
  category: "Custom",
  pageSize: "A4",
  orientation: "portrait",
  customDimensions: { widthMm: 210, heightMm: 297 },
  margins: { top: 15, right: 15, bottom: 15, left: 15 },
  columns: { count: 3, gap: 6 },
  masthead: {
    enabled: false,
    title: "",
    tagline: "",
    showDivider: true,
  },
  header: {
    enabled: true,
    title: "SECTION HEADER",
    subtitle: "",
    showDate: true,
  },
  footer: {
    enabled: true,
    leftText: "Pressora Print Newsroom",
    showPageNumber: true,
  },
  elements: [
    {
      zoneId: "zone-article-1",
      zoneLabel: "Lead Article Zone",
      type: "article",
      position: { x: 2, y: 4, width: 60, height: 48 },
      zIndex: 2,
      typography: {
        fontFamily: "Georgia, serif",
        fontSize: 15,
        fontWeight: "bold",
        color: "#0f172a",
        alignment: "left",
        lineHeight: 1.4,
      },
    },
    {
      zoneId: "zone-image-1",
      zoneLabel: "Featured Photo Zone",
      type: "image",
      position: { x: 64, y: 4, width: 34, height: 48 },
      zIndex: 2,
      image: {
        url: "",
        caption: "Featured editorial photo",
        altText: "Featured editorial image",
        fit: "cover",
        cropPosition: "center",
      },
    },
    {
      zoneId: "zone-article-2",
      zoneLabel: "Secondary Story Zone",
      type: "article",
      position: { x: 2, y: 55, width: 96, height: 41 },
      zIndex: 2,
      typography: {
        fontFamily: "Georgia, serif",
        fontSize: 13,
        fontWeight: "normal",
        color: "#111827",
        alignment: "left",
        lineHeight: 1.45,
      },
    },
  ],
});

const normalizeTemplateFontWeight = (fw) => {
  if (fw === "bold" || fw === "700" || fw === "800") return "bold";
  if (fw === "semibold" || fw === "600") return "semibold";
  if (fw === "medium" || fw === "500") return "medium";
  return "normal";
};

/**
 * Strips live article bindings and normalizes a designer page into a reusable template payload.
 */
export const buildTemplatePayloadFromPage = ({
  page,
  name,
  description = "",
  category = "Custom",
  includeHeaderFooter = true,
}) => {
  const counts = { article: 0, image: 0, text: 0, shape: 0 };
  const labelPrefix = {
    article: "Article Zone",
    image: "Image Zone",
    text: "Text Block",
    shape: "Shape / Rule",
  };

  const elements = (page?.elements || []).map((el, idx) => {
    const t = el?.type || "article";
    counts[t] = (counts[t] || 0) + 1;
    const typo = el?.typography
      ? {
          ...el.typography,
          fontWeight: normalizeTemplateFontWeight(el.typography.fontWeight),
          alignment: el.typography.alignment || el.typography.textAlign || "left",
        }
      : {
          fontFamily: "Georgia, serif",
          fontSize: 14,
          fontWeight: "normal",
          color: "#111827",
          alignment: "left",
          lineHeight: 1.4,
        };

    const base = {
      zoneId: el?.zoneId || `zone-${t}-${counts[t]}-${idx + 1}`,
      zoneLabel: el?.zoneLabel || `${labelPrefix[t] || "Zone"} ${counts[t]}`,
      type: t,
      position: {
        x: Number(el?.position?.x ?? 0),
        y: Number(el?.position?.y ?? 0),
        width: Number(el?.position?.width ?? 30),
        height: Number(el?.position?.height ?? 25),
      },
      zIndex: Number(el?.zIndex ?? idx + 1),
      article: null,
      typography: typo,
    };

    if (t === "image") {
      base.image = {
        url: "",
        caption: el?.image?.caption || "",
        altText: el?.image?.altText || "Template image zone",
        fit: el?.image?.fit || "cover",
        cropPosition: el?.image?.cropPosition || "center",
      };
    }

    if (t === "text") {
      base.text = {
        content: el?.text?.content || "",
        typography: el?.text?.typography
          ? {
              ...el.text.typography,
              fontWeight: normalizeTemplateFontWeight(el.text.typography.fontWeight),
              alignment: el.text.typography.alignment || el.text.typography.textAlign || "left",
            }
          : { ...typo },
      };
    }

    if (t === "shape") {
      base.shape = {
        shapeType: el?.shape?.shapeType || "rectangle",
        fillColor: el?.shape?.fillColor || "transparent",
        borderColor: el?.shape?.borderColor || "#cbd5e1",
        borderWidth: Number(el?.shape?.borderWidth ?? 1),
      };
    }

    return base;
  });

  return {
    name: String(name || "").trim(),
    description: String(description || "").trim(),
    category: TEMPLATE_CATEGORIES.includes(category) ? category : "Custom",
    pageSize: page?.pageSize || "A4",
    orientation: page?.orientation || "portrait",
    customDimensions:
      page?.pageSize === "CUSTOM"
        ? {
            widthMm: Number(page?.customDimensions?.widthMm ?? page?.customDimensions?.width ?? 210),
            heightMm: Number(page?.customDimensions?.heightMm ?? page?.customDimensions?.height ?? 297),
          }
        : undefined,
    margins: page?.margins
      ? {
          top: Number(page.margins.top ?? 15),
          right: Number(page.margins.right ?? 15),
          bottom: Number(page.margins.bottom ?? 15),
          left: Number(page.margins.left ?? 15),
        }
      : { top: 15, right: 15, bottom: 15, left: 15 },
    columns: page?.columns
      ? {
          count: Number(page.columns.count ?? 3),
          gap: Number(page.columns.gap ?? 6),
        }
      : { count: 3, gap: 6 },
    masthead: includeHeaderFooter && page?.masthead ? { ...page.masthead } : { enabled: false, title: "", tagline: "", showDivider: true },
    header: includeHeaderFooter && page?.header ? { ...page.header } : { enabled: false, title: "", subtitle: "", showDate: true },
    footer: includeHeaderFooter && page?.footer ? { ...page.footer } : { enabled: false, leftText: "", showPageNumber: true },
    elements,
  };
};

/**
 * Applies a NewspaperTemplate to a page layout object.
 * - mode="replace": overwrites page geometry and zones completely.
 * - mode="preserve": applies template geometry/zones while migrating existing placed articles
 *   and populated images into corresponding template zones so no placed newsroom work is lost.
 */
export const applyTemplateToPageData = ({ template, existingPage = {}, mode = "replace" }) => {
  if (!template) {
    throw new Error("Template is required to apply layout.");
  }

  const placedArticles = (existingPage.elements || []).filter(
    (el) => el.type === "article" && el.article
  );
  const placedImages = (existingPage.elements || []).filter(
    (el) => el.type === "image" && el.image?.url
  );

  let articleCursor = 0;
  let imageCursor = 0;

  const clonedZones = (template.elements || []).map((zone, idx) => {
    const next = {
      type: zone.type,
      position: {
        x: Number(zone.position?.x ?? 0),
        y: Number(zone.position?.y ?? 0),
        width: Number(zone.position?.width ?? 30),
        height: Number(zone.position?.height ?? 25),
      },
      zIndex: Number(zone.zIndex ?? idx + 1),
      typography: zone.typography
        ? { ...zone.typography }
        : {
            fontFamily: "Georgia, serif",
            fontSize: 14,
            fontWeight: "normal",
            color: "#111827",
            alignment: "left",
            lineHeight: 1.4,
          },
    };

    if (zone.type === "article") {
      if (mode === "preserve" && articleCursor < placedArticles.length) {
        const existingArt = placedArticles[articleCursor];
        articleCursor += 1;
        next.article = existingArt.article;
      } else {
        next.article = null;
      }
    }

    if (zone.type === "image") {
      if (mode === "preserve" && imageCursor < placedImages.length) {
        const existingImg = placedImages[imageCursor];
        imageCursor += 1;
        next.image = {
          url: existingImg.image.url,
          caption: existingImg.image.caption || zone.image?.caption || "",
          altText: existingImg.image.altText || zone.image?.altText || "",
          fit: zone.image?.fit || existingImg.image.fit || "cover",
          cropPosition: zone.image?.cropPosition || existingImg.image.cropPosition || "center",
        };
      } else {
        next.image = {
          url: zone.image?.url || "",
          caption: zone.image?.caption || "",
          altText: zone.image?.altText || "",
          fit: zone.image?.fit || "cover",
          cropPosition: zone.image?.cropPosition || "center",
        };
      }
    }

    if (zone.type === "text") {
      next.text = {
        content: zone.text?.content || "",
        typography: zone.text?.typography
          ? { ...zone.text.typography }
          : { ...next.typography },
      };
    }

    if (zone.type === "shape") {
      next.shape = {
        shapeType: zone.shape?.shapeType || "rectangle",
        fillColor: zone.shape?.fillColor || "transparent",
        borderColor: zone.shape?.borderColor || "#cbd5e1",
        borderWidth: Number(zone.shape?.borderWidth ?? 1),
      };
    }

    return next;
  });

  // Preserve any extra placed articles or images beyond the template's zone count
  if (mode === "preserve") {
    while (articleCursor < placedArticles.length) {
      const leftover = placedArticles[articleCursor];
      clonedZones.push({
        ...leftover,
        position: { ...leftover.position },
        typography: leftover.typography ? { ...leftover.typography } : undefined,
        zIndex: clonedZones.length + 1,
      });
      articleCursor += 1;
    }

    while (imageCursor < placedImages.length) {
      const leftover = placedImages[imageCursor];
      clonedZones.push({
        ...leftover,
        position: { ...leftover.position },
        image: { ...leftover.image },
        zIndex: clonedZones.length + 1,
      });
      imageCursor += 1;
    }
  }

  return {
    ...existingPage,
    templateId: template._id || null,
    pageSize: template.pageSize || existingPage.pageSize || "A4",
    orientation: template.orientation || existingPage.orientation || "portrait",
    customDimensions:
      template.pageSize === "CUSTOM"
        ? {
            width: Number(
              template.customDimensions?.widthMm ?? template.customDimensions?.width ?? 210
            ),
            height: Number(
              template.customDimensions?.heightMm ?? template.customDimensions?.height ?? 297
            ),
            unit: "mm",
          }
        : existingPage.customDimensions,
    margins: template.margins
      ? { ...template.margins }
      : existingPage.margins || { top: 15, right: 15, bottom: 15, left: 15 },
    columns: template.columns
      ? { ...template.columns }
      : existingPage.columns || { count: 3, gap: 6 },
    masthead: template.masthead
      ? { ...template.masthead }
      : { enabled: false, title: "", tagline: "", showDivider: true },
    header: template.header
      ? { ...template.header }
      : { enabled: false, title: "", subtitle: "", showDate: true },
    footer: template.footer
      ? { ...template.footer }
      : { enabled: false, leftText: "", showPageNumber: true },
    elements: clonedZones,
  };
};

export const getTemplateAspectRatio = (template = {}) => {
  const dims = {
    A3: { width: 297, height: 420 },
    A4: { width: 210, height: 297 },
    LETTER: { width: 215.9, height: 279.4 },
    CUSTOM: {
      width: Number(template?.customDimensions?.widthMm || 210),
      height: Number(template?.customDimensions?.heightMm || 297),
    },
  };
  const base = dims[template?.pageSize] || dims.A4;
  return template?.orientation === "landscape"
    ? `${base.height} / ${base.width}`
    : `${base.width} / ${base.height}`;
};

export const getTemplateZoneSummary = (template = {}) => {
  const counts = { article: 0, image: 0, text: 0, shape: 0 };
  for (const el of template?.elements || []) {
    if (counts[el.type] !== undefined) {
      counts[el.type] += 1;
    }
  }
  return counts;
};
