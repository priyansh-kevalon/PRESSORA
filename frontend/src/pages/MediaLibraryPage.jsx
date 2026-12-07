import { useCallback, useEffect, useRef, useState } from "react";
import {
  Image as ImageIcon,
  Upload,
  Search,
  RefreshCw,
  Images,
  FileImage,
  CalendarDays,
  User,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import LoadingSpinner from "../components/common/LoadingSpinner.jsx";
import { useOrganization } from "../hooks/useOrganization.js";
import { getMediaAssets, uploadMediaImage } from "../services/mediaService.js";
import env from "../config/env.js";
import { PERMISSIONS, hasRolePermission } from "../utils/permissions.js";

const MAX_FILE_SIZE = 2 * 1024 * 1024;

const formatFileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatDate = (value) => {
  if (!value) return "Unknown date";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const resolveMediaUrl = (url = "") => {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;

  const origin = env.backendOrigin || "";
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
};

const MediaLibraryPage = () => {
  const { activeOrganization, activeRole } = useOrganization();
  const orgId = activeOrganization?.id || "";

  const canView = hasRolePermission(activeRole, PERMISSIONS.MEDIA_VIEW);
  const canUpload = hasRolePermission(activeRole, PERMISSIONS.MEDIA_UPLOAD);

  const fileInputRef = useRef(null);

  const [assets, setAssets] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pages: 1,
    total: 0,
    limit: 24,
  });
  const [filters, setFilters] = useState({
    search: "",
    mimeType: "",
    page: 1,
  });

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState({
    type: "",
    message: "",
  });
  const [previewAsset, setPreviewAsset] = useState(null);

  const loadMedia = useCallback(async () => {
    if (!orgId || !canView) {
      setAssets([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const response = await getMediaAssets({
        ...filters,
        limit: 24,
      });

      setAssets(response?.data?.assets || []);
      setPagination(
        response?.data?.pagination || {
          page: 1,
          pages: 1,
          total: 0,
          limit: 24,
        }
      );
    } catch (error) {
      setFeedback({
        type: "error",
        message: error?.message || "Unable to load media library.",
      });
    } finally {
      setLoading(false);
    }
  }, [orgId, canView, filters]);

  useEffect(() => {
    loadMedia();
  }, [loadMedia]);

  const handleFileSelect = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    event.target.value = "";

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setFeedback({
        type: "error",
        message: "Only PNG, JPG and WEBP images are supported.",
      });
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setFeedback({
        type: "error",
        message: "Image size must not exceed 2 MB.",
      });
      return;
    }

    setUploading(true);
    setFeedback({ type: "", message: "" });

    try {
      const response = await uploadMediaImage(file);

      setFeedback({
        type: "success",
        message: response?.message || "Image uploaded successfully.",
      });

      setFilters((previous) => ({
        ...previous,
        page: 1,
      }));

      if (filters.page === 1) {
        await loadMedia();
      }
    } catch (error) {
      setFeedback({
        type: "error",
        message: error?.message || "Image upload failed.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleRefresh = () => {
    setFeedback({ type: "", message: "" });
    loadMedia();
  };

  if (!orgId) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Select an active organization to access the Media Library.
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-amber-600" />
        <h2 className="mt-3 font-semibold text-[#0B132B]">
          Access Restricted
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          You do not have permission to view the Media Library.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:flex-row lg:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700">
            <Images className="h-3.5 w-3.5" />
            Editorial Assets
          </span>

          <h1 className="mt-2 font-serif text-2xl font-bold text-[#0B132B]">
            Media Library
          </h1>

          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Upload, browse and manage your organization's editorial images
            and visual assets for {activeOrganization?.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || uploading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#0B132B] transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {canUpload && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#132043] disabled:opacity-50"
            >
              {uploading ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {uploading ? "Uploading..." : "Upload Image"}
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFileSelect}
          />
        </div>
      </section>

      {/* Feedback */}
      {feedback.message && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>

          <button
            type="button"
            onClick={() => setFeedback({ type: "", message: "" })}
            className="shrink-0 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Statistics */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Total Media Assets
            </span>
            <Images className="h-5 w-5 text-blue-700" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-[#0B132B]">
            {pagination.total}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Organization library
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Images on This Page
            </span>
            <FileImage className="h-5 w-5 text-emerald-700" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-[#0B132B]">
            {assets.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Current gallery view
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Page Information
            </span>
            <CalendarDays className="h-5 w-5 text-indigo-700" />
          </div>
          <p className="mt-2 font-serif text-3xl font-bold text-[#0B132B]">
            {pagination.pages || 1}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Total gallery pages
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={filters.search}
            onChange={(event) =>
              setFilters((previous) => ({
                ...previous,
                search: event.target.value,
                page: 1,
              }))
            }
            placeholder="Search images by filename, title or caption..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pr-3 pl-9 text-xs focus:border-blue-600 focus:outline-none"
          />
        </div>

        <select
          value={filters.mimeType}
          onChange={(event) =>
            setFilters((previous) => ({
              ...previous,
              mimeType: event.target.value,
              page: 1,
            }))
          }
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs focus:border-blue-600 focus:outline-none"
        >
          <option value="">All Image Formats</option>
          <option value="image/jpeg">JPG / JPEG</option>
          <option value="image/png">PNG</option>
          <option value="image/webp">WEBP</option>
        </select>
      </section>

      {/* Gallery */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#0B132B]">
              Image Collection
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {pagination.total} assets available in this organization
            </p>
          </div>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
            PNG · JPG · WEBP
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : assets.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100">
              <ImageIcon className="h-8 w-8 text-slate-400" />
            </div>

            <h3 className="mt-4 font-serif text-lg font-semibold text-[#0B132B]">
              No media assets found
            </h3>

            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
              Your organization's image collection is empty or no images
              match the selected filters.
            </p>

            {canUpload && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#0B132B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#132043]"
              >
                <Upload className="h-4 w-4" />
                Upload First Image
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {assets.map((asset) => (
              <article
                key={asset._id}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => setPreviewAsset(asset)}
                  className="relative block aspect-[4/3] w-full overflow-hidden bg-slate-100"
                  title="Preview image"
                >
                  <img
                    src={resolveMediaUrl(asset.url)}
                    alt={asset.altText || asset.originalName || "Media asset"}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                  <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-1 text-[10px] font-semibold text-white">
                    {asset.mimeType?.split("/")[1]?.toUpperCase() || "IMAGE"}
                  </span>
                </button>

                <div className="space-y-2 p-3">
                  <h3
                    className="truncate text-xs font-semibold text-[#0B132B]"
                    title={asset.originalName}
                  >
                    {asset.title || asset.originalName}
                  </h3>

                  <p className="truncate text-[11px] text-slate-500">
                    {asset.caption || asset.originalName}
                  </p>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
                    <span>{formatFileSize(asset.size)}</span>
                    <span>{formatDate(asset.createdAt)}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.pages > 1 && (
          <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center">
            <span>
              Page {pagination.page} of {pagination.pages} ({pagination.total}{" "}
              assets)
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() =>
                  setFilters((previous) => ({
                    ...previous,
                    page: Math.max(1, previous.page - 1),
                  }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={pagination.page >= pagination.pages}
                onClick={() =>
                  setFilters((previous) => ({
                    ...previous,
                    page: previous.page + 1,
                  }))
                }
                className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Image Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B]/80 p-4"
          onClick={() => setPreviewAsset(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-[#0B132B]">
                  {previewAsset.title || previewAsset.originalName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {formatFileSize(previewAsset.size)} ·{" "}
                  {previewAsset.mimeType}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex max-h-[65vh] items-center justify-center bg-slate-100 p-4">
              <img
                src={resolveMediaUrl(previewAsset.url)}
                alt={previewAsset.altText || previewAsset.originalName}
                className="max-h-[60vh] max-w-full rounded-lg object-contain"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 p-5 text-xs sm:grid-cols-2">
              <div>
                <span className="text-slate-400">Original Filename</span>
                <p className="mt-1 break-all font-medium text-slate-700">
                  {previewAsset.originalName}
                </p>
              </div>

              <div>
                <span className="text-slate-400">Uploaded</span>
                <p className="mt-1 font-medium text-slate-700">
                  {formatDate(previewAsset.createdAt)}
                </p>
              </div>

              <div>
                <span className="text-slate-400">File Size</span>
                <p className="mt-1 font-medium text-slate-700">
                  {formatFileSize(previewAsset.size)}
                </p>
              </div>

              <div>
                <span className="text-slate-400">Uploaded By</span>
                <p className="mt-1 flex items-center gap-1 font-medium text-slate-700">
                  <User className="h-3 w-3" />
                  {previewAsset.uploadedBy?.fullName || "Unknown"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MediaLibraryPage;
