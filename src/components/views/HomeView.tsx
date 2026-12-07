"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Camera,
  Coins,
  Trophy,
  Flame,
  Target,
  Award,
  ShoppingBag,
  Shield,
  Sparkles,
  ChevronRight,
  Users,
  BookOpen,
  Scale,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { CollectibleCardArt } from "../CollectibleCardArt";
import { RARITY_META } from "@/lib/game-config";
import type { CollectibleCard } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";
import { DEMO_CHALLENGES, DEMO_JAMESDEX, DEMO_LEADERBOARD } from "@/lib/demo-data";

export type AppRoute =
  | "home"
  | "map"
  | "capture"
  | "jamesdex"
  | "firm"
  | "challenges"
  | "achievements"
  | "store"
  | "notifications"
  | "profile"
  | "admin";

export function HomeView({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { user, firms, activeFirmId, activeEvent, demoMode, pendingReviews, realtimeVersion } = useApp();
  const [dailyChallenge, setDailyChallenge] = useState<{
    title: string;
    description: string;
    progress: number;
    goalTarget: number;
    rewardXp: number;
    completed: boolean;
  } | null>(null);
  const [recentCard, setRecentCard] = useState<CollectibleCard | null>(null);
  const [firmRank, setFirmRank] = useState<{ rank: number; total: number; weeklyXp: number } | null>(null);
  const [recentActivity, setRecentActivity] = useState<
    Array<{ id: string; display_name: string; category_name: string; city: string; rarity: string; verified_at: string }>
  >([]);

  useEffect(() => {
    if (!user) return;
    if (demoMode) {
      const dc = DEMO_CHALLENGES[0];
      setDailyChallenge({
        title: dc.title,
        description: dc.description,
        progress: dc.progress,
        goalTarget: dc.goalTarget,
        rewardXp: dc.rewardXp,
        completed: dc.completed,
      });
      setRecentCard(DEMO_JAMESDEX.find((c) => c.slug === "legendary-bus-james") || DEMO_JAMESDEX[0]);
      setFirmRank({ rank: 2, total: DEMO_LEADERBOARD.length, weeklyXp: 1850 });
      setRecentActivity([
        {
          id: "demo-act-1",
          display_name: "Jordan Patel",
          category_name: "Digital Billboard",
          city: "Edmonton",
          rarity: "epic",
          verified_at: new Date(Date.now() - 42 * 60000).toISOString(),
        },
        {
          id: "demo-act-2",
          display_name: "Priya Grewal",
          category_name: "Fully Wrapped Bus",
          city: "Calgary",
          rarity: "legendary",
          verified_at: new Date(Date.now() - 3 * 3600000).toISOString(),
        },
      ]);
      return;
    }

    fetch("/api/challenges")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const firstDaily = data?.challenges?.find((c: { cadence: string }) => c.cadence === "daily");
        if (firstDaily) setDailyChallenge(firstDaily);
      })
      .catch(() => undefined);

    fetch("/api/jamesdex")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const owned = (data?.cards || [])
          .filter((c: CollectibleCard) => c.collected)
          .sort((a: CollectibleCard, b: CollectibleCard) =>
            (b.lastCapturedAt || "").localeCompare(a.lastCapturedAt || "")
          );
        setRecentCard(owned[0] || null);
      })
      .catch(() => undefined);

    if (activeFirmId) {
      fetch(`/api/firms/${activeFirmId}/leaderboard?category=weekly_xp`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const standings = data?.standings || [];
          const mine = standings.find((s: { userId: string }) => s.userId === user.id);
          if (mine) {
            setFirmRank({ rank: mine.rank, total: standings.length, weeklyXp: mine.weeklyXp });
          }
        })
        .catch(() => undefined);

      fetch(`/api/firms/${activeFirmId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          setRecentActivity((data?.activity || []).slice(0, 3));
        })
        .catch(() => undefined);
    }
  }, [user, activeFirmId, demoMode, realtimeVersion]);

  if (!user) return null;

  const span = Math.max(1, user.nextLevelXp - user.currentLevelFloorXp);
  const pct = Math.min(100, Math.max(0, Math.round(((user.lifetimeXp - user.currentLevelFloorXp) / span) * 100)));
  const activeFirm = firms.find((f) => f.id === activeFirmId) || firms[0] || null;

  return (
    <div className="space-y-4">
      {/* Player Progression Hero Card */}
      <section className="james-card-dark p-4 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-[#FFD600]" />
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate("profile")}
              className="h-12 w-12 rounded-[10px] bg-[#FFD600] text-[#151515] flex items-center justify-center shrink-0 border-2 border-white/15 cursor-pointer"
              aria-label="Open Profile"
            >
              <Scale className="w-6 h-6 stroke-[2.2]" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide truncate text-white leading-tight">
                {user.displayName}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#FFD600] text-[#151515] shrink-0">
                  LVL {user.level}
                </span>
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider truncate">
                  {user.rankTitle}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("store")}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] bg-[#262626] border border-[#3D3D3D] hover:border-[#FFD600] transition shrink-0 cursor-pointer"
          >
            <Coins className="w-4 h-4 text-[#FFD600]" />
            <span className="font-display text-lg font-bold text-white leading-none">
              {user.jamesCoins.toLocaleString()}
            </span>
          </button>
        </div>

        {/* Animated XP Bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 mb-1.5">
            <span>{user.lifetimeXp.toLocaleString()} XP</span>
            <span>
              {Math.max(0, user.nextLevelXp - user.lifetimeXp).toLocaleString()} XP to Level {user.level + 1}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-zinc-800 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.65, ease: "easeOut" }}
              className="h-full bg-[#FFD600] rounded-full"
            />
          </div>
        </div>

        {/* Primary Gameplay CTA */}
        <button
          type="button"
          onClick={() => onNavigate("capture")}
          className="mt-4 w-full h-13 rounded-[8px] bg-[#FFD600] hover:bg-[#f2cb00] active:scale-[0.99] text-[#151515] font-display text-xl font-extrabold uppercase tracking-wider flex items-center justify-center gap-2.5 transition cursor-pointer shadow-md"
        >
          <Camera className="w-5 h-5 stroke-[2.5]" />
          Capture James Advertisement
        </button>
      </section>

      {/* Active Special Event Banner */}
      {activeEvent && (
        <button
          type="button"
          onClick={() => onNavigate("challenges")}
          className="w-full text-left p-3.5 rounded-[10px] bg-[#1D1A0B] border border-[#FFD600]/45 text-white flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-[8px] bg-[#FFD600]/20 text-[#FFD600] flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600]">
                  LIVE EVENT • {activeEvent.xp_multiplier}× XP
                </span>
              </div>
              <p className="font-display text-lg font-bold uppercase leading-tight truncate">
                {activeEvent.name}
              </p>
              <p className="text-xs text-zinc-400 truncate">{activeEvent.description}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#FFD600] shrink-0" />
        </button>
      )}

      {/* Quick Action Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate("challenges")}
          className="james-card p-3 flex flex-col items-center gap-1.5 hover:border-[#FFD600] transition cursor-pointer"
        >
          <Target className="w-5 h-5 text-[#FFD600]" />
          <span className="text-xs font-bold uppercase tracking-wide">Bingo & Quests</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("achievements")}
          className="james-card p-3 flex flex-col items-center gap-1.5 hover:border-[#FFD600] transition cursor-pointer"
        >
          <Award className="w-5 h-5 text-[#27AE60]" />
          <span className="text-xs font-bold uppercase tracking-wide">Achievements</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate("store")}
          className="james-card p-3 flex flex-col items-center gap-1.5 hover:border-[#FFD600] transition cursor-pointer"
        >
          <ShoppingBag className="w-5 h-5 text-blue-500" />
          <span className="text-xs font-bold uppercase tracking-wide">Legal Store</span>
        </button>
      </div>

      {/* Admin Review Callout (Admin Role Only) */}
      {user.role === "admin" && !demoMode && (
        <button
          type="button"
          onClick={() => onNavigate("admin")}
          className="w-full p-3.5 rounded-[10px] bg-zinc-900 border border-[#FFD600] text-white flex items-center justify-between cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#FFD600]" />
            <div className="text-left">
              <div className="text-xs font-bold uppercase tracking-wider text-[#FFD600]">
                Administration Console
              </div>
              <div className="text-xs text-zinc-300">
                {pendingReviews > 0
                  ? `${pendingReviews} capture(s) awaiting manual verification`
                  : "Manage balancing, review queue, events & seasons"}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#FFD600]" />
        </button>
      )}

      {/* Daily Challenge & Weekly Firm Standing */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="james-card p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#FFD600]" /> Daily Challenge
            </span>
            {dailyChallenge && (
              <span className="text-[11px] font-bold text-[#27AE60]">
                +{dailyChallenge.rewardXp} XP
              </span>
            )}
          </div>
          {dailyChallenge ? (
            <>
              <h2 className="font-display text-lg font-bold uppercase leading-tight">
                {dailyChallenge.title}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{dailyChallenge.description}</p>
              <div className="mt-3 flex items-center gap-2">
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    className="h-full bg-[#27AE60]"
                    style={{
                      width: `${Math.min(100, Math.round((dailyChallenge.progress / dailyChallenge.goalTarget) * 100))}%`,
                    }}
                  />
                </div>
                <span className="text-xs font-bold">
                  {dailyChallenge.progress}/{dailyChallenge.goalTarget}
                </span>
              </div>
            </>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">Complete a verified capture to track today&apos;s docket.</p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNavigate("firm")}
          className="james-card p-4 text-left hover:border-[#FFD600] transition cursor-pointer"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#FFD600]" /> Weekly Standing
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
          </div>
          {activeFirm ? (
            <>
              <h2 className="font-display text-lg font-bold uppercase leading-tight truncate">
                {activeFirm.name}
              </h2>
              {firmRank ? (
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-3xl font-extrabold text-[#FFD600]">
                    #{firmRank.rank}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    of {firmRank.total} • {firmRank.weeklyXp.toLocaleString()} Weekly XP
                  </span>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-secondary)] mt-1">Invite friends & start scoring XP.</p>
              )}
            </>
          ) : (
            <div>
              <h2 className="font-display text-lg font-bold uppercase">Join or Found a Law Firm</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Compete privately with Alberta friends on leaderboards & Virtual James&apos;d.
              </p>
            </div>
          )}
        </button>
      </div>

      {/* Recently Unlocked Jamesdex Card */}
      <section className="james-card p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#FFD600]" /> Latest Jamesdex Entry
          </span>
          <button
            type="button"
            onClick={() => onNavigate("jamesdex")}
            className="text-xs font-bold text-[#D97706] dark:text-[#FFD600] hover:underline cursor-pointer"
          >
            Open Jamesdex
          </button>
        </div>
        {recentCard ? (
          <div className="grid grid-cols-[110px_1fr] gap-3.5 items-center">
            <CollectibleCardArt motif={recentCard.artMotif} rarity={recentCard.rarity} locked={false} size="sm" />
            <div className="min-w-0">
              <span className={`inline-block text-[10px] font-bold uppercase px-2 py-0.5 rounded ${RARITY_META[recentCard.rarity].badgeClass}`}>
                {RARITY_META[recentCard.rarity].label}
              </span>
              <h3 className="font-display text-xl font-extrabold uppercase mt-1 truncate">
                {recentCard.name}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                {recentCard.flavorText}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <Sparkles className="w-4 h-4 text-[#FFD600] shrink-0" />
              No cards unlocked yet. Capture your first Alberta James sighting to start your Jamesdex!
            </div>
          </div>
        )}
      </section>

      {/* Recent Law Firm Activity */}
      <section className="james-card p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#FFD600]" /> Recent Firm Activity
          </span>
          <button
            type="button"
            onClick={() => onNavigate("firm")}
            className="text-xs font-bold text-[#D97706] dark:text-[#FFD600] hover:underline cursor-pointer"
          >
            View Firm
          </button>
        </div>
        {recentActivity.length > 0 ? (
          <div className="divide-y divide-[var(--border-subtle)]">
            {recentActivity.map((act) => (
              <div key={act.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {act.display_name}{" "}
                    <span className="font-normal text-[var(--text-secondary)]">verified</span>{" "}
                    <span className="font-bold">{act.category_name}</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {act.city} • {formatRelativeTime(act.verified_at)}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                    RARITY_META[(act.rarity as keyof typeof RARITY_META) || "common"]?.badgeClass
                  }`}
                >
                  {act.rarity}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">
            No verified captures in your Law Firm yet. Be the first on the board!
          </p>
        )}
      </section>
    </div>
  );
}
