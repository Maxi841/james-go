"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AdCategory, LawFirm, PlayerPreferences, UserProfile } from "@/lib/types";
import { DEMO_LAW_FIRM, DEMO_USER } from "@/lib/demo-data";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export interface ActiveEventInfo {
  id: string;
  slug: string;
  name: string;
  description: string;
  xp_multiplier: number;
  coin_multiplier: number;
  ends_at: string;
}

interface AppContextValue {
  loading: boolean;
  user: UserProfile | null;
  preferences: PlayerPreferences | null;
  firms: LawFirm[];
  activeFirmId: string | null;
  setActiveFirmId: (id: string | null) => void;
  unreadNotifications: number;
  pendingReviews: number;
  activeEvent: ActiveEventInfo | null;
  visionProvider: "gemini" | "manual";
  demoModeAllowed: boolean;
  demoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  categories: AdCategory[];
  isOnline: boolean;
  realtimeVersion: number;
  toast: { id: number; title: string; body?: string; tone?: "success" | "warn" | "error" | "info" } | null;
  showToast: (title: string, body?: string, tone?: "success" | "warn" | "error" | "info") => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<PlayerPreferences | null>(null);
  const [firms, setFirms] = useState<LawFirm[]>([]);
  const [activeFirmId, setActiveFirmId] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [pendingReviews, setPendingReviews] = useState(0);
  const [activeEvent, setActiveEvent] = useState<ActiveEventInfo | null>(null);
  const [visionProvider, setVisionProvider] = useState<"gemini" | "manual">("manual");
  const [demoModeAllowed, setDemoModeAllowed] = useState(true);
  const [demoMode, setDemoMode] = useState(false);
  const [categories, setCategories] = useState<AdCategory[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [realtimeVersion, setRealtimeVersion] = useState(0);
  const [toast, setToast] = useState<AppContextValue["toast"]>(null);

  const showToast = useCallback(
    (title: string, body?: string, tone: "success" | "warn" | "error" | "info" = "info") => {
      const id = Date.now();
      setToast({ id, title, body, tone });
      setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 4200);
    },
    []
  );

  const applyTheme = useCallback((theme: "light" | "dark" | "system") => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "light") {
      root.classList.remove("dark");
    } else {
      const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      root.classList.toggle("dark", Boolean(prefersDark));
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setVisionProvider(data.visionProvider || "manual");
      setDemoModeAllowed(Boolean(data.demoModeAllowed));
      setActiveEvent(data.activeEvent || null);
      if (Array.isArray(data.categories)) {
        setCategories(
          data.categories.map((c: Record<string, unknown>) => ({
            id: String(c.id),
            slug: String(c.slug),
            name: String(c.name),
            encounterType: c.encounter_type as AdCategory["encounterType"],
            rarity: c.rarity as AdCategory["rarity"],
            baseXp: Number(c.base_xp),
            baseCoins: Number(c.base_coins),
            description: String(c.description || ""),
            active: Boolean(c.active),
            sortOrder: Number(c.sort_order || 0),
          }))
        );
      }

      if (data.user) {
        setDemoMode(false);
        setUser(data.user);
        setPreferences(data.preferences);
        setFirms(data.firms || []);
        setUnreadNotifications(data.unreadNotifications || 0);
        setPendingReviews(data.pendingReviews || 0);
        if (data.firms?.length > 0) {
          setActiveFirmId((prev) =>
            prev && data.firms.some((f: LawFirm) => f.id === prev) ? prev : data.firms[0].id
          );
        } else {
          setActiveFirmId(null);
        }
        applyTheme(data.preferences?.theme || "dark");
      } else {
        setUser(null);
        setPreferences(null);
        setFirms([]);
        setUnreadNotifications(0);
        setPendingReviews(0);
        applyTheme("dark");
      }
    } catch {
      // offline or transient failure
    } finally {
      setLoading(false);
    }
  }, [applyTheme]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Register Service Worker for installable PWA & track online/offline state
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Live Supabase Realtime Subscriptions (PostgreSQL Changes across all Vercel/mobile devices)
  useEffect(() => {
    if (!user || demoMode) return;
    const sb = getSupabaseBrowserClient();
    if (!sb) return;

    const channel = sb
      .channel(`james-go-live-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          setRealtimeVersion((v) => v + 1);
          refreshSession();
          const row = payload.new as { title?: string; body?: string; type?: string };
          if (row?.title) {
            showToast(
              row.title,
              row.body,
              row.type === "jamesd" ? "warn" : row.type === "review_rejected" ? "error" : "success"
            );
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "multiplayer_interactions" },
        () => {
          setRealtimeVersion((v) => v + 1);
          refreshSession();
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "capture_submissions" },
        () => {
          setRealtimeVersion((v) => v + 1);
          refreshSession();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "territory_claims" },
        () => {
          setRealtimeVersion((v) => v + 1);
        }
      )
      .subscribe();

    return () => {
      sb.removeChannel(channel);
    };
  }, [user, demoMode, refreshSession, showToast]);

  const enterDemoMode = useCallback(() => {
    if (!demoModeAllowed) return;
    setDemoMode(true);
    setUser(DEMO_USER);
    setFirms([DEMO_LAW_FIRM]);
    setActiveFirmId(DEMO_LAW_FIRM.id);
    setPreferences({
      userId: DEMO_USER.id,
      theme: "dark",
      locationSharingEnabled: false,
      hapticsEnabled: true,
      allowVirtualJames: true,
      allowPushNotifications: false,
      notifyJamesd: true,
      notifyGroupActivity: true,
      notifyTerritories: true,
      aiDisclosureAcceptedAt: new Date().toISOString(),
    });
    applyTheme("dark");
    showToast("Demo Mode Active", "Exploring isolated synthetic Alberta sample data.", "info");
  }, [demoModeAllowed, applyTheme, showToast]);

  const exitDemoMode = useCallback(() => {
    setDemoMode(false);
    setUser(null);
    setFirms([]);
    setActiveFirmId(null);
    refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    if (demoMode) {
      exitDemoMode();
      return;
    }
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setFirms([]);
    setActiveFirmId(null);
    showToast("Signed out", "See you on your next Alberta commute.", "info");
  }, [demoMode, exitDemoMode, showToast]);

  return (
    <AppContext.Provider
      value={{
        loading,
        user,
        preferences,
        firms,
        activeFirmId,
        setActiveFirmId,
        unreadNotifications,
        pendingReviews,
        activeEvent,
        visionProvider,
        demoModeAllowed,
        demoMode,
        enterDemoMode,
        exitDemoMode,
        categories,
        isOnline,
        realtimeVersion,
        toast,
        showToast,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
