"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { MapPin, Flag, CheckCircle2, Clock, Shield, X, Filter, Bus, Camera, BarChart3 } from "lucide-react";
import { useApp } from "../AppProvider";
import { ALBERTA_CITIES, RARITY_META } from "@/lib/game-config";
import type { AdvertisementRecord, Rarity } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

const LeafletAlbertaMap = dynamic(() => import("./LeafletAlbertaMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[360px] bg-zinc-900 flex items-center justify-center text-xs text-zinc-400">
      Loading Alberta Discovery Map...
    </div>
  ),
});

export function MapView({ onReconfirmCapture }: { onReconfirmCapture?: (categorySlug: string) => void }) {
  const { demoMode, categories, activeFirmId, realtimeVersion, showToast } = useApp();
  const [ads, setAds] = useState<AdvertisementRecord[]>([]);
  const [cityStats, setCityStats] = useState<
    Array<{ city: string; stationary: number; roaming: number; total: number }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [rarityFilter, setRarityFilter] = useState("all");
  const [collectionFilter, setCollectionFilter] = useState<"all" | "collected" | "uncollected">("all");
  const [selectedAd, setSelectedAd] = useState<AdvertisementRecord | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>([52.2681, -113.8112]);
  const [mapZoom, setMapZoom] = useState(6);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (demoMode) params.set("demo", "true");
    if (categoryFilter !== "all") params.set("category", categoryFilter);
    if (rarityFilter !== "all") params.set("rarity", rarityFilter);
    if (collectionFilter !== "all") params.set("collection", collectionFilter);
    if (activeFirmId) params.set("firmId", activeFirmId);

    fetch(`/api/map?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : { ads: [], cityStats: [] }))
      .then((data) => {
        setAds(data.ads || []);
        setCityStats(data.cityStats || []);
      })
      .finally(() => setLoading(false));
  }, [demoMode, categoryFilter, rarityFilter, collectionFilter, activeFirmId, realtimeVersion]);

  const handleReportRemoved = async (adId: string) => {
    if (demoMode) {
      showToast("Demo Mode", "Sign in to submit live advertisement removal reports.", "info");
      return;
    }
    setReporting(true);
    try {
      const res = await fetch(`/api/map/${adId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "removed", details: "Reported via Alberta Discovery Map" }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast("Report Submitted", data.message, "success");
        setSelectedAd(null);
      } else {
        showToast("Error", data.error || "Could not submit report.", "error");
      }
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide leading-none">
            Alberta Discovery Map
          </h1>
          <p className="text-[11px] text-[var(--text-secondary)] mt-1">
            Approximate locations only • Built organically from verified captures
          </p>
        </div>
        <span className="text-xs font-extrabold px-2.5 py-1 rounded bg-[#151515] text-[#FFD600] border border-[#333333] shrink-0">
          {ads.length} {ads.length === 1 ? "Pin" : "Pins"}
        </span>
      </div>

      {/* City Quick-Jump Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => {
            setMapCenter([52.2681, -113.8112]);
            setMapZoom(6);
          }}
          className="px-2.5 py-1 rounded-[6px] text-xs font-bold bg-[#151515] text-[#FFD600] border border-[#333333] shrink-0 cursor-pointer"
        >
          All Alberta
        </button>
        {ALBERTA_CITIES.slice(0, 8).map((c) => (
          <button
            key={c.name}
            type="button"
            onClick={() => {
              setMapCenter([c.lat, c.lng]);
              setMapZoom(11);
            }}
            className="px-2.5 py-1 rounded-[6px] text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[#FFD600] shrink-0 cursor-pointer"
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Category, Rarity & Collection Status Filters */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="relative">
          <Filter className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full h-9 pl-6 pr-1.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold"
          >
            <option value="all">All Formats</option>
            {categories.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Filter by rarity"
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}
          className="w-full h-9 px-2 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold"
        >
          <option value="all">All Rarities</option>
          {(Object.keys(RARITY_META) as Rarity[]).map((r) => (
            <option key={r} value={r}>
              {RARITY_META[r].label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by collection status"
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value as "all" | "collected" | "uncollected")}
          className="w-full h-9 px-2 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-semibold"
        >
          <option value="all">All Status</option>
          <option value="collected">Collected</option>
          <option value="uncollected">Uncollected</option>
        </select>
      </div>

      {/* Interactive Leaflet Map Frame */}
      <div className="relative w-full h-[360px] sm:h-[430px] rounded-[10px] overflow-hidden border-2 border-[var(--border-subtle)]">
        <LeafletAlbertaMap ads={ads} center={mapCenter} zoom={mapZoom} onSelectAd={setSelectedAd} />
        {!loading && ads.length === 0 && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[400] p-3 rounded-[8px] bg-[#151515]/90 border border-[#FFD600]/40 text-white text-xs text-center">
            No verified advertisements discovered yet for these filters. Capture a stationary ad with approximate GPS to seed the Alberta map!
          </div>
        )}
      </div>

      {/* Map Legend */}
      <div className="james-card p-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#27AE60]" /> Stationary
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FFD600]" /> Newly Discovered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#7C3AED]" /> Territory
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#71717A]" /> Stale
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" /> Historical Roaming
        </span>
      </div>

      {/* City-Level Discovery Statistics (Section 8) */}
      {cityStats.length > 0 && (
        <section className="james-card p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold uppercase flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-[#FFD600]" /> Alberta City Discovery Stats
            </h2>
            <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">
              {cityStats.length} {cityStats.length === 1 ? "Community" : "Communities"}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {cityStats.slice(0, 6).map((cs) => {
              const cityRef = ALBERTA_CITIES.find((c) => c.name === cs.city);
              return (
                <button
                  key={cs.city}
                  type="button"
                  onClick={() => {
                    if (cityRef) {
                      setMapCenter([cityRef.lat, cityRef.lng]);
                      setMapZoom(11);
                    }
                  }}
                  className="p-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[#FFD600] text-left transition cursor-pointer"
                >
                  <div className="text-xs font-extrabold truncate">{cs.city}</div>
                  <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                    {cs.stationary} Stationary • {cs.roaming} Roaming
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Selected Marker Detail Panel */}
      {selectedAd && (
        <div className="james-card p-4 border-2 border-[#FFD600] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${RARITY_META[selectedAd.rarity].badgeClass}`}>
                  {RARITY_META[selectedAd.rarity].label}
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--bg-elevated)]">
                  {selectedAd.encounterType === "roaming" ? "Roaming (Delayed City Record)" : "Stationary"}
                </span>
                {selectedAd.isDemo && (
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-500">
                    Synthetic Demo Pin
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl font-extrabold uppercase mt-1">{selectedAd.title}</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {selectedAd.campaignName || "Standard Campaign"} • {selectedAd.city}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAd(null)}
              className="p-1.5 rounded-[6px] hover:bg-[var(--bg-elevated)] cursor-pointer"
              aria-label="Close detail"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedAd.thumbnailUrl && (
            <img
              src={selectedAd.thumbnailUrl}
              alt={selectedAd.title}
              className="w-full h-36 object-cover rounded-[8px] border border-[var(--border-subtle)]"
            />
          )}

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-[8px] bg-[var(--bg-elevated)]">
              <div className="text-[10px] uppercase text-[var(--text-secondary)]">First Discovered</div>
              <div className="font-bold mt-0.5">{formatRelativeTime(selectedAd.firstDiscoveredAt)}</div>
            </div>
            <div className="p-2.5 rounded-[8px] bg-[var(--bg-elevated)]">
              <div className="text-[10px] uppercase text-[var(--text-secondary)]">Last Confirmed</div>
              <div className="font-bold mt-0.5">
                {formatRelativeTime(selectedAd.lastConfirmedAt)} ({selectedAd.confirmationCount}×)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {selectedAd.collectedByUser ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#27AE60]" /> Collected by You
                </>
              ) : (
                <>
                  <MapPin className="w-4 h-4 text-[#FFD600]" /> Not Yet Collected
                </>
              )}
            </span>

            {selectedAd.encounterType === "stationary" ? (
              selectedAd.territoryOwnerName ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-violet-600/20 text-violet-400 font-bold">
                  <Shield className="w-3.5 h-3.5" /> Territory: {selectedAd.territoryOwnerName}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Clock className="w-3.5 h-3.5" /> Unclaimed Territory
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 text-blue-400 font-semibold">
                <Bus className="w-3.5 h-3.5" /> Roaming — Non-Claimable
              </span>
            )}
          </div>

          {selectedAd.encounterType === "stationary" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {onReconfirmCapture && (
                <button
                  type="button"
                  onClick={() => onReconfirmCapture(selectedAd.categorySlug)}
                  className="h-9 rounded-[8px] bg-[#FFD600] text-[#151515] text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" /> Capture To Reconfirm
                </button>
              )}
              <button
                type="button"
                disabled={reporting}
                onClick={() => handleReportRemoved(selectedAd.id)}
                className="h-9 rounded-[8px] border border-[var(--border-subtle)] hover:border-red-500 text-xs font-bold text-[var(--text-secondary)] hover:text-red-500 flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                {reporting ? "Submitting..." : "Report Removed / Expired"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
