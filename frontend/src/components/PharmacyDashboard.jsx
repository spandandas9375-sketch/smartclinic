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
      setNotice(`${item.brand_name} marked ${nextInStock ? "In Stock" : "Out of Stock"}.`);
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

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Your Pharmacy Stock &amp; Reservations Portal</h2>
            <p className="text-xs text-slate-500">
              Manage inventory, pricing, and active 30-min holds strictly for medical stores owned by your account.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {stores.length > 0 && (
            <select
              aria-label="Select owned store"
              value={selectedStoreId}
              onChange={(e) => {
                setSelectedStoreId(e.target.value);
                loadPortal(e.target.value);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium outline-none focus:border-blue-500"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.city} — {s.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => loadPortal(selectedStoreId)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter store stock by brand or composition..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">Composition</th>
                  <th className="px-4 py-3">Price (Rs.)</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3 text-right">Stock Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInventory.map((item) => (
                  <tr key={item.medicine_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{item.brand_name}</div>
                      <div className="text-xs text-slate-500">{item.unit_label}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{item.composition}</td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        step="0.5"
                        defaultValue={item.price}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== Number(item.price)) {
                            handlePriceChange(item, e.target.value);
                          }
                        }}
                        className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{item.stock_qty}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={savingId === item.medicine_id}
                        onClick={() => handleToggleStock(item)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          item.in_stock === 1
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-rose-50 text-rose-700 hover:bg-rose-100"
                        }`}
                      >
                        {item.in_stock === 1 ? "In Stock" : "Out of Stock"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <PackageCheck className="h-4 w-4 text-blue-600" />
            30-Min Patient Reservations ({reservations.length})
          </div>
          <div className="mt-4 space-y-3">
            {reservations.map((res) => (
              <div key={res.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{res.patient_name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      res.status === "active"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {res.status}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Expires: {res.expires_at.replace("T", " ")}</span>
                </div>
                <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                  {res.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between text-slate-700">
                      <span>{it.available_brand || `${it.prescribed_brand} (N/A)`}</span>
                      <span>{it.price != null ? `Rs. ${it.price}` : "-"}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 font-semibold text-slate-900">
                  Est. Total: Rs. {res.total_estimated_cost}
                </div>
              </div>
            ))}
            {!reservations.length && (
              <p className="text-xs text-slate-500">No reservations placed at this store yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
