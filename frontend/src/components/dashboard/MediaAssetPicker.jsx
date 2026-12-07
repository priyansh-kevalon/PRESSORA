import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { getMediaAssets } from "../../services/mediaService.js";
import env from "../../config/env.js";

const resolveMediaUrl = (url = "") => {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;

  const origin = env.backendOrigin || "";
  return `${origin}${url.startsWith("/") ? url : `/${url}`}`;
};

export default function MediaAssetPicker({ onSelect, onClose }) {
  const [assets, setAssets] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    const loadAssets = async () => {
      setLoading(true);
      setError("");

      try {
        const response = await getMediaAssets({
          page,
          limit: 12,
          search,
          mimeType: "image",
        });

        if (!active) return;

        const data = response?.data || {};
        setAssets(Array.isArray(data.assets) ? data.assets : []);
        setTotalPages(Math.max(1, data.pagination?.pages || data.pagination?.totalPages || 1));
      } catch (err) {
        if (!active) return;

        setAssets([]);
        setError(
          err?.response?.data?.message ||
            "Unable to load media assets. Please try again."
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    loadAssets();

    return () => {
      active = false;
    };
  }, [page, search, reloadKey]);

  const handleSelect = (asset) => {
    if (!asset?.url) {
      setError("This image does not have a valid URL.");
      return;
    }

    onSelect?.({
      url: asset.url,
      caption: asset.caption || asset.title || "",
      altText: asset.altText || asset.originalName || "",
    });

    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Choose from Media Library
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Select an image from your organization's media assets.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close media picker"
          >
            <X size={20} />
          </button>
        </div>

        <div className="border-b border-slate-200 p-4">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search images..."
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="min-h-[260px] flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex min-h-[240px] items-center justify-center gap-3 text-slate-500">
              <Loader2 size={22} className="animate-spin" />
              Loading media assets...
            </div>
          ) : error ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                type="button"
                onClick={() => setReloadKey((current) => current + 1)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Retry
              </button>
            </div>
          ) : assets.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
              <ImageIcon size={42} className="mb-3 text-slate-300" />
              <p className="font-medium text-slate-700">No images found</p>
              <p className="mt-1 text-sm text-slate-500">
                Upload images to the Media Library first.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {assets.map((asset) => (
                <button
                  key={asset._id || asset.id || asset.url}
                  type="button"
                  onClick={() => handleSelect(asset)}
                  className="group overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-blue-500 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <div className="aspect-square overflow-hidden bg-slate-100">
                    <img
                      src={resolveMediaUrl(asset.url)}
                      alt={asset.altText || asset.originalName || "Media image"}
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                    />
                  </div>

                  <div className="p-2.5">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {asset.title || asset.originalName || "Untitled image"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {asset.size
                        ? `${(asset.size / 1024).toFixed(0)} KB`
                        : "Image"}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3">
          <p className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              className="rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
