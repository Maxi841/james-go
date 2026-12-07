"use client";

import React, { useEffect, useState } from "react";
import {
  Target,
  Award,
  ShoppingBag,
  Bell,
  Settings,
  Coins,
  CheckCircle2,
  Flame,
  Trash2,
  LogOut,
  Moon,
  Sun,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Grid3X3,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { RARITY_META } from "@/lib/game-config";
import type { BingoBoard, NotificationItem, Rarity, StoreItem } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

// ============================================================================
// 1. CHALLENGES & 3x3 JAMES BINGO
// ============================================================================
export function ChallengesView() {
  const { demoMode, realtimeVersion } = useApp();
  const [challenges, setChallenges] = useState<
    Array<{
      id: string;
      slug: string;
      title: string;
      description: string;
      cadence: "daily" | "weekly" | "event";
      progress: number;
      goalTarget: number;
      rewardXp: number;
      rewardCoins: number;
      completed: boolean;
    }>
  >([]);
  const [bingo, setBingo] = useState<BingoBoard | null>(null);
  const [events, setEvents] = useState<
    Array<{ id: string; name: string; description: string; xpMultiplier: number; coinMultiplier: number; endsAt: string }>
  >([]);

  useEffect(() => {
    fetch(`/api/challenges${demoMode ? "?demo=true" : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setChallenges(data.challenges || []);
          setBingo(data.bingo || null);
          setEvents(data.events || []);
        }
      })
      .catch(() => undefined);
  }, [demoMode, realtimeVersion]);

  const completedLineCells = new Set<number>(bingo?.completedLines.flat() || []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold uppercase">Challenges & James Bingo</h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Completable through ordinary daily routines — no speed pressure or unsafe travel streaks.
        </p>
      </div>

      {/* Special Events */}
      {events.map((ev) => (
        <div key={ev.id} className="p-4 rounded-[10px] bg-[#1F1C0D] border border-[#FFD600]/60 text-white">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#FFD600]">
            <Flame className="w-3.5 h-3.5" /> Active Special Event • {ev.xpMultiplier}× XP • {ev.coinMultiplier}× Coins
          </div>
          <h2 className="font-display text-2xl font-extrabold uppercase mt-1">{ev.name}</h2>
          <p className="text-xs text-zinc-300 mt-1">{ev.description}</p>
        </div>
      ))}

      {/* 3x3 James Bingo */}
      {bingo && (
        <section className="james-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600] flex items-center gap-1">
                <Grid3X3 className="w-3.5 h-3.5" /> Weekly 3×3 Board • {bingo.weekKey}
              </span>
              <h2 className="font-display text-xl font-extrabold uppercase">James Bingo</h2>
            </div>
            <div className="text-right text-xs">
              <div className="font-bold text-[#27AE60]">{bingo.completedLines.length} Line(s)</div>
              <div className="text-[10px] text-[var(--text-secondary)]">+250 XP/line • +750 full</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {bingo.squares.map((sq) => {
              const inLine = completedLineCells.has(sq.index);
              return (
                <div
                  key={sq.index}
                  className={`p-2.5 min-h-[78px] rounded-[8px] border-2 flex flex-col items-center justify-center text-center transition ${
                    inLine
                      ? "bg-[#FFD600] text-[#151515] border-[#151515]"
                      : sq.completed
                      ? "bg-[#27AE60]/15 border-[#27AE60] text-[var(--text-primary)]"
                      : "bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {sq.completed && <CheckCircle2 className="w-4 h-4 mb-1 shrink-0" />}
                  <span className="text-[11px] font-extrabold uppercase leading-tight">{sq.label}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Daily & Weekly Challenges */}
      {(["daily", "weekly"] as const).map((cadence) => {
        const subset = challenges.filter((c) => c.cadence === cadence);
        if (subset.length === 0) return null;
        return (
          <section key={cadence} className="space-y-2.5">
            <h2 className="font-display text-lg font-extrabold uppercase flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#FFD600]" /> {cadence} Challenges
            </h2>
            {subset.map((ch) => {
              const pct = Math.min(100, Math.round((ch.progress / ch.goalTarget) * 100));
              return (
                <div key={ch.id} className="james-card p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-extrabold uppercase">{ch.title}</h3>
                      <p className="text-xs text-[var(--text-secondary)]">{ch.description}</p>
                    </div>
                    <div className="text-right text-[11px] font-bold shrink-0">
                      <div className="text-[#FFD600]">+{ch.rewardXp} XP</div>
                      <div className="text-[var(--text-secondary)]">+{ch.rewardCoins} Coins</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${ch.completed ? "bg-[#27AE60]" : "bg-[#FFD600]"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold">
                      {ch.completed ? "DONE" : `${ch.progress}/${ch.goalTarget}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

// ============================================================================
// 2. ACHIEVEMENTS LIBRARY
// ============================================================================
export function AchievementsView() {
  const { demoMode, realtimeVersion } = useApp();
  const [items, setItems] = useState<
    Array<{
      id: string;
      slug: string;
      name: string;
      description: string;
      rarity: Rarity;
      progress: number;
      requirementTarget: number;
      rewardXp: number;
      rewardCoins: number;
      unlocked: boolean;
      unlockedAt: string | null;
      unlockRatePercent?: number;
    }>
  >([]);

  useEffect(() => {
    fetch(`/api/achievements${demoMode ? "?demo=true" : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setItems(data.achievements || []);
      })
      .catch(() => undefined);
  }, [demoMode, realtimeVersion]);

  const unlockedCount = items.filter((i) => i.unlocked).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold uppercase">Achievements</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {unlockedCount} of {items.length} collectible courtroom badges earned
          </p>
        </div>
        <span className="font-display text-2xl font-extrabold text-[#FFD600]">
          {items.length ? Math.round((unlockedCount / items.length) * 100) : 0}%
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((a) => {
          const meta = RARITY_META[a.rarity];
          const pct = Math.min(100, Math.round((a.progress / a.requirementTarget) * 100));
          return (
            <div
              key={a.id}
              className="james-card p-3.5 space-y-2.5"
              style={{ borderColor: a.unlocked ? meta.colorHex : undefined }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-[8px] flex items-center justify-center shrink-0 ${
                      a.unlocked ? "bg-[#FFD600] text-[#151515]" : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-extrabold uppercase leading-tight truncate">
                      {a.name}
                    </h3>
                    <span className={`inline-block text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                  </div>
                </div>
                <div className="text-right text-[11px] font-bold shrink-0">
                  <div className="text-[#FFD600]">+{a.rewardXp} XP</div>
                  <div className="text-[var(--text-secondary)]">+{a.rewardCoins} C</div>
                </div>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{a.description}</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: a.unlocked ? "#27AE60" : meta.colorHex }}
                  />
                </div>
                <span className="text-[11px] font-bold">
                  {a.unlocked ? "UNLOCKED" : `${a.progress}/${a.requirementTarget}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 3. THE LEGAL DEPARTMENT STORE (FICTIONAL JAMES COINS ONLY)
// ============================================================================
export function StoreView() {
  const { user, demoMode, refreshSession, showToast } = useApp();
  const [items, setItems] = useState<StoreItem[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [buyingSlug, setBuyingSlug] = useState<string | null>(null);

  const loadStore = () => {
    fetch(`/api/store${demoMode ? "?demo=true" : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setItems(data.items || []);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    loadStore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoMode]);

  const handleBuy = async (item: StoreItem) => {
    if (demoMode) {
      showToast("Demo Mode", "Sign in to spend real earned James Coins in The Legal Department.", "info");
      return;
    }
    setBuyingSlug(item.slug);
    try {
      const res = await fetch("/api/store/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemSlug: item.slug }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("Purchase Failed", data.error || "Unable to complete purchase.", "error");
        return;
      }
      showToast("Purchased!", `${data.itemName} added to your account.`, "success");
      await refreshSession();
      loadStore();
    } finally {
      setBuyingSlug(null);
    }
  };

  const visible = filter === "all" ? items : items.filter((i) => (filter === "abilities" ? i.category === "ability" : i.category !== "ability"));

  return (
    <div className="space-y-4">
      <div className="james-card-dark p-4 flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600] flex items-center gap-1">
            <ShoppingBag className="w-3.5 h-3.5" /> Fictional In-Game Currency Only
          </span>
          <h1 className="font-display text-3xl font-extrabold uppercase text-white mt-0.5">
            The Legal Department
          </h1>
          <p className="text-xs text-zinc-400">No real-money purchases, no loot boxes — earn coins purely by playing.</p>
        </div>
        <div className="px-3.5 py-2 rounded-[8px] bg-[#242424] border border-[#FFD600]/40 text-right shrink-0">
          <div className="text-[10px] uppercase text-zinc-400">Balance</div>
          <div className="font-display text-2xl font-extrabold text-[#FFD600] flex items-center gap-1">
            <Coins className="w-5 h-5" /> {user?.jamesCoins.toLocaleString() || 0}
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {[
          { id: "all", label: "All Goods" },
          { id: "abilities", label: "Virtual Abilities" },
          { id: "cosmetics", label: "Cosmetics & Frames" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-[6px] text-xs font-bold uppercase cursor-pointer ${
              filter === tab.id
                ? "bg-[#FFD600] text-[#151515]"
                : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {visible.map((item) => {
          const meta = RARITY_META[item.rarity];
          const canAfford = (user?.jamesCoins || 0) >= item.priceCoins;
          return (
            <div key={item.id} className="james-card p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${meta.badgeClass}`}>
                    {meta.label} • {item.category.replace("_", " ")}
                  </span>
                  <span className="font-display text-lg font-extrabold flex items-center gap-1">
                    <Coins className="w-4 h-4 text-[#FFD600]" /> {item.priceCoins}
                  </span>
                </div>
                <h3 className="font-display text-xl font-extrabold uppercase mt-2">{item.name}</h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{item.description}</p>
              </div>

              <button
                type="button"
                disabled={item.owned || !canAfford || buyingSlug === item.slug}
                onClick={() => handleBuy(item)}
                className={`w-full h-10 rounded-[8px] font-display text-base font-extrabold uppercase tracking-wider transition cursor-pointer ${
                  item.owned
                    ? "bg-[#27AE60]/20 text-[#27AE60] cursor-default"
                    : canAfford
                    ? "bg-[#FFD600] hover:bg-[#f0c800] text-[#151515]"
                    : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-not-allowed"
                }`}
              >
                {item.owned
                  ? "Owned & Equipped"
                  : buyingSlug === item.slug
                  ? "Purchasing..."
                  : canAfford
                  ? `Acquire (${item.priceCoins} Coins)`
                  : `Need ${item.priceCoins} Coins`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 4. NOTIFICATIONS INBOX
// ============================================================================
export function NotificationsView() {
  const { demoMode, refreshSession } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (demoMode) {
      setItems([
        {
          id: "dn-1",
          type: "jamesd",
          title: "DOUBLE DAMAGES!",
          body: "Jordan captured an Epic Digital Billboard in Edmonton and activated Double Damages.",
          payload: {},
          readAt: null,
          createdAt: new Date(Date.now() - 45 * 60000).toISOString(),
        },
        {
          id: "dn-2",
          type: "achievement",
          title: "ACHIEVEMENT UNLOCKED: First Offence",
          body: "Earned +250 XP and +30 James Coins.",
          payload: {},
          readAt: new Date().toISOString(),
          createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        },
      ]);
      return;
    }

    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setItems(data.notifications || []);
      })
      .then(() => fetch("/api/notifications", { method: "PATCH" }))
      .then(() => refreshSession())
      .catch(() => undefined);
  }, [demoMode, refreshSession]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold uppercase flex items-center gap-2">
          <Bell className="w-5 h-5 text-[#FFD600]" /> Courtroom Alerts
        </h1>
      </div>

      {items.length === 0 ? (
        <div className="james-card p-6 text-center text-xs text-[var(--text-secondary)]">
          No notifications yet. Captures, Virtual James rulings, and level-ups will appear here.
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div
              key={n.id}
              className={`james-card p-3.5 ${!n.readAt ? "border-l-4 border-l-[#FFD600]" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-extrabold uppercase">{n.title}</span>
                <span className="text-[10px] text-[var(--text-secondary)] shrink-0">
                  {formatRelativeTime(n.createdAt)}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. PROFILE, PRIVACY & SETTINGS
// ============================================================================
export function ProfileSettingsView() {
  const { user, preferences, demoMode, visionProvider, refreshSession, logout, exitDemoMode, showToast } = useApp();
  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!user) return null;

  const updateSettings = async (payload: Record<string, unknown>) => {
    if (demoMode) {
      showToast("Demo Mode", "Sign in to persist account preferences.", "info");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await refreshSession();
        showToast("Saved", "Preferences updated.", "success");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (demoMode) {
      exitDemoMode();
      return;
    }
    const res = await fetch("/api/profile", { method: "DELETE" });
    if (res.ok) {
      showToast("Account Deleted", "Your profile and uploaded photographs have been permanently removed.", "info");
      await refreshSession();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold uppercase flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#FFD600]" /> Profile & Privacy
        </h1>
        <button
          type="button"
          onClick={logout}
          className="px-3 py-1.5 rounded-[6px] border border-[var(--border-subtle)] text-xs font-bold flex items-center gap-1.5 hover:border-red-500 hover:text-red-500 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> {demoMode ? "Exit Demo" : "Sign Out"}
        </button>
      </div>

      {/* Identity Card */}
      <div className="james-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-display text-2xl font-extrabold uppercase">{user.displayName}</div>
            <div className="text-xs text-[var(--text-secondary)]">
              @{user.username} • {user.email} • Lvl {user.level} {user.rankTitle}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded bg-[#FFD600] text-[#151515] text-xs font-extrabold uppercase">
            {user.role}
          </span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={40}
            className="flex-1 h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
          />
          <button
            type="button"
            disabled={saving || !displayName.trim()}
            onClick={() => updateSettings({ displayName })}
            className="px-4 h-10 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-sm font-extrabold uppercase cursor-pointer"
          >
            Save Name
          </button>
        </div>
      </div>

      {/* Appearance Theme Switcher */}
      <div className="james-card p-4 space-y-2.5">
        <h2 className="font-display text-base font-extrabold uppercase">Appearance</h2>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: "light", label: "Light", icon: Sun },
            { id: "dark", label: "Dark", icon: Moon },
            { id: "system", label: "System", icon: Monitor },
          ].map((t) => {
            const Icon = t.icon;
            const active = (preferences?.theme || "dark") === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => updateSettings({ preferences: { theme: t.id } })}
                className={`h-10 rounded-[8px] border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                  active ? "border-[#FFD600] bg-[#FFD600]/15" : "border-[var(--border-subtle)]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Privacy & Notification Preferences */}
      <div className="james-card p-4 space-y-3">
        <h2 className="font-display text-base font-extrabold uppercase flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#27AE60]" /> Privacy & Gameplay Controls
        </h2>

        {[
          {
            key: "allowVirtualJames",
            label: "Allow Virtual James Interactions",
            desc: "Let consenting Law Firm friends send playful Virtual James'd notifications.",
            val: preferences?.allowVirtualJames ?? true,
          },
          {
            key: "locationSharingEnabled",
            label: "Default Optional Approximate GPS",
            desc: "Always fuzzed (~350m) for stationary ads only. Never tracks live travel.",
            val: preferences?.locationSharingEnabled ?? false,
          },
          {
            key: "hapticsEnabled",
            label: "Capture Haptic Feedback",
            desc: "Subtle vibration on supported Android/mobile browsers during rare unlocks.",
            val: preferences?.hapticsEnabled ?? true,
          },
        ].map((toggle) => (
          <div key={toggle.key} className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold">{toggle.label}</div>
              <div className="text-[11px] text-[var(--text-secondary)]">{toggle.desc}</div>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ preferences: { [toggle.key]: !toggle.val } })}
              className={`px-3 py-1 rounded-[6px] text-[11px] font-bold uppercase shrink-0 cursor-pointer ${
                toggle.val ? "bg-[#27AE60] text-white" : "bg-zinc-700 text-zinc-200"
              }`}
            >
              {toggle.val ? "On" : "Off"}
            </button>
          </div>
        ))}
      </div>

      {/* AI Vision & PWA Transparency Info */}
      <div className="james-card p-4 space-y-2 text-xs text-[var(--text-secondary)]">
        <div className="font-display text-base font-extrabold uppercase text-[var(--text-primary)] flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[#FFD600]" /> AI Data Handling & PWA Notes
        </div>
        <p>
          <strong>Active Verifier:</strong> {visionProvider === "gemini" ? "Google Gemini Vision API" : "Manual Review Mode (no third-party AI transmission)"}. Uploaded photos have EXIF/GPS metadata stripped before storage and are stored privately.
        </p>
        <p className="flex items-start gap-1.5">
          <Smartphone className="w-4 h-4 shrink-0 mt-0.5 text-[#FFD600]" />
          <span>
            <strong>Install on Phone:</strong> On iOS Safari tap Share → Add to Home Screen. On Android Chrome tap the menu → Install App. Note: iOS Safari has stricter Web Push limits unless installed to the Home Screen.
          </span>
        </p>
      </div>

      {/* Permanent Account & Photo Deletion Control (Section 22) */}
      {!demoMode && (
        <div className="james-card p-4 border-red-600/50 space-y-2.5">
          <h2 className="font-display text-base font-extrabold uppercase text-red-500 flex items-center gap-1.5">
            <Trash2 className="w-4 h-4" /> Delete Account & Photographs
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Permanently erases your player profile, personal preferences, collections, and all uploaded capture photographs from storage.
          </p>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="px-4 h-9 rounded-[8px] border border-red-600 text-red-500 text-xs font-bold uppercase cursor-pointer"
            >
              Request Account Deletion
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="px-4 h-9 rounded-[8px] bg-red-600 text-white text-xs font-bold uppercase cursor-pointer"
              >
                Confirm Permanent Deletion
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 h-9 rounded-[8px] bg-[var(--bg-elevated)] text-xs font-bold uppercase cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
