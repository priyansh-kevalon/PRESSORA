import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, BadgeCheck, CalendarDays, Megaphone } from "lucide-react";
import LoadingSpinner from "../common/LoadingSpinner.jsx";
import { useOrganization } from "../../hooks/useOrganization.js";
import {
  createAdvertisingCampaign,
  createAdvertisingInventory,
  fetchAdvertisingDashboard,
  updateAdvertisingCampaignStatus,
  updateAdvertisingInventory,
} from "../../services/advertisingService.js";
import { fetchNewspapers } from "../../services/newspaperService.js";

const EMPTY_INVENTORY = {
  newspaperId: "",
  placement: "inside_page",
  label: "",
  startsOn: "",
  endsOn: "",
  capacity: "1",
};

const EMPTY_CAMPAIGN = {
  inventoryId: "",
  advertiserName: "",
  title: "",
  summary: "",
  startsOn: "",
  endsOn: "",
  slots: "1",
};

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString() : "—";

export default function AdvertisingManagerWorkspace() {
  const { activeOrganization } = useOrganization();
  const [inventory, setInventory] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [summary, setSummary] = useState({});
  const [publications, setPublications] = useState([]);
  const [inventoryForm, setInventoryForm] = useState(EMPTY_INVENTORY);
  const [campaignForm, setCampaignForm] = useState(EMPTY_CAMPAIGN);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dashboardResponse, publicationResponse] = await Promise.all([
        fetchAdvertisingDashboard(),
        fetchNewspapers({ limit: 100 }),
      ]);
      const dashboard = dashboardResponse?.data || {};
      setInventory(dashboard.inventory || []);
      setCampaigns(dashboard.campaigns || []);
      setSummary(dashboard.summary || {});
      setPublications(publicationResponse?.data?.newspapers || []);
    } catch (requestError) {
      setError(
        requestError?.message || "Unable to load the advertising workspace."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeOrganization?.id) reload();
  }, [activeOrganization?.id, reload]);

  const availableInventory = useMemo(
    () => inventory.filter((item) => item.isActive),
    [inventory]
  );

  const submitInventory = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await createAdvertisingInventory({
        ...inventoryForm,
        capacity: Number(inventoryForm.capacity),
      });
      setInventoryForm(EMPTY_INVENTORY);
      setNotice("Advertising inventory was created.");
      await reload();
    } catch (requestError) {
      setError(requestError?.message || "Unable to create inventory.");
    } finally {
      setSaving(false);
    }
  };

  const submitCampaign = async (event) => {
    event.preventDefault();
    if (!campaignForm.inventoryId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await createAdvertisingCampaign(campaignForm.inventoryId, {
        ...campaignForm,
        slots: Number(campaignForm.slots),
      });
      setCampaignForm(EMPTY_CAMPAIGN);
      setNotice("Campaign booked and inventory reserved.");
      await reload();
    } catch (requestError) {
      setError(requestError?.message || "Unable to book campaign.");
    } finally {
      setSaving(false);
    }
  };

  const changeCampaignStatus = async (campaign, status) => {
    setError("");
    setNotice("");
    try {
      await updateAdvertisingCampaignStatus(
        campaign.inventoryId,
        campaign._id,
        status,
        campaign.version || 0
      );
      setNotice(`Campaign marked ${status}.`);
      await reload();
    } catch (requestError) {
      setError(requestError?.message || "Unable to update campaign.");
    }
  };

  const toggleInventory = async (item) => {
    setError("");
    try {
      await updateAdvertisingInventory(item._id, { isActive: !item.isActive });
      await reload();
    } catch (requestError) {
      setError(requestError?.message || "Unable to update inventory.");
    }
  };

  if (!activeOrganization?.id) {
    return <p className="rounded-xl border bg-white p-5 text-sm text-slate-600">Select an organization to access advertising.</p>;
  }
  if (loading) return <LoadingSpinner label="Loading advertising workspace..." />;

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Advertising Manager</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Campaigns and placement inventory</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Manage organization publications, placement windows, bookings, and delivery status. Impression/click tracking is not available in the current platform, so summaries report bookings and inventory utilization only.
        </p>
        {error ? <div role="alert" className="mt-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div> : null}
        {notice ? <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Inventory items", summary.inventoryItems || 0],
          ["Campaigns", summary.campaigns || 0],
          ["Active bookings", summary.activeCampaigns || 0],
          ["Reserved slots", summary.reservedSlots || 0],
          ["Total slot capacity", summary.totalCapacity || 0],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-white p-4">
            <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <form onSubmit={submitInventory} className="space-y-3 rounded-2xl border bg-white p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><CalendarDays className="h-4 w-4" />Create inventory window</h2>
          <select required aria-label="Publication" value={inventoryForm.newspaperId} onChange={(e) => setInventoryForm({ ...inventoryForm, newspaperId: e.target.value })} className="w-full rounded-lg border p-2 text-sm">
            <option value="">Select publication</option>
            {publications.map((paper) => <option key={paper.id || paper._id} value={paper.id || paper._id}>{paper.name}</option>)}
          </select>
          <div className="grid gap-3 sm:grid-cols-2">
            <select aria-label="Placement" value={inventoryForm.placement} onChange={(e) => setInventoryForm({ ...inventoryForm, placement: e.target.value })} className="rounded-lg border p-2 text-sm">
              {["front_page", "inside_page", "back_page", "classified", "digital"].map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}
            </select>
            <input required minLength={2} maxLength={100} aria-label="Inventory label" placeholder="Placement/window label" value={inventoryForm.label} onChange={(e) => setInventoryForm({ ...inventoryForm, label: e.target.value })} className="rounded-lg border p-2 text-sm" />
            <input required type="date" aria-label="Inventory starts on" value={inventoryForm.startsOn} onChange={(e) => setInventoryForm({ ...inventoryForm, startsOn: e.target.value })} className="rounded-lg border p-2 text-sm" />
            <input required type="date" aria-label="Inventory ends on" value={inventoryForm.endsOn} onChange={(e) => setInventoryForm({ ...inventoryForm, endsOn: e.target.value })} className="rounded-lg border p-2 text-sm" />
            <input required type="number" min="1" max="1000" aria-label="Slot capacity" value={inventoryForm.capacity} onChange={(e) => setInventoryForm({ ...inventoryForm, capacity: e.target.value })} className="rounded-lg border p-2 text-sm" />
          </div>
          <button disabled={saving} className="rounded-lg bg-[#0B132B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Add inventory"}</button>
        </form>

        <form onSubmit={submitCampaign} className="space-y-3 rounded-2xl border bg-white p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Megaphone className="h-4 w-4" />Create and book campaign</h2>
          <select required aria-label="Inventory item" value={campaignForm.inventoryId} onChange={(e) => setCampaignForm({ ...campaignForm, inventoryId: e.target.value })} className="w-full rounded-lg border p-2 text-sm">
            <option value="">Select available inventory</option>
            {availableInventory.map((item) => <option key={item._id} value={item._id}>{item.newspaper?.name} · {item.placement} · {item.label} ({item.capacity - item.reservedSlots} slots left)</option>)}
          </select>
          <input required minLength={2} maxLength={120} aria-label="Advertiser" placeholder="Advertiser" value={campaignForm.advertiserName} onChange={(e) => setCampaignForm({ ...campaignForm, advertiserName: e.target.value })} className="w-full rounded-lg border p-2 text-sm" />
          <input required minLength={3} maxLength={140} aria-label="Campaign title" placeholder="Campaign title" value={campaignForm.title} onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })} className="w-full rounded-lg border p-2 text-sm" />
          <textarea maxLength={1000} aria-label="Campaign summary" placeholder="Campaign notes" value={campaignForm.summary} onChange={(e) => setCampaignForm({ ...campaignForm, summary: e.target.value })} className="w-full rounded-lg border p-2 text-sm" rows={2} />
          <div className="grid gap-3 sm:grid-cols-3">
            <input required type="date" aria-label="Campaign starts on" value={campaignForm.startsOn} onChange={(e) => setCampaignForm({ ...campaignForm, startsOn: e.target.value })} className="rounded-lg border p-2 text-sm" />
            <input required type="date" aria-label="Campaign ends on" value={campaignForm.endsOn} onChange={(e) => setCampaignForm({ ...campaignForm, endsOn: e.target.value })} className="rounded-lg border p-2 text-sm" />
            <input required type="number" min="1" max="1000" aria-label="Booked slots" value={campaignForm.slots} onChange={(e) => setCampaignForm({ ...campaignForm, slots: e.target.value })} className="rounded-lg border p-2 text-sm" />
          </div>
          <button disabled={saving || !availableInventory.length} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Booking..." : "Book campaign"}</button>
        </form>
      </div>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-semibold text-slate-900">Placement inventory</h2>
        {inventory.length ? <div className="mt-4 divide-y">{inventory.map((item) => <div key={item._id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
          <div><p className="font-medium text-slate-900">{item.newspaper?.name} · {item.label}</p><p className="text-xs text-slate-500">{item.placement} · {formatDate(item.startsOn)} – {formatDate(item.endsOn)} · {item.reservedSlots}/{item.capacity} reserved</p></div>
          <button type="button" onClick={() => toggleInventory(item)} disabled={item.reservedSlots > 0 && item.isActive} className="rounded-md border px-3 py-1.5 text-xs font-semibold disabled:opacity-40">{item.isActive ? "Deactivate" : "Activate"}</button>
        </div>)}</div> : <p className="mt-3 text-sm text-slate-500">No inventory windows have been configured.</p>}
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900"><BadgeCheck className="h-4 w-4" />Campaign booking and delivery summary</h2>
        {campaigns.length ? <div className="mt-4 divide-y">{campaigns.map((campaign) => <div key={campaign._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-medium text-slate-900">{campaign.title} · {campaign.advertiserName}</p><p className="text-xs text-slate-500">{campaign.newspaper?.name} · {campaign.placement} · {campaign.slots} slot(s) · {formatDate(campaign.startsOn)} – {formatDate(campaign.endsOn)}</p><p className="text-xs capitalize text-slate-600">Status: {campaign.status}</p></div>
          <div className="flex gap-2">
            {campaign.status === "booked" ? <button type="button" onClick={() => changeCampaignStatus(campaign, "active")} className="rounded-md border px-3 py-1.5 text-xs font-semibold">Mark active</button> : null}
            {["booked", "active"].includes(campaign.status) ? <button type="button" onClick={() => changeCampaignStatus(campaign, "cancelled")} className="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700">Cancel</button> : null}
            {campaign.status === "active" ? <button type="button" onClick={() => changeCampaignStatus(campaign, "completed")} className="rounded-md border px-3 py-1.5 text-xs font-semibold">Complete</button> : null}
          </div>
        </div>)}</div> : <p className="mt-3 text-sm text-slate-500">No campaigns have been booked.</p>}
      </section>
    </div>
  );
}
