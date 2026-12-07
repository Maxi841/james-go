"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Home,
  Map as MapIcon,
  Camera,
  BookOpen,
  Users,
  Bell,
  Shield,
  Settings,
  AlertTriangle,
  WifiOff,
  Smartphone,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { AuthGate } from "./AuthGate";
import { BrandMark } from "./BrandMark";
import { InstallGuideModal } from "./InstallGuideModal";
import { HomeView, type AppRoute } from "./views/HomeView";
import { CaptureView } from "./views/CaptureView";
import { MapView } from "./views/MapView";
import { JamesdexView } from "./views/JamesdexView";
import { LawFirmView } from "./views/LawFirmView";
import {
  AchievementsView,
  ChallengesView,
  NotificationsView,
  ProfileSettingsView,
  StoreView,
} from "./views/SecondaryViews";
import { AdminView } from "./views/AdminView";

export function GameShell() {
  const { loading, user, demoMode, exitDemoMode, unreadNotifications, pendingReviews, isOnline, toast } = useApp();
  const [route, setRoute] = useState<AppRoute>("home");
  const [installOpen, setInstallOpen] = useState(false);
  const [captureCategoryHint, setCaptureCategoryHint] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setRoute("home");
    }
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#151515] text-white flex flex-col items-center justify-center gap-4">
        <BrandMark />
        <div className="h-1 w-32 rounded-full bg-zinc-800 overflow-hidden">
          <div className="h-full w-1/2 bg-[#FFD600] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Clearly Labelled Demo Mode Isolation Banner (Section 27) */}
      {demoMode && (
        <div className="bg-[#FFD600] text-[#151515] px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 truncate">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Demo Mode • Synthetic Data</span>
            <span className="hidden sm:inline">Demo Mode — Synthetic Alberta Sample Data (Not Real Verifications)</span>
          </span>
          <button
            type="button"
            onClick={exitDemoMode}
            className="px-2 py-0.5 rounded bg-[#151515] text-[#FFD600] shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      )}

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="bg-red-700 text-white px-3 py-1 text-center text-[11px] font-bold flex items-center justify-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5" /> Offline Mode — Cached interface active. Reconnect to verify captures.
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur border-b border-[var(--border-subtle)]">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRoute("home")}
            className="cursor-pointer text-left"
            aria-label="Go to Home Dashboard"
          >
            <BrandMark />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInstallOpen(true)}
              className="h-9 px-2.5 rounded-[8px] border border-[var(--border-subtle)] hover:border-[#FFD600] flex items-center gap-1 text-[11px] font-bold uppercase transition cursor-pointer"
              aria-label="Install Mobile App"
            >
              <Smartphone className="w-4 h-4 text-[#FFD600]" />
              <span className="hidden sm:inline">Install</span>
            </button>

            {user.role === "admin" && !demoMode && (
              <button
                type="button"
                onClick={() => setRoute("admin")}
                className={`relative h-9 w-9 rounded-[8px] border flex items-center justify-center transition cursor-pointer ${
                  route === "admin"
                    ? "bg-[#FFD600] text-[#151515] border-[#FFD600]"
                    : "border-[var(--border-subtle)] hover:border-[#FFD600]"
                }`}
                aria-label="Admin Console"
              >
                <Shield className="w-4 h-4" />
                {pendingReviews > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {pendingReviews}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setRoute("notifications")}
              className={`relative h-9 w-9 rounded-[8px] border flex items-center justify-center transition cursor-pointer ${
                route === "notifications"
                  ? "bg-[#FFD600] text-[#151515] border-[#FFD600]"
                  : "border-[var(--border-subtle)] hover:border-[#FFD600]"
              }`}
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-[#FFD600] text-[#151515] text-[9px] font-extrabold flex items-center justify-center">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setRoute("profile")}
              className={`h-9 w-9 rounded-[8px] border flex items-center justify-center transition cursor-pointer ${
                route === "profile"
                  ? "bg-[#FFD600] text-[#151515] border-[#FFD600]"
                  : "border-[var(--border-subtle)] hover:border-[#FFD600]"
              }`}
              aria-label="Profile & Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Live Toast Overlay */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-24 inset-x-4 z-50 max-w-md mx-auto pointer-events-none"
          >
            <div
              className={`p-3 rounded-[8px] shadow-xl border-2 text-white ${
                toast.tone === "error"
                  ? "bg-red-950 border-red-500"
                  : toast.tone === "success"
                  ? "bg-[#12261A] border-[#27AE60]"
                  : "bg-[#151515] border-[#FFD600]"
              }`}
            >
              <div className="font-display text-base font-extrabold uppercase tracking-wide text-[#FFD600]">
                {toast.title}
              </div>
              {toast.body && <div className="text-xs text-zinc-200 mt-0.5">{toast.body}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 pt-4 pb-safe">
        {route === "home" && <HomeView onNavigate={setRoute} />}
        {route === "map" && (
          <MapView
            onReconfirmCapture={(catSlug) => {
              setCaptureCategoryHint(catSlug);
              setRoute("capture");
            }}
          />
        )}
        {route === "capture" && (
          <CaptureView
            initialCategorySlug={captureCategoryHint}
            onGoAdmin={() => setRoute("admin")}
          />
        )}
        {route === "jamesdex" && <JamesdexView />}
        {route === "firm" && <LawFirmView />}
        {route === "challenges" && <ChallengesView />}
        {route === "achievements" && <AchievementsView />}
        {route === "store" && <StoreView />}
        {route === "notifications" && <NotificationsView />}
        {route === "profile" && <ProfileSettingsView />}
        {route === "admin" && <AdminView />}
      </main>

      <InstallGuideModal open={installOpen} onClose={() => setInstallOpen(false)} />

      {/* Mobile-First 5-Destination Bottom Navigation Bar (Section 18) */}
      <nav
        aria-label="Primary Navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#151515] border-t border-[#2E2E2E] text-zinc-400"
        style={{ paddingBottom: "var(--safe-bottom)" }}
      >
        <div className="max-w-4xl mx-auto h-16 px-2 grid grid-cols-5 items-center">
          <NavItem
            icon={Home}
            label="Home"
            active={route === "home"}
            onClick={() => setRoute("home")}
          />
          <NavItem
            icon={MapIcon}
            label="Map"
            active={route === "map"}
            onClick={() => setRoute("map")}
          />

          {/* Emphasized Center Capture Button */}
          <div className="flex items-center justify-center -mt-6">
            <button
              type="button"
              onClick={() => setRoute("capture")}
              aria-label="Capture James"
              className={`h-14 w-14 rounded-[14px] flex flex-col items-center justify-center shadow-lg border-4 border-[#151515] transition active:scale-95 cursor-pointer ${
                route === "capture"
                  ? "bg-white text-[#151515] ring-2 ring-[#FFD600]"
                  : "bg-[#FFD600] text-[#151515] hover:bg-[#f2cb00]"
              }`}
            >
              <Camera className="w-6 h-6 stroke-[2.4]" />
            </button>
          </div>

          <NavItem
            icon={BookOpen}
            label="Jamesdex"
            active={route === "jamesdex"}
            onClick={() => setRoute("jamesdex")}
          />
          <NavItem
            icon={Users}
            label="Law Firm"
            active={route === "firm"}
            onClick={() => setRoute("firm")}
          />
        </div>
      </nav>
    </div>
  );
}

function NavItem({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-[8px] transition cursor-pointer ${
        active ? "text-[#FFD600]" : "text-zinc-400 hover:text-white"
      }`}
    >
      <Icon className="w-5 h-5" />
      <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
    </button>
  );
}
