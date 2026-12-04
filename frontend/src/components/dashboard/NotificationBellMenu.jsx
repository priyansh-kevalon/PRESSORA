import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/notificationService.js";
import { resolveNotificationTargetUrl } from "../../utils/articleWorkflowHelpers.js";

const NotificationBellMenu = ({
  organizationId = "",
  onMenuOpenChange,
  forceOpen = null,
}) => {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const fetchSeqRef = useRef(0);

  const [internalOpen, setInternalOpen] = useState(false);
  const open = forceOpen !== null ? forceOpen : internalOpen;

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState("");

  const setOpenState = useCallback(
    (next) => {
      if (forceOpen === null) {
        setInternalOpen(next);
      }
      if (onMenuOpenChange) {
        onMenuOpenChange(next);
      }
    },
    [forceOpen, onMenuOpenChange]
  );

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    const seq = ++fetchSeqRef.current;
    if (!organizationId) {
      setNotifications([]);
      setUnreadCount(0);
      setError("");
      setLoading(false);
      return;
    }

    if (!silent) {
      setLoading(true);
    }
    setError("");
    try {
      const res = await fetchNotifications({ limit: 15 });
      if (seq !== fetchSeqRef.current) return;
      const list = res?.data?.notifications || [];
      const count =
        typeof res?.data?.unreadCount === "number"
          ? res.data.unreadCount
          : list.filter((n) => !n.isRead).length;
      setNotifications(list);
      setUnreadCount(count);
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      if (!silent) {
        setError(err.message || "Unable to load notifications.");
      }
    } finally {
      if (seq === fetchSeqRef.current && !silent) {
        setLoading(false);
      }
    }
  }, [organizationId]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!organizationId) return undefined;
    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        loadNotifications({ silent: true });
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [loadNotifications, organizationId]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpenState(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [setOpenState]);

  const handleToggle = () => {
    const next = !open;
    setOpenState(next);
    if (next) {
      loadNotifications();
    }
  };

  const handleMarkSingleRead = async (notification, event) => {
    if (event) event.stopPropagation();
    if (!notification?.id || notification.isRead || markingId) return;

    setMarkingId(notification.id);
    setError("");
    try {
      await markNotificationRead(notification.id);
      fetchSeqRef.current += 1;
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id
            ? { ...item, isRead: true, readAt: new Date().toISOString() }
            : item
        )
      );
      setUnreadCount((prev) => Math.max(prev - 1, 0));
    } catch (err) {
      setError(err.message || "Unable to mark notification as read.");
    } finally {
      setMarkingId("");
    }
  };

  const handleNotificationClick = async (notification) => {
    if (!notification) return;
    if (!notification.isRead && !markingId) {
      try {
        await markNotificationRead(notification.id);
        fetchSeqRef.current += 1;
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notification.id
              ? { ...item, isRead: true, readAt: new Date().toISOString() }
              : item
          )
        );
        setUnreadCount((prev) => Math.max(prev - 1, 0));
      } catch {
        // Still allow navigation even if background mark-read fails
      }
    }
    setOpenState(false);
    navigate(resolveNotificationTargetUrl(notification));
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    setError("");
    try {
      await markAllNotificationsRead();
      fetchSeqRef.current += 1;
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((item) => ({
          ...item,
          isRead: true,
          readAt: item.readAt || nowIso,
        }))
      );
      setUnreadCount(0);
    } catch (err) {
      setError(err.message || "Unable to mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        aria-expanded={open}
        className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-[#0B132B]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1.5 -right-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-blue-600 px-1 py-0.25 text-[10px] font-bold text-white shadow-xs"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Editorial notifications"
          className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <p className="text-xs font-semibold text-[#0B132B]">
                Editorial Notifications
              </p>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0
                  ? `${unreadCount} unread alert${unreadCount === 1 ? "" : "s"}`
                  : "All caught up"}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadNotifications}
                disabled={loading}
                aria-label="Refresh notifications"
                className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-[#0B132B] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
                >
                  {markingAll ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <CheckCheck className="h-3 w-3" />
                  )}
                  <span>Mark all read</span>
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </span>
              <button
                type="button"
                onClick={loadNotifications}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {loading && notifications.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
              <span>Loading notifications...</span>
            </div>
          ) : notifications.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No notifications for this organization yet.
            </p>
          ) : (
            <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-lg px-2 py-2.5 transition ${
                    item.isRead ? "bg-white hover:bg-slate-50" : "bg-blue-50/50 hover:bg-blue-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(item)}
                      className="flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {!item.isRead && (
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full bg-blue-600"
                          />
                        )}
                        <p className="text-xs font-semibold text-[#0B132B]">
                          {item.title}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {item.actor?.fullName ? `${item.actor.fullName} · ` : ""}
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString()
                          : ""}
                      </p>
                    </button>

                    {!item.isRead && (
                      <button
                        type="button"
                        disabled={markingId === item.id}
                        onClick={(e) => handleMarkSingleRead(item, e)}
                        className="shrink-0 rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                      >
                        {markingId === item.id ? "..." : "Mark read"}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBellMenu;
