import { useEffect, useRef } from "react";
import L from "leaflet";
import { escapeHtml } from "../utils/html";

function buildPinIcon(bgColor, borderColor, labelText, isBest = false) {
  const safeLabel = escapeHtml(labelText);
  const starSvg = isBest
    ? `<svg width="10" height="10" viewBox="0 0 24 24" fill="#f2c14e" stroke="none" aria-hidden="true" style="margin-right:4px;flex-shrink:0;"><path d="M12 2l2.9 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 7.1-1.01L12 2z"/></svg>`
    : "";
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;padding:4px 8px;border-radius:6px;background:${bgColor};color:#f3f7f6;font-family:'Host Grotesk',system-ui,sans-serif;font-size:11px;font-weight:600;border:2px solid ${borderColor};box-shadow:0 2px 6px rgba(11,42,46,0.28);white-space:nowrap;">${starSvg}${safeLabel}</div>`,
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
      icon: buildPinIcon("#0b4a52", "#f3f7f6", "You", false),
      zIndexOffset: 500,
    }).addTo(group);
    patientMarker.bindPopup("<strong>Your selected location</strong>");

    const bounds = [[patientLat, patientLng]];

    for (const store of stores) {
      const bg = store.is_best_choice
        ? "#1f5e3d"
        : store.is_full_match
          ? "#14556a"
          : store.fulfilled_count > 0
            ? "#864f0e"
            : "#5c6b69";
      const border = store.store_id === selectedStoreId ? "#f2c14e" : "#f3f7f6";
      const shortName = String(store.name || "Store").split(" ")[0];
      const zIndexOffset = store.store_id === selectedStoreId ? 800 : store.is_best_choice ? 600 : 100;

      const marker = L.marker([store.latitude, store.longitude], {
        icon: buildPinIcon(bg, border, shortName, Boolean(store.is_best_choice)),
        zIndexOffset,
      }).addTo(group);

      marker.bindPopup(
        `<div style="font-size:12px;">
          <strong>${escapeHtml(store.name)}</strong><br/>
          ${escapeHtml(store.fulfilled_count)}/${escapeHtml(store.total_items)} Rx items · ${escapeHtml(store.distance_km)} km<br/>
          Est. Rs. ${escapeHtml(Number(store.total_estimated_cost || 0).toFixed(2))}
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
      aria-label="Map of nearby medical stores"
      className="h-80 w-full overflow-hidden rounded-[12px] border border-[var(--sc-border)] bg-[var(--sc-inset)] shadow-xs sm:h-96"
    />
  );
}
