"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Shield, CheckCircle2, XCircle, Sliders, Flag, Flame, RefreshCw } from "lucide-react";
import { useApp } from "../AppProvider";
import { RARITY_META } from "@/lib/game-config";
import type { Rarity } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface PendingReview {
  id: string;
  playerName: string;
  username: string;
  photoUrl: string | null;
  submittedCategorySlug: string;
  campaignVariant: string;
  city: string;
  notes: string;
  provider: string;
  confidence: number;
  reason: string;
  createdAt: string;
}

export function AdminView() {
  const { user, demoMode, refreshSession, showToast } = useApp();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"reviews" | "balancing" | "events" | "reports">("reviews");
  const [data, setData] = useState<{
    stats: Record<string, number>;
    pendingReviews: PendingReview[];
    categories: Array<{
      id: string;
      slug: string;
      name: string;
      encounter_type: string;
      rarity: Rarity;
      base_xp: number;
      base_coins: number;
    }>;
    reports: Array<{
      id: string;
      reporter_username: string;
      target_type: string;
      target_id: string;
      reason: string;
      details: string;
      status: string;
      created_at: string;
    }>;
    events: Array<{ id: string; name: string; description: string; xp_multiplier: number; coin_multiplier: number; ends_at: string }>;
    seasons: Array<{ id: string; name: string; season_number: number; status: string; ends_at: string }>;
  } | null>(null);

  // Per-review category & reject reason overrides
  const [reviewCat, setReviewCat] = useState<Record<string, string>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  // New event form
  const [evName, setEvName] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evMult, setEvMult] = useState("1.5");
  const [seasonName, setSeasonName] = useState("");

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === "admin" && !demoMode) {
      loadAdmin();
    }
  }, [user?.role, demoMode, loadAdmin]);

  if (!user || user.role !== "admin" || demoMode) {
    return (
      <div className="james-card p-6 text-center space-y-2">
        <Shield className="w-8 h-8 text-red-500 mx-auto" />
        <h1 className="font-display text-2xl font-extrabold uppercase">Restricted Console</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Administrator permissions are enforced server-side and unavailable in Demo Mode or for standard player accounts.
        </p>
      </div>
    );
  }

  const handleReviewDecision = async (rev: PendingReview, decision: "approve" | "reject") => {
    const body =
      decision === "approve"
        ? {
            decision: "approve",
            categorySlug: reviewCat[rev.id] || rev.submittedCategorySlug || "bus_shelter",
            campaignSlug: rev.campaignVariant || "heavy_hitters",
          }
        : {
            decision: "reject",
            reason:
              rejectReason[rev.id]?.trim() ||
              "Photo does not clearly depict a James H. Brown Injury Lawyers advertisement.",
          };

    const res = await fetch(`/api/admin/reviews/${rev.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const out = await res.json();
    if (!res.ok) {
      showToast("Review Failed", out.error || "Could not process decision.", "error");
      return;
    }
    showToast(
      decision === "approve" ? "Capture Approved!" : "Capture Rejected",
      decision === "approve" ? `Settled +${out.outcome?.xpAwarded || 0} XP & Jamesdex rewards.` : "Player notified.",
      decision === "approve" ? "success" : "warn"
    );
    await loadAdmin();
    await refreshSession();
  };

  const handleUpdateCategory = async (slug: string, baseXp: number, baseCoins: number, rarity: Rarity) => {
    const res = await fetch("/api/admin/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_category", slug, baseXp, baseCoins, rarity }),
    });
    if (res.ok) {
      showToast("Balancing Updated", `Saved rewards for ${slug}.`, "success");
      await loadAdmin();
      await refreshSession();
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_event",
        name: evName,
        description: evDesc,
        xpMultiplier: Number(evMult) || 1.5,
        coinMultiplier: Number(evMult) || 1.5,
        durationDays: 7,
      }),
    });
    if (res.ok) {
      showToast("Event Launched", evName, "success");
      setEvName("");
      setEvDesc("");
      await loadAdmin();
      await refreshSession();
    }
  };

  const handleRotateSeason = async () => {
    if (!seasonName.trim()) return;
    const res = await fetch("/api/admin/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rotate_season", name: seasonName, resetOwnership: true }),
    });
    if (res.ok) {
      showToast("New Territory Season Started", seasonName, "success");
      setSeasonName("");
      await loadAdmin();
    }
  };

  const handleResolveReport = async (reportId: string, markAdRemoved: boolean) => {
    const res = await fetch("/api/admin/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resolve_report", reportId, status: "resolved", markAdRemoved }),
    });
    if (res.ok) {
      showToast("Report Resolved", markAdRemoved ? "Advertisement marked removed." : "Report closed.", "success");
      await loadAdmin();
    }
  };

  return (
    <div className="space-y-4">
      <div className="james-card-dark p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600] flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> Server-Protected Console
            </span>
            <h1 className="font-display text-3xl font-extrabold uppercase text-white">
              Administration
            </h1>
          </div>
          <button
            type="button"
            onClick={loadAdmin}
            className="p-2 rounded-[8px] bg-zinc-800 text-zinc-200 hover:text-[#FFD600] cursor-pointer"
            aria-label="Refresh admin data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Anonymized Stats Strip */}
        {data?.stats && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
            {[
              { label: "Players", val: data.stats.totalPlayers },
              { label: "Firms", val: data.stats.totalFirms },
              { label: "Verified", val: data.stats.totalVerifiedCaptures },
              { label: "Queue", val: data.stats.pendingManualReviews },
              { label: "Active Ads", val: data.stats.activeAdvertisements },
              { label: "Stale Ads", val: data.stats.staleAdvertisements },
            ].map((s) => (
              <div key={s.label} className="p-2 rounded-[6px] bg-[#151515]">
                <div className="font-display text-xl font-extrabold text-[#FFD600]">{s.val}</div>
                <div className="text-[10px] uppercase text-zinc-400">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-4 gap-1 bg-[#151515] p-1 rounded-[8px]">
          {[
            { id: "reviews", label: `Queue (${data?.pendingReviews.length || 0})`, icon: CheckCircle2 },
            { id: "balancing", label: "Rewards", icon: Sliders },
            { id: "events", label: "Events", icon: Flame },
            { id: "reports", label: "Reports", icon: Flag },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`py-2 rounded-[6px] text-[11px] font-bold uppercase flex items-center justify-center gap-1 cursor-pointer ${
                  tab === t.id ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {loading && <div className="text-center text-xs text-[var(--text-secondary)] py-6">Loading console...</div>}

      {/* TAB 1: MANUAL REVIEW QUEUE */}
      {!loading && tab === "reviews" && data && (
        <div className="space-y-3">
          {data.pendingReviews.length === 0 ? (
            <div className="james-card p-6 text-center text-xs text-[var(--text-secondary)]">
              Manual review queue is empty. All submissions are settled!
            </div>
          ) : (
            data.pendingReviews.map((rev) => (
              <div key={rev.id} className="james-card p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <strong>{rev.playerName}</strong> (@{rev.username}) • {rev.city}
                  </div>
                  <span className="text-[var(--text-secondary)]">{formatRelativeTime(rev.createdAt)}</span>
                </div>

                {rev.photoUrl && (
                  <img
                    src={rev.photoUrl}
                    alt="Submission for review"
                    className="w-full max-h-60 object-contain rounded-[8px] bg-black border border-[var(--border-subtle)]"
                  />
                )}

                <p className="text-xs text-[var(--text-secondary)]">
                  <strong>Pipeline note:</strong> {rev.reason}
                  {rev.notes ? ` • Player note: "${rev.notes}"` : ""}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={reviewCat[rev.id] || rev.submittedCategorySlug}
                    onChange={(e) => setReviewCat((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                    className="h-10 px-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-bold"
                  >
                    {data.categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name} ({c.rarity} • {c.base_xp} XP)
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={rejectReason[rev.id] || ""}
                    onChange={(e) => setRejectReason((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                    placeholder="Rejection reason (if rejecting)"
                    className="h-10 px-2.5 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(rev, "approve")}
                    className="h-10 rounded-[8px] bg-[#27AE60] text-white font-display text-base font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approve & Award XP
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(rev, "reject")}
                    className="h-10 rounded-[8px] bg-red-600 text-white font-display text-base font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: CENTRALIZED CATEGORY REWARDS BALANCING */}
      {!loading && tab === "balancing" && data && (
        <div className="james-card divide-y divide-[var(--border-subtle)]">
          {data.categories.map((cat) => (
            <div key={cat.slug} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold">{cat.name}</div>
                <span className={`inline-block text-[9px] font-bold uppercase px-1.5 py-0.5 rounded mt-0.5 ${RARITY_META[cat.rarity].badgeClass}`}>
                  {cat.rarity} • {cat.encounter_type}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold">{cat.base_xp} XP / {cat.base_coins} C</span>
                <button
                  type="button"
                  onClick={() => handleUpdateCategory(cat.slug, cat.base_xp + 50, cat.base_coins + 5, cat.rarity)}
                  className="px-2.5 py-1 rounded bg-[#FFD600] text-[#151515] font-bold cursor-pointer"
                >
                  +50 XP
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateCategory(
                      cat.slug,
                      Math.max(50, cat.base_xp - 50),
                      Math.max(5, cat.base_coins - 5),
                      cat.rarity
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[var(--bg-elevated)] font-bold cursor-pointer"
                >
                  -50 XP
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: SPECIAL EVENTS & TERRITORY SEASONS */}
      {!loading && tab === "events" && data && (
        <div className="space-y-4">
          <form onSubmit={handleCreateEvent} className="james-card p-4 space-y-2.5">
            <h2 className="font-display text-lg font-extrabold uppercase">Launch Time-Limited Event</h2>
            <input
              required
              value={evName}
              onChange={(e) => setEvName(e.target.value)}
              placeholder="e.g. Double Damages Weekend"
              className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
            <input
              required
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              placeholder="Event description for players"
              className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
            <div className="flex gap-2">
              <select
                value={evMult}
                onChange={(e) => setEvMult(e.target.value)}
                className="h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-bold"
              >
                <option value="1.25">1.25× XP & Coins</option>
                <option value="1.5">1.5× XP & Coins</option>
                <option value="2">2.0× Double Damages</option>
              </select>
              <button
                type="submit"
                className="flex-1 h-10 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-base font-extrabold uppercase cursor-pointer"
              >
                Schedule 7-Day Event
              </button>
            </div>
          </form>

          <div className="james-card p-4 space-y-2.5">
            <h2 className="font-display text-lg font-extrabold uppercase">Rotate Weekly Territory Season</h2>
            <div className="flex gap-2">
              <input
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                placeholder="e.g. Season 2 — Stampede Verdict"
                className="flex-1 h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />
              <button
                type="button"
                onClick={handleRotateSeason}
                className="px-4 h-10 rounded-[8px] bg-[#151515] text-[#FFD600] border border-[#FFD600] font-display text-sm font-extrabold uppercase cursor-pointer"
              >
                Start Season
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MODERATION REPORTS */}
      {!loading && tab === "reports" && data && (
        <div className="james-card divide-y divide-[var(--border-subtle)]">
          {data.reports.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-secondary)]">No moderation reports submitted.</div>
          ) : (
            data.reports.map((r) => (
              <div key={r.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold uppercase">
                    {r.reason} • {r.status}
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    By @{r.reporter_username || "player"} • {r.details || r.target_id}
                  </div>
                </div>
                {r.status === "open" && (
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, true)}
                      className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Mark Removed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleResolveReport(r.id, false)}
                      className="px-2.5 py-1 rounded bg-[var(--bg-elevated)] font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
