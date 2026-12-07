"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { BookOpen, X, CheckCircle2, Lock, MapPin, Tag, Award } from "lucide-react";
import { useApp } from "../AppProvider";
import { CollectibleCardArt } from "../CollectibleCardArt";
import { RARITY_META } from "@/lib/game-config";
import type { CollectibleCard, Rarity } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface EnhancedCard extends CollectibleCard {
  uniquePlacementsCount: number;
  campaignsCollected: string[];
  placements: Array<{
    adId: string;
    title: string;
    city: string;
    campaignName: string | null;
    discoveredAt: string;
  }>;
}

export function JamesdexView() {
  const { demoMode, realtimeVersion } = useApp();
  const [cards, setCards] = useState<EnhancedCard[]>([]);
  const [summary, setSummary] = useState({
    total: 14,
    collected: 0,
    completionPercent: 0,
    totalUniquePlacements: 0,
    distinctCampaigns: 0,
  });
  const [milestones, setMilestones] = useState<
    Array<{ percent: number; title: string; rewardXp: number; reached: boolean }>
  >([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "collected" | "uncollected" | "recent">("all");
  const [rarityFilter, setRarityFilter] = useState<string>("all");
  const [selectedCard, setSelectedCard] = useState<EnhancedCard | null>(null);

  useEffect(() => {
    fetch(`/api/jamesdex${demoMode ? "?demo=true" : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setCards(data.cards || []);
          setSummary(
            data.summary || {
              total: 0,
              collected: 0,
              completionPercent: 0,
              totalUniquePlacements: 0,
              distinctCampaigns: 0,
            }
          );
          setMilestones(data.milestones || []);
        }
      })
      .catch(() => undefined);
  }, [demoMode, realtimeVersion]);

  const filtered = useMemo(() => {
    let list = [...cards];
    if (statusFilter === "collected") list = list.filter((c) => c.collected);
    if (statusFilter === "uncollected") list = list.filter((c) => !c.collected);
    if (rarityFilter !== "all") list = list.filter((c) => c.rarity === rarityFilter);
    if (statusFilter === "recent") {
      list = list
        .filter((c) => c.collected)
        .sort((a, b) => (b.lastCapturedAt || "").localeCompare(a.lastCapturedAt || ""));
    }
    return list;
  }, [cards, statusFilter, rarityFilter]);

  return (
    <div className="space-y-4">
      {/* Header & Dual Stats: Category Completion vs Unique Placements */}
      <div className="james-card-dark p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600] flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" /> Official Exhibit Registry
            </span>
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white mt-0.5 leading-none">
              JAMESDEX
            </h1>
          </div>
          <div className="text-right">
            <div className="font-display text-3xl font-extrabold text-[#FFD600] leading-none">
              {summary.collected}/{summary.total}
            </div>
            <div className="text-[11px] font-semibold text-zinc-400 mt-0.5">
              {summary.completionPercent}% Categories
            </div>
          </div>
        </div>

        <div className="h-2.5 w-full rounded-full bg-zinc-800 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${summary.completionPercent}%` }}
            transition={{ duration: 0.55 }}
            className="h-full bg-[#FFD600] rounded-full"
          />
        </div>

        {/* Distinct Unique Placements vs Categories Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="p-2 rounded-[6px] bg-[#151515] border border-zinc-800">
            <div className="font-display text-xl font-extrabold text-white">{summary.collected}</div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">Categories</div>
          </div>
          <div className="p-2 rounded-[6px] bg-[#151515] border border-zinc-800">
            <div className="font-display text-xl font-extrabold text-[#FFD600]">
              {summary.totalUniquePlacements}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">Unique Spots</div>
          </div>
          <div className="p-2 rounded-[6px] bg-[#151515] border border-zinc-800">
            <div className="font-display text-xl font-extrabold text-emerald-400">
              {summary.distinctCampaigns}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-zinc-400">Campaigns</div>
          </div>
        </div>

        {/* Collection Milestones */}
        {milestones.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {milestones.map((m) => (
              <div
                key={m.percent}
                className={`p-1.5 rounded-[6px] border text-center ${
                  m.reached
                    ? "bg-[#FFD600]/15 border-[#FFD600] text-[#FFD600]"
                    : "bg-[#151515] border-zinc-800 text-zinc-500"
                }`}
              >
                <div className="text-[11px] font-extrabold">{m.percent}%</div>
                <div className="text-[9px] truncate">{m.title.split(" ")[0]}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "collected", "uncollected", "recent"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
              statusFilter === tab
                ? "bg-[#FFD600] text-[#151515]"
                : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {tab === "recent" ? "Recent" : tab}
          </button>
        ))}

        <select
          aria-label="Filter Jamesdex by rarity"
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value)}
          className="ml-auto h-8 px-2.5 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold"
        >
          <option value="all">All Rarities</option>
          {(Object.keys(RARITY_META) as Rarity[]).map((r) => (
            <option key={r} value={r}>
              {RARITY_META[r].label}
            </option>
          ))}
        </select>
      </div>

      {/* Collectible Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {filtered.map((card) => {
          const meta = RARITY_META[card.rarity];
          return (
            <motion.button
              key={card.id}
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setSelectedCard(card)}
              className="james-card p-2.5 text-left flex flex-col justify-between transition hover:-translate-y-0.5 cursor-pointer"
              style={{
                borderColor: card.collected ? meta.colorHex : undefined,
              }}
            >
              <div>
                <CollectibleCardArt motif={card.artMotif} rarity={card.rarity} locked={!card.collected} size="sm" />
                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                  {card.collected ? (
                    <span className="text-[10px] font-bold text-[#27AE60]">
                      {card.uniquePlacementsCount > 0 ? `${card.uniquePlacementsCount} unique` : `×${card.captureCount}`}
                    </span>
                  ) : (
                    <Lock className="w-3 h-3 text-[var(--text-secondary)]" />
                  )}
                </div>
                <h3 className="font-display text-base font-extrabold uppercase leading-tight mt-1.5 truncate">
                  {card.collected ? card.name : "???"}
                </h3>
                <p className="text-[10px] text-[var(--text-secondary)] truncate">{card.subtitle}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Card Inspect Modal with Unique Placements & Campaign Variations */}
      <AnimatePresence>
        {selectedCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedCard(null)}
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.88, rotateY: -20 }}
              animate={{ scale: 1, rotateY: 0 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm max-h-[88vh] overflow-y-auto james-card-dark p-5 border-2 relative"
              style={{
                borderColor: selectedCard.collected ? RARITY_META[selectedCard.rarity].colorHex : "#3F3F46",
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                className="absolute top-3 right-3 h-8 w-8 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
                aria-label="Close card preview"
              >
                <X className="w-4 h-4" />
              </button>

              <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded ${RARITY_META[selectedCard.rarity].badgeClass}`}>
                {RARITY_META[selectedCard.rarity].label} Exhibit
              </span>
              <h2 className="font-display text-3xl font-extrabold uppercase text-white mt-1.5">
                {selectedCard.collected ? selectedCard.name : "Locked Exhibit"}
              </h2>
              <p className="text-xs text-zinc-400 mb-3">{selectedCard.subtitle}</p>

              <CollectibleCardArt
                motif={selectedCard.artMotif}
                rarity={selectedCard.rarity}
                locked={!selectedCard.collected}
                size="lg"
              />

              <p className="text-xs text-zinc-300 mt-3 leading-relaxed">
                {selectedCard.collected
                  ? selectedCard.flavorText
                  : "Discover and verify this advertisement format across Alberta to unseal this exhibit card."}
              </p>

              {selectedCard.collected && selectedCard.campaignsCollected.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {selectedCard.campaignsCollected.map((camp) => (
                    <span
                      key={camp}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 text-[10px] font-bold text-[#FFD600]"
                    >
                      <Tag className="w-2.5 h-2.5" /> {camp}
                    </span>
                  ))}
                </div>
              )}

              {/* Unique Advertisement Placements List */}
              {selectedCard.collected && selectedCard.placements.length > 0 && (
                <div className="mt-3 pt-3 border-t border-zinc-800 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                    <Award className="w-3 h-3 text-[#FFD600]" />
                    Unique Placements ({selectedCard.uniquePlacementsCount})
                  </div>
                  {selectedCard.placements.map((pl) => (
                    <div
                      key={pl.adId}
                      className="p-2 rounded bg-[#151515] border border-zinc-800 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{pl.title}</div>
                        <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5" /> {pl.city}
                          {pl.campaignName ? ` • ${pl.campaignName}` : ""}
                        </div>
                      </div>
                      <span className="text-[10px] text-zinc-500 shrink-0">
                        {formatRelativeTime(pl.discoveredAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-zinc-800 flex items-center justify-between text-xs">
                {selectedCard.collected ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-[#27AE60] font-bold">
                      <CheckCircle2 className="w-4 h-4" /> {selectedCard.captureCount}× Verified
                    </span>
                    <span className="text-zinc-400">
                      First: {selectedCard.firstDiscoveredAt ? formatRelativeTime(selectedCard.firstDiscoveredAt) : "—"}
                    </span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                    <Lock className="w-3.5 h-3.5" /> Uncollected Silhouette
                  </span>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
