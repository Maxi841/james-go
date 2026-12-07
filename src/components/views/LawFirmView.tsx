"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Users,
  Trophy,
  Zap,
  Shield,
  Copy,
  RefreshCw,
  Plus,
  KeyRound,
  Gavel,
  Swords,
  Crown,
  UserMinus,
  VolumeX,
  Ban,
  Award,
  CheckCircle2,
  X,
  History,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { RARITY_META } from "@/lib/game-config";
import { formatRelativeTime } from "@/lib/utils";
import { playGavelSound } from "@/lib/sound-fx";
import type { InventoryItem, MultiplayerInteraction, Rarity } from "@/lib/types";
import { DEMO_INTERACTIONS, DEMO_INVENTORY, DEMO_LAW_FIRM, DEMO_LEADERBOARD } from "@/lib/demo-data";

const LEADERBOARD_OPTIONS = [
  { id: "weekly_xp", label: "Weekly XP", unit: "XP" },
  { id: "monthly_xp", label: "Monthly XP", unit: "XP" },
  { id: "lifetime_xp", label: "Lifetime XP", unit: "XP" },
  { id: "unique_ads", label: "Unique Ads", unit: "Ads" },
  { id: "rare_ads", label: "Rare Ads", unit: "Rare" },
  { id: "legendary_ads", label: "Legendary Ads", unit: "Leg." },
  { id: "mythical_ads", label: "Mythical Ads", unit: "Myth." },
  { id: "virtual_james", label: "Virtual James", unit: "Pts" },
  { id: "territory_score", label: "Territory", unit: "Inf." },
  { id: "achievements", label: "Achievements", unit: "Badges" },
  { id: "jamesdex", label: "Jamesdex %", unit: "%" },
] as const;

export function LawFirmView() {
  const { user, firms, activeFirmId, setActiveFirmId, demoMode, realtimeVersion, refreshSession, showToast } = useApp();

  const [subTab, setSubTab] = useState<"leaderboard" | "virtual_james" | "territories" | "members">("leaderboard");
  const [lbCategory, setLbCategory] = useState<string>("weekly_xp");

  // Create / Join state
  const [showCreateJoin, setShowCreateJoin] = useState(false);
  const [newFirmName, setNewFirmName] = useState("");
  const [newFirmDesc, setNewFirmDesc] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Active firm data
  const [firmDetail, setFirmDetail] = useState<{
    firm: {
      id: string;
      name: string;
      description: string;
      memberRole: "partner" | "member";
      participateVirtualJames: boolean;
      territoryEnabled: boolean;
      inviteCode: string | null;
    };
    members: Array<{
      userId: string;
      username: string;
      displayName: string;
      role: "partner" | "member";
      level: number;
      rankTitle: string;
      lifetimeXp: number;
      uniqueAds?: number;
      jamesdexCount?: number;
      muted: boolean;
      blocked: boolean;
      participateVirtualJames: boolean;
    }>;
    activity: Array<{
      id: string;
      display_name: string;
      category_name: string;
      city: string;
      rarity: Rarity;
      xp_awarded: number;
      verified_at: string;
    }>;
    season: { name: string; season_number: number; ends_at: string } | null;
    pastSeasons?: Array<{ id: string; name: string; season_number: number; status: string; ends_at: string }>;
    territories: Array<{
      id: string;
      ad_title: string;
      city: string;
      rarity: Rarity;
      owner_name: string;
      influence_value: number;
      claim_count: number;
    }>;
    firmStats: { total_captures: number; unique_ads: number; total_xp: number } | null;
    groupMilestones?: Array<{
      slug: string;
      title: string;
      description: string;
      progress: number;
      target: number;
      unlocked: boolean;
    }>;
  } | null>(null);

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const [standings, setStandings] = useState<Array<Record<string, unknown>>>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [interactions, setInteractions] = useState<MultiplayerInteraction[]>([]);
  const [immunityExpiresAt, setImmunityExpiresAt] = useState<string | null>(null);
  const [rivalryStats, setRivalryStats] = useState<
    Array<{ rivalName: string; sent: number; received: number; blocked: number }>
  >([]);

  // Virtual James launch form
  const [selectedAbility, setSelectedAbility] = useState<string>("jamesd");
  const [targetUserId, setTargetUserId] = useState<string>("");
  const [abilityNote, setAbilityNote] = useState<string>("");

  const loadFirmData = useCallback(async () => {
    if (!activeFirmId) {
      setFirmDetail(null);
      return;
    }

    if (demoMode) {
      setFirmDetail({
        firm: {
          id: DEMO_LAW_FIRM.id,
          name: DEMO_LAW_FIRM.name,
          description: DEMO_LAW_FIRM.description,
          memberRole: "partner",
          participateVirtualJames: true,
          territoryEnabled: true,
          inviteCode: DEMO_LAW_FIRM.inviteCode || "JGO-DEMO01",
        },
        members: DEMO_LEADERBOARD.map((m, idx) => ({
          userId: m.userId,
          username: m.username,
          displayName: m.displayName,
          role: idx === 1 ? "partner" : "member",
          level: m.level,
          rankTitle: m.rankTitle,
          lifetimeXp: m.lifetimeXp,
          muted: false,
          blocked: false,
          participateVirtualJames: true,
        })),
        activity: [
          {
            id: "da-1",
            display_name: "Jordan Patel",
            category_name: "Digital Billboard",
            city: "Edmonton",
            rarity: "epic",
            xp_awarded: 450,
            verified_at: new Date(Date.now() - 35 * 60000).toISOString(),
          },
          {
            id: "da-2",
            display_name: "Priya Grewal",
            category_name: "Fully Wrapped Bus",
            city: "Calgary",
            rarity: "legendary",
            xp_awarded: 750,
            verified_at: new Date(Date.now() - 2 * 3600000).toISOString(),
          },
        ],
        season: {
          name: "Season 1 — The Alberta Hunt (Demo)",
          season_number: 1,
          ends_at: new Date(Date.now() + 5 * 86400000).toISOString(),
        },
        territories: [
          {
            id: "dt-1",
            ad_title: "Digital Billboard — Edmonton (Demo Sample)",
            city: "Edmonton",
            rarity: "epic",
            owner_name: "Jordan Patel",
            influence_value: 400,
            claim_count: 2,
          },
          {
            id: "dt-2",
            ad_title: "Roadside Billboard — Calgary (Demo Sample)",
            city: "Calgary",
            rarity: "rare",
            owner_name: "Alex Mercer (Demo)",
            influence_value: 300,
            claim_count: 1,
          },
        ],
        firmStats: { total_captures: 57, unique_ads: 32, total_xp: 48020 },
        pastSeasons: [
          {
            id: "demo-s1",
            name: "Season 1 — The Alberta Hunt (Demo)",
            season_number: 1,
            status: "active",
            ends_at: new Date(Date.now() + 5 * 86400000).toISOString(),
          },
        ],
        groupMilestones: [
          { slug: "m1", title: "First Firm Exhibit", description: "Verify 1 ad inside the firm.", progress: 1, target: 1, unlocked: true },
          { slug: "m2", title: "Full Docket", description: "Collect 10 verified captures as a firm.", progress: 10, target: 10, unlocked: true },
          { slug: "m3", title: "Alberta Jurisdiction", description: "Sightings across 3 Alberta communities.", progress: 3, target: 3, unlocked: true },
          { slug: "m4", title: "Shared Exhibit Vault", description: "Collect half of all ad categories collectively.", progress: 5, target: 7, unlocked: false },
        ],
      });
      setInventory(DEMO_INVENTORY);
      setInteractions(DEMO_INTERACTIONS);
      setRivalryStats([
        { rivalName: "Jordan Patel", sent: 4, received: 5, blocked: 2 },
        { rivalName: "Priya Grewal", sent: 3, received: 2, blocked: 1 },
      ]);
      const lbRes = await fetch(`/api/firms/${activeFirmId}/leaderboard?category=${lbCategory}`);
      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setStandings(lbData.standings || []);
      }
      return;
    }

    const [detailRes, lbRes, intRes] = await Promise.all([
      fetch(`/api/firms/${activeFirmId}`),
      fetch(`/api/firms/${activeFirmId}/leaderboard?category=${lbCategory}`),
      fetch(`/api/interactions?firmId=${activeFirmId}`),
    ]);

    if (detailRes.ok) {
      const d = await detailRes.json();
      setFirmDetail(d);
      const otherMembers = (d.members || []).filter((m: { userId: string }) => m.userId !== user?.id);
      if (otherMembers.length > 0 && !otherMembers.some((m: { userId: string }) => m.userId === targetUserId)) {
        setTargetUserId(otherMembers[0].userId);
      }
    }
    if (lbRes.ok) {
      const l = await lbRes.json();
      setStandings(l.standings || []);
    }
    if (intRes.ok) {
      const i = await intRes.json();
      setInventory(i.inventory || []);
      setInteractions(i.interactions || []);
      setImmunityExpiresAt(i.immunityExpiresAt || null);
      setRivalryStats(i.rivalryStats || []);
    }
  }, [activeFirmId, lbCategory, demoMode, user?.id, targetUserId]);

  useEffect(() => {
    loadFirmData();
  }, [loadFirmData, realtimeVersion]);

  const handleCreateFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoMode) {
      showToast("Demo Mode", "Exit Demo Mode and sign in to create a real Law Firm.", "info");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/firms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFirmName, description: newFirmDesc, territoryEnabled: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("Could Not Create Firm", data.error || "Invalid details.", "error");
        return;
      }
      showToast("Law Firm Founded!", `Invite code: ${data.firm.inviteCode}`, "success");
      setNewFirmName("");
      setNewFirmDesc("");
      setShowCreateJoin(false);
      await refreshSession();
      setActiveFirmId(data.firm.id);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (demoMode) {
      showToast("Demo Mode", "Sign in with a real account to join a Law Firm.", "info");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/firms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: joinCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("Join Failed", data.error || "Invalid invite code.", "error");
        return;
      }
      showToast("Joined Law Firm!", `Welcome to ${data.firmName}!`, "success");
      setJoinCode("");
      setShowCreateJoin(false);
      await refreshSession();
      setActiveFirmId(data.firmId);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLaunchAbility = async () => {
    if (!activeFirmId) return;
    if (demoMode) {
      showToast("Demo Mode", "Sign in to battle friends with real Virtual James abilities!", "info");
      return;
    }
    const needsTarget = selectedAbility === "jamesd" || selectedAbility === "double_damages";
    const res = await fetch("/api/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "use",
        firmId: activeFirmId,
        abilitySlug: selectedAbility,
        targetUserId: needsTarget ? targetUserId : null,
        note: abilityNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast("Ability Blocked", data.error || "Could not use ability.", "error");
      return;
    }
    showToast("ABILITY ACTIVATED!", data.message, "success");
    setAbilityNote("");
    await loadFirmData();
    await refreshSession();
  };

  const handleDefend = async (interactionId: string, abilitySlug: "objection" | "counterclaim" | "case_dismissed") => {
    if (demoMode) {
      showToast("Demo Mode", "Exit Demo Mode to play live defensive cards.", "info");
      return;
    }
    const res = await fetch("/api/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "defend", interactionId, abilitySlug }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast("Defense Failed", data.error || "Unable to defend.", "error");
      return;
    }
    playGavelSound();
    showToast("OBJECTION SUSTAINED!", data.message, "success");
    await loadFirmData();
  };

  const handleFirmAction = async (payload: Record<string, unknown>) => {
    if (!activeFirmId || demoMode) return;
    const res = await fetch(`/api/firms/${activeFirmId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast("Action Failed", data.error || "Not allowed.", "error");
      return;
    }
    if (data.inviteCode) {
      showToast("Invite Code Regenerated", `New code: ${data.inviteCode}`, "success");
    } else {
      showToast("Updated", "Law Firm preferences saved.", "success");
    }
    await loadFirmData();
    await refreshSession();
  };

  const activeMetricKey: Record<string, string> = {
    weekly_xp: "weeklyXp",
    monthly_xp: "monthlyXp",
    lifetime_xp: "lifetimeXp",
    unique_ads: "uniqueAds",
    rare_ads: "rareAds",
    legendary_ads: "legendaryAds",
    mythical_ads: "mythicalAds",
    virtual_james: "virtualJamesScore",
    territory_score: "territoryScore",
    achievements: "achievementsCount",
    jamesdex: "jamesdexPercent",
  };
  const activeOption = LEADERBOARD_OPTIONS.find((o) => o.id === lbCategory) || LEADERBOARD_OPTIONS[0];

  // Empty state: No Law Firm yet OR user clicked Create/Join
  if (firms.length === 0 || showCreateJoin) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold uppercase">Private Law Firms</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Create an invite-only group with friends or enter a partner&apos;s invite code.
            </p>
          </div>
          {firms.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCreateJoin(false)}
              className="text-xs font-bold text-[#FFD600] underline cursor-pointer"
            >
              Back to Firm
            </button>
          )}
        </div>

        <form onSubmit={handleCreateFirm} className="james-card p-4 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-extrabold uppercase">
            <Plus className="w-5 h-5 text-[#FFD600]" /> Found a New Law Firm
          </div>
          <input
            type="text"
            required
            minLength={3}
            maxLength={48}
            value={newFirmName}
            onChange={(e) => setNewFirmName(e.target.value)}
            placeholder="e.g. The Heavy Hitters, Brown & Associates..."
            className="w-full h-11 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
          />
          <input
            type="text"
            maxLength={200}
            value={newFirmDesc}
            onChange={(e) => setNewFirmDesc(e.target.value)}
            placeholder="Short firm motto or city rivalry (optional)"
            className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-base font-extrabold uppercase tracking-wider cursor-pointer"
          >
            {submitting ? "Creating..." : "Create Private Law Firm"}
          </button>
        </form>

        <form onSubmit={handleJoinFirm} className="james-card p-4 space-y-3">
          <div className="flex items-center gap-2 font-display text-lg font-extrabold uppercase">
            <KeyRound className="w-5 h-5 text-[#27AE60]" /> Join via Invitation Code
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="JGO-XXXXXX"
              className="flex-1 h-11 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono uppercase tracking-wider"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-5 h-11 rounded-[8px] bg-[#151515] text-[#FFD600] border border-[#FFD600] font-display text-base font-extrabold uppercase tracking-wider cursor-pointer"
            >
              Join
            </button>
          </div>
        </form>
      </div>
    );
  }

  const incomingActive = interactions.filter(
    (i) => i.targetId === user?.id && i.status === "active"
  );
  const otherMembers = (firmDetail?.members || []).filter((m) => m.userId !== user?.id);

  return (
    <div className="space-y-4">
      {/* Law Firm Header & Switcher */}
      <div className="james-card-dark p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600]">
                Private Law Firm
              </span>
              {firmDetail?.firm.memberRole === "partner" && (
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                  Partner
                </span>
              )}
            </div>
            {firms.length > 1 ? (
              <select
                value={activeFirmId || ""}
                onChange={(e) => setActiveFirmId(e.target.value)}
                className="mt-1 bg-transparent font-display text-2xl font-extrabold uppercase text-white focus:outline-none"
              >
                {firms.map((f) => (
                  <option key={f.id} value={f.id} className="bg-[#151515] text-white">
                    {f.name}
                  </option>
                ))}
              </select>
            ) : (
              <h1 className="font-display text-2xl font-extrabold uppercase text-white truncate mt-0.5">
                {firmDetail?.firm.name || firms[0]?.name}
              </h1>
            )}
            <p className="text-xs text-zinc-400 mt-0.5">{firmDetail?.firm.description}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateJoin(true)}
            className="px-2.5 py-1.5 rounded-[6px] bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 shrink-0 cursor-pointer"
          >
            + New / Join
          </button>
        </div>

        {/* Invite Code Bar (Partner visible) */}
        {firmDetail?.firm.inviteCode && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] bg-[#151515] border border-zinc-800">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">Private Invite Code</div>
              <div className="font-mono text-sm font-bold text-[#FFD600] tracking-widest">
                {firmDetail.firm.inviteCode}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(firmDetail.firm.inviteCode || "");
                  showToast("Copied!", "Share this private invite code with friends.", "success");
                }}
                className="h-8 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
              {!demoMode && (
                <button
                  type="button"
                  onClick={() => handleFirmAction({ action: "regenerate_invite" })}
                  className="h-8 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-300 flex items-center gap-1 cursor-pointer"
                  aria-label="Regenerate invite code"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sub-navigation inside Law Firm */}
        <div className="grid grid-cols-4 gap-1 bg-[#151515] p-1 rounded-[8px]">
          {[
            { id: "leaderboard", label: "Ranks", icon: Trophy },
            { id: "virtual_james", label: "James'd", icon: Zap },
            { id: "territories", label: "Turf", icon: Shield },
            { id: "members", label: "Roster", icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id as typeof subTab)}
                className={`py-2 rounded-[6px] text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1 transition cursor-pointer ${
                  subTab === tab.id ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUBTAB 1: 11-CATEGORY LEADERBOARDS */}
      {subTab === "leaderboard" && (
        <div className="space-y-3">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {LEADERBOARD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLbCategory(opt.id)}
                className={`px-3 py-1.5 rounded-[6px] text-xs font-bold shrink-0 transition cursor-pointer ${
                  lbCategory === opt.id
                    ? "bg-[#151515] text-[#FFD600] border border-[#FFD600]"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Podium (Top 3) */}
          {standings.length >= 2 && (
            <div className="grid grid-cols-3 gap-2 items-end pt-2">
              {[standings[1], standings[0], standings[2]].map((entry, pos) => {
                if (!entry) return <div key={pos} />;
                const isFirst = pos === 1;
                const val = Number(entry[activeMetricKey[lbCategory]] || 0);
                return (
                  <div
                    key={String(entry.userId)}
                    className={`james-card p-3 text-center ${
                      isFirst ? "border-2 border-[#FFD600] -mt-2 bg-[#1F1C0D] text-white" : ""
                    }`}
                  >
                    {isFirst && <Crown className="w-4 h-4 text-[#FFD600] mx-auto mb-1" />}
                    <div className="font-display text-lg font-extrabold">
                      #{String(entry.rank)}
                    </div>
                    <div className="text-xs font-bold truncate mt-0.5">{String(entry.displayName)}</div>
                    <div className="font-display text-xl font-extrabold text-[#FFD600] mt-1">
                      {val.toLocaleString()}{" "}
                      <span className="text-[10px] font-sans uppercase text-zinc-400">{activeOption.unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Standings Table */}
          <div className="james-card divide-y divide-[var(--border-subtle)]">
            {standings.map((row) => {
              const isMe = row.userId === user?.id;
              const val = Number(row[activeMetricKey[lbCategory]] || 0);
              return (
                <div
                  key={String(row.userId)}
                  className={`p-3 flex items-center justify-between gap-3 ${
                    isMe ? "bg-[#FFD600]/10" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-display text-xl font-extrabold w-7 text-center text-[#FFD600]">
                      #{String(row.rank)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">
                        {String(row.displayName)} {isMe && <span className="text-[10px] text-[#FFD600]">(You)</span>}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Lvl {String(row.level)} • {String(row.rankTitle)}
                      </div>
                    </div>
                  </div>
                  <div className="font-display text-xl font-extrabold shrink-0">
                    {val.toLocaleString()}{" "}
                    <span className="text-[10px] font-sans uppercase text-[var(--text-secondary)]">
                      {activeOption.unit}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: VIRTUAL JAMES'D MULTIPLAYER */}
      {subTab === "virtual_james" && (
        <div className="space-y-4">
          {immunityExpiresAt && (
            <div className="p-3 rounded-[8px] bg-violet-950/60 border border-violet-500 text-xs text-violet-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-violet-400 shrink-0" />
              <span>
                <strong>Legal Immunity Active</strong> until {new Date(immunityExpiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
              </span>
            </div>
          )}

          {/* Incoming Active Strikes — Defend Now! */}
          {incomingActive.length > 0 && (
            <div className="space-y-2">
              <h2 className="font-display text-lg font-extrabold uppercase text-red-500 flex items-center gap-1.5">
                <Gavel className="w-4 h-4" /> Incoming Virtual James! Defend Now
              </h2>
              {incomingActive.map((inc) => (
                <div key={inc.id} className="james-card p-3.5 border-2 border-red-500/80 space-y-2.5">
                  <p className="text-sm font-bold">{inc.message}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleDefend(inc.id, "objection")}
                      className="px-3 py-1.5 rounded-[6px] bg-[#FFD600] text-[#151515] text-xs font-extrabold uppercase cursor-pointer"
                    >
                      Use Objection! ({inventory.find((i) => i.abilitySlug === "objection")?.quantity || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDefend(inc.id, "counterclaim")}
                      className="px-3 py-1.5 rounded-[6px] bg-emerald-600 text-white text-xs font-extrabold uppercase cursor-pointer"
                    >
                      Counterclaim ({inventory.find((i) => i.abilitySlug === "counterclaim")?.quantity || 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDefend(inc.id, "case_dismissed")}
                      className="px-3 py-1.5 rounded-[6px] bg-blue-600 text-white text-xs font-extrabold uppercase cursor-pointer"
                    >
                      Case Dismissed ({inventory.find((i) => i.abilitySlug === "case_dismissed")?.quantity || 0})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Launch Virtual Ability Deck */}
          <div className="james-card p-4 space-y-3">
            <h2 className="font-display text-lg font-extrabold uppercase flex items-center gap-1.5">
              <Swords className="w-4 h-4 text-[#FFD600]" /> Virtual Ability Deck
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Playful digital interactions between consenting Law Firm members — never punitive, never physical.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {inventory
                .filter((item) => !["defense", "counter", "cancel"].includes(item.definition.effectType))
                .map((item) => {
                  const selected = selectedAbility === item.abilitySlug;
                  return (
                    <button
                      key={item.abilitySlug}
                      type="button"
                      onClick={() => setSelectedAbility(item.abilitySlug)}
                      className={`p-2.5 rounded-[8px] border text-left transition cursor-pointer ${
                        selected
                          ? "border-[#FFD600] bg-[#FFD600]/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${RARITY_META[item.definition.rarity].badgeClass}`}>
                          {item.definition.rarity}
                        </span>
                        <span className="text-xs font-extrabold">×{item.quantity}</span>
                      </div>
                      <div className="font-display text-base font-extrabold uppercase mt-1">
                        {item.definition.name}
                      </div>
                      <p className="text-[10px] text-[var(--text-secondary)] line-clamp-2">
                        {item.definition.description}
                      </p>
                    </button>
                  );
                })}
            </div>

            {(selectedAbility === "jamesd" || selectedAbility === "double_damages") && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Target Firm Member
                </label>
                {otherMembers.length > 0 ? (
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-medium"
                  >
                    {otherMembers.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.displayName} (Lvl {m.level}) {!m.participateVirtualJames ? "— Opted Out" : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-[var(--text-secondary)]">
                    Invite a friend using your Law Firm code to send targeted Virtual James abilities!
                  </p>
                )}
              </div>
            )}

            <input
              type="text"
              maxLength={120}
              value={abilityNote}
              onChange={(e) => setAbilityNote(e.target.value)}
              placeholder="Optional playful callout (e.g. 'Spotted the wrapped bus on 17th Ave!')"
              className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />

            <button
              type="button"
              disabled={
                !demoMode &&
                (selectedAbility === "jamesd" || selectedAbility === "double_damages") &&
                !targetUserId
              }
              onClick={handleLaunchAbility}
              className="w-full h-11 rounded-[8px] bg-[#FFD600] disabled:opacity-50 text-[#151515] font-display text-base font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4" /> Activate Ability
            </button>
          </div>

          {/* Rivalry Stats & Interaction History */}
          {rivalryStats.length > 0 && (
            <div className="james-card p-4 space-y-2">
              <h3 className="font-display text-base font-extrabold uppercase">Firm Rivalry Stats</h3>
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {rivalryStats.map((r) => (
                  <div key={r.rivalName} className="py-2 flex items-center justify-between">
                    <span className="font-bold">{r.rivalName}</span>
                    <span className="text-[var(--text-secondary)]">
                      Sent: <strong>{r.sent}</strong> • Received: <strong>{r.received}</strong> • Blocked: <strong>{r.blocked}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="james-card p-4 space-y-2">
            <h3 className="font-display text-base font-extrabold uppercase">Recent Virtual Rulings</h3>
            {interactions.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No virtual interactions filed in this firm yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {interactions.slice(0, 10).map((item) => (
                  <div key={item.id} className="py-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${RARITY_META[item.abilityRarity].badgeClass}`}>
                        {item.abilityName}
                      </span>
                      <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)]">
                        {item.status} • {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="font-medium">{item.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 3: TERRITORIES & ACTIVITY FEED */}
      {subTab === "territories" && (
        <div className="space-y-4">
          {firmDetail?.season && (
            <div className="james-card p-4 border-l-4 border-l-violet-500">
              <div className="text-[10px] font-bold uppercase tracking-widest text-violet-400">
                Active Weekly Territory Season
              </div>
              <h2 className="font-display text-xl font-extrabold uppercase mt-0.5">
                {firmDetail.season.name}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                Virtual stationary territories only — roaming buses & trains are never claimable. Fictional turf; does not represent physical ownership.
              </p>
            </div>
          )}

          <div className="james-card p-4 space-y-2.5">
            <h3 className="font-display text-base font-extrabold uppercase">Claimed Stationary Territories</h3>
            {firmDetail?.territories && firmDetail.territories.length > 0 ? (
              <div className="divide-y divide-[var(--border-subtle)]">
                {firmDetail.territories.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold truncate">{t.ad_title}</div>
                      <div className="text-[var(--text-secondary)]">
                        Held by <strong>{t.owner_name}</strong> • {t.claim_count} claim(s)
                      </div>
                    </div>
                    <span className="font-display text-lg font-extrabold text-violet-400 shrink-0">
                      +{t.influence_value}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                No stationary advertisements claimed in this season yet. Capture a verified stationary ad with approximate GPS to claim the first territory!
              </p>
            )}
          </div>

          <div className="james-card p-4 space-y-2.5">
            <h3 className="font-display text-base font-extrabold uppercase">Live Firm Activity Feed</h3>
            {firmDetail?.activity && firmDetail.activity.length > 0 ? (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {firmDetail.activity.map((act) => (
                  <div key={act.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <strong>{act.display_name}</strong> captured <strong>{act.category_name}</strong> ({act.city})
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {formatRelativeTime(act.verified_at)}
                      </div>
                    </div>
                    <span className="font-bold text-[#FFD600]">+{act.xp_awarded} XP</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">No verified captures recorded in this firm yet.</p>
            )}
          </div>

          {/* Group Achievements & Shared Collection Milestones */}
          {firmDetail?.groupMilestones && firmDetail.groupMilestones.length > 0 && (
            <div className="james-card p-4 space-y-2.5">
              <h3 className="font-display text-base font-extrabold uppercase flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#FFD600]" /> Group Achievements & Shared Milestones
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {firmDetail.groupMilestones.map((gm) => (
                  <div
                    key={gm.slug}
                    className={`p-2.5 rounded-[8px] border text-xs ${
                      gm.unlocked
                        ? "border-[#27AE60] bg-[#27AE60]/10"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span className="inline-flex items-center gap-1">
                        {gm.unlocked && <CheckCircle2 className="w-3.5 h-3.5 text-[#27AE60]" />}
                        {gm.title}
                      </span>
                      <span className="text-[10px] font-mono">
                        {gm.progress}/{gm.target}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{gm.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Competition & Season History */}
          {firmDetail?.pastSeasons && firmDetail.pastSeasons.length > 0 && (
            <div className="james-card p-4 space-y-2">
              <h3 className="font-display text-base font-extrabold uppercase flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#FFD600]" /> Season Competition History
              </h3>
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {firmDetail.pastSeasons.map((s) => (
                  <div key={s.id} className="py-2 flex items-center justify-between">
                    <span className="font-bold">#{s.season_number} — {s.name}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--bg-elevated)]">
                      {s.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: ROSTER & MEMBER PROFILES */}
      {subTab === "members" && firmDetail && (
        <div className="space-y-3">
          <div className="james-card p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold">Virtual James Participation</div>
              <p className="text-xs text-[var(--text-secondary)]">
                Opt in or out of receiving Virtual James abilities in this Law Firm.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                handleFirmAction({
                  action: "toggle_participation",
                  participateVirtualJames: !firmDetail.firm.participateVirtualJames,
                })
              }
              className={`px-3 py-1.5 rounded-[6px] text-xs font-bold uppercase cursor-pointer ${
                firmDetail.firm.participateVirtualJames
                  ? "bg-[#27AE60] text-white"
                  : "bg-zinc-700 text-zinc-200"
              }`}
            >
              {firmDetail.firm.participateVirtualJames ? "Opted In" : "Opted Out"}
            </button>
          </div>

          <div className="james-card divide-y divide-[var(--border-subtle)]">
            {firmDetail.members.map((m) => (
              <div key={m.userId} className="p-3.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMemberId(m.userId)}
                  className="min-w-0 text-left flex-1 cursor-pointer hover:opacity-85"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold truncate underline decoration-dotted underline-offset-2">
                      {m.displayName}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--bg-elevated)]">
                      {m.role}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    @{m.username} • Lvl {m.level} {m.rankTitle}
                  </div>
                </button>

                {m.userId !== user?.id && !demoMode && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      title={m.muted ? "Unmute member" : "Mute member"}
                      onClick={() =>
                        handleFirmAction({
                          action: "block_or_mute",
                          targetUserId: m.userId,
                          status: m.blocked ? "blocked" : "accepted",
                          muted: !m.muted,
                        })
                      }
                      className={`p-2 rounded-[6px] border text-xs cursor-pointer ${
                        m.muted ? "border-amber-500 text-amber-500" : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <VolumeX className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title={m.blocked ? "Unblock member" : "Block Virtual James from member"}
                      onClick={() =>
                        handleFirmAction({
                          action: "block_or_mute",
                          targetUserId: m.userId,
                          status: m.blocked ? "accepted" : "blocked",
                          muted: m.muted,
                        })
                      }
                      className={`p-2 rounded-[6px] border text-xs cursor-pointer ${
                        m.blocked ? "border-red-500 text-red-500" : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                    {firmDetail.firm.memberRole === "partner" && (
                      <button
                        type="button"
                        title="Remove from Law Firm"
                        onClick={() => handleFirmAction({ action: "remove_member", targetUserId: m.userId })}
                        className="p-2 rounded-[6px] border border-[var(--border-subtle)] hover:border-red-500 text-[var(--text-secondary)] hover:text-red-500 cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Member Profile Drawer Modal */}
      {selectedMemberId && firmDetail && (() => {
        const mem = firmDetail.members.find((x) => x.userId === selectedMemberId);
        if (!mem) return null;
        return (
          <div
            onClick={() => setSelectedMemberId(null)}
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm james-card-dark p-5 border-2 border-[#FFD600] space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600]">
                    Law Firm Member Profile • {mem.role}
                  </span>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
                    {mem.displayName}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    @{mem.username} • Lvl {mem.level} {mem.rankTitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMemberId(null)}
                  className="h-8 w-8 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
                  aria-label="Close member profile"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-[8px] bg-[#151515]">
                  <div className="font-display text-xl font-extrabold text-[#FFD600]">
                    {mem.lifetimeXp.toLocaleString()}
                  </div>
                  <div className="text-[10px] uppercase text-zinc-400">XP</div>
                </div>
                <div className="p-2.5 rounded-[8px] bg-[#151515]">
                  <div className="font-display text-xl font-extrabold text-white">
                    {mem.uniqueAds ?? "—"}
                  </div>
                  <div className="text-[10px] uppercase text-zinc-400">Unique Ads</div>
                </div>
                <div className="p-2.5 rounded-[8px] bg-[#151515]">
                  <div className="font-display text-xl font-extrabold text-emerald-400">
                    {mem.jamesdexCount ?? "—"}
                  </div>
                  <div className="text-[10px] uppercase text-zinc-400">Cards</div>
                </div>
              </div>

              {mem.userId !== user?.id && mem.participateVirtualJames && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetUserId(mem.userId);
                    setSelectedMemberId(null);
                    setSubTab("virtual_james");
                  }}
                  className="w-full h-10 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-base font-extrabold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-4 h-4" /> Send Virtual James
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
