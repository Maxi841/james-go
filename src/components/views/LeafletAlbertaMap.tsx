"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import type { AdvertisementRecord } from "@/lib/types";

function getMarkerColor(ad: AdvertisementRecord): { color: string; label: string } {
  if (ad.encounterType === "roaming") {
    return { color: "#2563EB", label: "Historical Roaming Sighting" };
  }
  if (ad.status === "stale") {
    return { color: "#71717A", label: "Stale / Unconfirmed" };
  }
  if (ad.territoryOwnerId) {
    return { color: "#7C3AED", label: "Claimed Territory" };
  }
  const ageHours = (Date.now() - new Date(ad.firstDiscoveredAt).getTime()) / 3600000;
  if (ageHours <= 48) {
    return { color: "#FFD600", label: "Newly Discovered" };
  }
  return { color: "#27AE60", label: "Verified Stationary" };
}

export default function LeafletAlbertaMap({
  ads,
  center,
  zoom,
  onSelectAd,
}: {
  ads: AdvertisementRecord[];
  center: [number, number];
  zoom: number;
  onSelectAd: (ad: AdvertisementRecord) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL)',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current) {
      mapRef.current.flyTo(center, zoom, { duration: 0.65 });
    }
  }, [center, zoom]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Dynamic zoom-aware clustering so wide Alberta views group cleanly while street-level views expand
    const precision = zoom <= 7 ? 1 : zoom <= 10 ? 2 : 3;
    const buckets = new Map<string, AdvertisementRecord[]>();
    for (const ad of ads) {
      if (ad.approxLat == null || ad.approxLng == null) continue;
      const key = `${ad.approxLat.toFixed(precision)},${ad.approxLng.toFixed(precision)}`;
      const list = buckets.get(key) || [];
      list.push(ad);
      buckets.set(key, list);
    }

    for (const [, clusterAds] of buckets) {
      const lead = clusterAds[0];
      const lat = lead.approxLat!;
      const lng = lead.approxLng!;
      const { color } = getMarkerColor(lead);
      const isCluster = clusterAds.length > 1;
      const textColor = color === "#FFD600" ? "#151515" : "#FFFFFF";

      const icon = L.divIcon({
        className: "james-map-marker",
        html: `<div style="
          width:${isCluster ? 34 : 26}px;
          height:${isCluster ? 34 : 26}px;
          border-radius:9999px;
          background:${color};
          border:3px solid #151515;
          box-shadow:0 2px 8px rgba(0,0,0,0.45);
          color:${textColor};
          font-weight:800;
          font-size:${isCluster ? 13 : 11}px;
          display:flex;
          align-items:center;
          justify-content:center;
        ">${isCluster ? clusterAds.length : lead.encounterType === "roaming" ? "R" : "J"}</div>`,
        iconSize: [isCluster ? 34 : 26, isCluster ? 34 : 26],
        iconAnchor: [isCluster ? 17 : 13, isCluster ? 17 : 13],
      });

      const marker = L.marker([lat, lng], { icon });
      marker.on("click", () => {
        if (isCluster && mapRef.current && zoom < 12) {
          mapRef.current.flyTo([lat, lng], Math.min(13, zoom + 3), { duration: 0.5 });
        }
        onSelectAd(lead);
      });
      marker.addTo(group);
    }
  }, [ads, zoom, onSelectAd]);

  return <div ref={containerRef} className="w-full h-full min-h-[360px]" />;
}
