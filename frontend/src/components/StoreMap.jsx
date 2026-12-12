import { useEffect, useRef } from "react";
import L from "leaflet";

function buildPinIcon(bgColor, borderColor, labelText) {
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;padding:4px 8px;border-radius:9999px;background:${bgColor};color:#fff;font-size:11px;font-weight:700;border:2px solid ${borderColor};box-shadow:0 2px 6px rgba(15,23,42,0.25);white-space:nowrap;">${labelText}</div>`,
    iconSize: [100, 28],
    iconAnchor: [50, 14],
  });
}

export default function StoreMap({ patientLat, patientLng, stores, selectedStoreId, onSelectStore }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView([patientLat, patientLng], 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const patientMarker = L.marker([patientLat, patientLng], {
      icon: buildPinIcon("#0f172a", "#ffffff", "You"),
    }).addTo(group);
    patientMarker.bindPopup("<strong>Your Selected Location</strong>");

    const bounds = [[patientLat, patientLng]];

    for (const store of stores) {
      const bg = store.is_best_choice
        ? "#059669"
        : store.is_full_match
          ? "#2563eb"
          : store.fulfilled_count > 0
            ? "#d97706"
            : "#64748b";
      const border = store.store_id === selectedStoreId ? "#facc15" : "#ffffff";
      const label = store.is_best_choice ? `★ ${store.name.split(" ")[0]}` : store.name.split(" ")[0];

      const marker = L.marker([store.latitude, store.longitude], {
        icon: buildPinIcon(bg, border, label),
      }).addTo(group);

      marker.bindPopup(
        `<div style="font-size:12px;">
          <strong>${store.name}</strong><br/>
          ${store.fulfilled_count}/${store.total_items} Rx items • ${store.distance_km} km<br/>
          Est. Rs. ${store.total_estimated_cost}
        </div>`
      );
      marker.on("click", () => onSelectStore?.(store.store_id));
      bounds.push([store.latitude, store.longitude]);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else {
      map.setView([patientLat, patientLng], 14);
    }
  }, [patientLat, patientLng, stores, selectedStoreId, onSelectStore]);

  return (
    <div
      ref={containerRef}
      className="h-80 w-full overflow-hidden rounded-2xl border border-slate-200 shadow-xs sm:h-96"
    />
  );
}
