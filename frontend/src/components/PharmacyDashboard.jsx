import { useEffect, useState } from "react";
import { Building2, Clock, PackageCheck, RefreshCw, Search } from "lucide-react";
import { api } from "../api/client";

export default function PharmacyDashboard() {
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [inventory, setInventory] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadPortal(storeId = selectedStoreId) {
    setLoading(true);
    setError("");
    try {
      const data = await api.getPharmacyDashboard(storeId);
      setStores(data.stores || []);
      setSelectedStoreId(String(data.selected_store_id || ""));
      setInventory(data.inventory || []);
      setReservations(data.reservations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPortal("");
  }, []);

  async function handleToggleStock(item) {
    setSavingId(item.medicine_id);
    setNotice("");
    setError("");
    const nextInStock = item.in_stock !== 1;
    const nextQty = nextInStock ? Math.max(10, item.stock_qty || 15) : 0;
    try {
      await api.updateInventory({
        store_id: item.store_id,
        medicine_id: item.medicine_id,
        in_stock: nextInStock,
        price: Number(item.price),
        stock_qty: nextQty,
      });
      setNotice(`${item.brand_name} marked ${nextInStock ? "in stock" : "out of stock"}.`);
      await loadPortal(item.store_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  async function handlePriceChange(item, nextPrice) {
    if (!nextPrice || Number(nextPrice) <= 0) return;
    setSavingId(item.medicine_id);
    try {
      await api.updateInventory({
        store_id: item.store_id,
        medicine_id: item.medicine_id,
        in_stock: item.in_stock === 1,
        price: Number(nextPrice),
        stock_qty: item.stock_qty,
      });
      setNotice(`Updated price for ${item.brand_name} to Rs. ${nextPrice}.`);
      await loadPortal(item.store_id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  const filteredInventory = inventory.filter(
    (item) =>
      item.brand_name.toLowerCase().includes(search.toLowerCase()) ||
      item.composition.toLowerCase().includes(search.toLowerCase())
  );

  const inStockCount = inventory.filter((i) => i.in_stock === 1).length;
  const activeHolds = reservations.filter((r) => r.status === "active").length;

  return (
    <div className="sc-wrap space-y-6 py-6">
      {/* Mineral-teal store plaque header */}
      <section className="sc-board sc-on-dark flex flex-wrap items-center justify-between gap-4 px-5 py-5">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-[var(--sc-shell-line)] bg-white/12 text-[var(--sc-shell-ink)]">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-[20px] font-semibold leading-tight text-[var(--sc-shell-ink)]">
              Pharmacy stock &amp; reservations
            </h1>
            <p className="mt-0.5 text-[13px] text-[var(--sc-shell-muted)]">
              Owner-scoped inventory, prices, and 30-minute patient holds ·{" "}
              <span className="sc-mono text-[var(--sc-shell-ink)]">
                {inStockCount}/{inventory.length} in stock
              </span>{" "}
              · <span className="sc-mono text-[var(--sc-shell-ink)]">{activeHolds} active holds</span>
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          {stores.length > 0 && (
            <select
              aria-label="Select owned store"
              value={selectedStoreId}
              onChange={(e) => {
                setSelectedStoreId(e.target.value);
                loadPortal(e.target.value);
              }}
              className="sc-input !min-h-[40px] w-full min-w-0 !border-white/25 !bg-white/12 !pr-8 !text-[13px] !font-medium !text-white sm:!w-auto"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id} className="text-[#132a2c]">
                  {s.city} — {s.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => loadPortal(selectedStoreId)}
            className="sc-btn sc-btn-sm sc-btn-on-dark"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh stock
          </button>
        </div>
      </section>

      {notice && (
        <div
          role="status"
          className="rounded-[8px] border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--sc-ok)]"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-[var(--sc-danger-border)] bg-[var(--sc-danger-bg)] px-4 py-2.5 text-[13px] font-medium text-[var(--sc-danger)]"
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-8">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--sc-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Filter inventory by brand or composition"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter store stock by brand or composition"
              className="sc-input !pl-10"
            />
          </div>

          <div className="sc-surface overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--sc-border)] bg-[var(--sc-bg)] text-[12px] font-medium text-[var(--sc-muted)]">
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">Composition</th>
                  <th className="px-4 py-3">Price (Rs.)</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sc-border)]">
                {filteredInventory.map((item) => (
                  <tr key={item.medicine_id} className="hover:bg-[var(--sc-bg)]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--sc-ink)]">{item.brand_name}</div>
                      <div className="text-[12px] text-[var(--sc-muted)]">{item.unit_label}</div>
                    </td>
                    <td className="px-4 py-3 text-[13px] text-[var(--sc-muted)]">{item.composition}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.5"
                        aria-label={`Price in rupees for ${item.brand_name}`}
                        defaultValue={item.price}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== Number(item.price)) {
                            handlePriceChange(item, e.target.value);
                          }
                        }}
                        className="sc-input sc-mono !min-h-[36px] !w-24 !py-1 !text-[13px]"
                      />
                    </td>
                    <td className="sc-mono px-4 py-3 text-right font-medium text-[var(--sc-ink)]">{item.stock_qty}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={savingId === item.medicine_id}
                        onClick={() => handleToggleStock(item)}
                        className={`sc-btn sc-btn-sm ${
                          item.in_stock === 1
                            ? "border border-[var(--sc-ok-border)] bg-[var(--sc-ok-bg)] text-[var(--sc-ok)] hover:bg-[#d6ebdf]"
                            : "sc-btn-danger"
                        }`}
                      >
                        {item.in_stock === 1 ? "In stock" : "Out of stock"}
                      </button>
                    </td>
                  </tr>
                ))}
                {!filteredInventory.length && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-[var(--sc-muted)]">
                      No medicines match &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="sc-surface h-fit min-w-0 p-5 lg:col-span-4">
          <div className="flex items-center gap-2 border-b border-[var(--sc-border)] pb-3 text-[15px] font-semibold text-[var(--sc-ink)]">
            <PackageCheck className="h-4 w-4 text-[var(--sc-accent)]" aria-hidden="true" />
            <span>
              30-min holds (<span className="sc-mono">{reservations.length}</span>)
            </span>
          </div>
          <div className="mt-4 space-y-3">
            {reservations.map((res) => (
              <div key={res.id} className="rounded-[10px] border border-[var(--sc-border)] bg-[var(--sc-bg)] p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--sc-ink)]">{res.patient_name}</span>
                  <span
                    className={`sc-badge capitalize ${
                      res.status === "active"
                        ? "sc-badge-ok"
                        : res.status === "expired"
                          ? "sc-badge-warn"
                          : "sc-badge-neutral"
                    }`}
                  >
                    {res.status}
                  </span>
                </div>
                <div className="sc-mono mt-1 flex items-center gap-1.5 text-[12px] text-[var(--sc-muted)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{res.expires_at.replace("T", " ")}</span>
                </div>
                <div className="mt-2.5 space-y-1 border-t border-[var(--sc-border)] pt-2">
                  {res.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between gap-2 text-[12px] text-[var(--sc-ink)]">
                      <span>{it.available_brand || `${it.prescribed_brand} (N/A)`}</span>
                      <span className="sc-mono">{it.price != null ? `Rs. ${Number(it.price).toFixed(2)}` : "—"}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 border-t border-[var(--sc-border)] pt-2 text-[13px] font-semibold text-[var(--sc-ink)]">
                  Est. total: <span className="sc-mono">Rs. {Number(res.total_estimated_cost || 0).toFixed(2)}</span>
                </div>
              </div>
            ))}
            {!reservations.length && (
              <p className="text-[13px] text-[var(--sc-muted)]">No reservations placed at this store yet.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
