"use client";

import React, { useEffect, useState } from "react";
import { X, Smartphone, Share, Download, CheckCircle2, Camera, MapPin, Bell, ShieldCheck } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [platformTab, setPlatformTab] = useState<"ios" | "android">("ios");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standalone));
    if (/android/i.test(navigator.userAgent)) setPlatformTab("android");

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (!open) return null;

  const triggerNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88vh] overflow-y-auto james-card-dark p-5 border-2 border-[#FFD600] space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#FFD600] flex items-center gap-1">
              <Smartphone className="w-3.5 h-3.5" /> Installable Mobile PWA
            </span>
            <h2 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
              Install JAMES GO On Your Phone
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close installation guide"
            className="h-8 w-8 rounded-full bg-zinc-800 text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isStandalone && (
          <div className="p-3 rounded-[8px] bg-emerald-950/70 border border-emerald-500 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>JAMES GO is already running in Standalone Home Screen mode!</span>
          </div>
        )}

        {deferredPrompt && (
          <button
            type="button"
            onClick={triggerNativeInstall}
            className="w-full h-11 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" /> Install JAMES GO Now
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5 bg-[#151515] p-1 rounded-[8px]">
          <button
            type="button"
            onClick={() => setPlatformTab("ios")}
            className={`py-2 rounded-[6px] text-xs font-bold uppercase cursor-pointer ${
              platformTab === "ios" ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400"
            }`}
          >
            iPhone (Safari)
          </button>
          <button
            type="button"
            onClick={() => setPlatformTab("android")}
            className={`py-2 rounded-[6px] text-xs font-bold uppercase cursor-pointer ${
              platformTab === "android" ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400"
            }`}
          >
            Android (Chrome)
          </button>
        </div>

        {platformTab === "ios" ? (
          <ol className="space-y-2.5 text-xs text-zinc-300 list-decimal list-inside">
            <li>
              Open JAMES GO in <strong>Safari</strong> (iOS requires Safari for Home Screen installation).
            </li>
            <li>
              Tap the <strong className="inline-flex items-center gap-1 text-[#FFD600]"><Share className="w-3 h-3" /> Share</strong> button at the bottom of Safari.
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
            </li>
            <li>
              Launch <strong>JAMES GO</strong> from your Home Screen icon for full-screen standalone play and persistent login.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-xs text-zinc-300 list-decimal list-inside">
            <li>Open JAMES GO in <strong>Chrome</strong> or <strong>Edge</strong> over HTTPS.</li>
            <li>Tap the <strong>Install JAMES GO</strong> prompt banner, or open the three-dot browser menu.</li>
            <li>Tap <strong>Install App</strong> (or <strong>Add to Home screen</strong>) and confirm.</li>
            <li>Launch directly from your Android app drawer with full camera, haptics, and standalone UI.</li>
          </ol>
        )}

        <div className="p-3 rounded-[8px] bg-[#151515] border border-zinc-800 space-y-1.5 text-[11px] text-zinc-400">
          <div className="font-bold text-white uppercase tracking-wider text-[10px]">
            Mobile Permissions & Platform Notes
          </div>
          <p className="flex items-start gap-1.5">
            <Camera className="w-3.5 h-3.5 text-[#FFD600] shrink-0 mt-0.5" />
            <span><strong>Camera:</strong> Requires HTTPS (or localhost). Gallery upload always works as fallback.</span>
          </p>
          <p className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#FFD600] shrink-0 mt-0.5" />
            <span><strong>Location:</strong> Strictly optional and fuzzed (~350 m) — never runs in the background.</span>
          </p>
          <p className="flex items-start gap-1.5">
            <Bell className="w-3.5 h-3.5 text-[#FFD600] shrink-0 mt-0.5" />
            <span><strong>Notifications:</strong> In-app real-time alerts work everywhere; iOS Web Push requires Home Screen install (iOS 16.4+).</span>
          </p>
          <p className="flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#27AE60] shrink-0 mt-0.5" />
            <span><strong>Offline & Auth:</strong> App shell caches offline; HttpOnly session cookie persists across launches for 14 days.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
