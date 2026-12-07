"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Camera,
  SwitchCamera,
  Upload,
  MapPin,
  ShieldAlert,
  CheckCircle2,
  Clock,
  XCircle,
  Sparkles,
  Coins,
  RotateCcw,
  Zap,
  AlertTriangle,
  WifiOff,
  Volume2,
  VolumeX,
  Gavel,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { ALBERTA_CITIES, RARITY_META } from "@/lib/game-config";
import { CollectibleCardArt } from "../CollectibleCardArt";
import {
  isSoundMuted,
  playRarityRevealSound,
  playScanPulseSound,
  playShutterSound,
  setSoundMuted,
} from "@/lib/sound-fx";
import type { CaptureOutcome, Rarity } from "@/lib/types";

function AnimatedCounter({ value, prefix = "+" }: { value: number; prefix?: string }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (value <= 0) {
      setDisplay(0);
      return;
    }
    const duration = 700;
    const start = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(eased * value));
      if (t < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span>
      {prefix}
      {display.toLocaleString()}
    </span>
  );
}

const RARITY_BANNER_STYLE: Record<
  Rarity,
  { tagline: string; ringClass: string; badgeText: string }
> = {
  common: {
    tagline: "SOLID STREET EXHIBIT",
    ringClass: "border-zinc-500",
    badgeText: "COMMON VERDICT",
  },
  uncommon: {
    tagline: "TRANSIT CORRIDOR FIND",
    ringClass: "border-emerald-500",
    badgeText: "UNCOMMON VERDICT",
  },
  rare: {
    tagline: "HIGHWAY AUTHORITY SPOTTED",
    ringClass: "border-blue-500",
    badgeText: "RARE VERDICT",
  },
  epic: {
    tagline: "HIGH-VOLTAGE EXHIBIT",
    ringClass: "border-violet-500",
    badgeText: "EPIC VERDICT",
  },
  legendary: {
    tagline: "HEAVY HITTER LEGENDARY WRAP",
    ringClass: "border-amber-400",
    badgeText: "LEGENDARY VERDICT",
  },
  mythical: {
    tagline: "SUPREME ALBERTA MYTHICAL",
    ringClass: "border-red-500",
    badgeText: "MYTHICAL VERDICT",
  },
};

export function CaptureView({
  onGoAdmin,
  initialCategorySlug,
}: {
  onGoAdmin: () => void;
  initialCategorySlug?: string | null;
}) {
  const { user, preferences, categories, activeFirmId, visionProvider, demoMode, isOnline, refreshSession, showToast } =
    useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [muted, setMuted] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [categorySlug, setCategorySlug] = useState<string>(initialCategorySlug || "roadside_billboard");
  const [city, setCity] = useState<string>("Calgary");
  const [locationShared, setLocationShared] = useState<boolean>(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locStatus, setLocStatus] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>("");

  const [phase, setPhase] = useState<"capture" | "preview" | "verifying" | "result">("capture");
  const [verifyStage, setVerifyStage] = useState(0);
  const [outcome, setOutcome] = useState<CaptureOutcome | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMuted(isSoundMuted());
  }, []);

  useEffect(() => {
    if (initialCategorySlug) setCategorySlug(initialCategorySlug);
  }, [initialCategorySlug]);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async (mode: "environment" | "user" = facingMode) => {
    setCameraError(null);
    stopCamera();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraError("Live camera unavailable in this browser. Use Upload Photo below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError("Camera permission denied or no camera detected. You can upload a photo instead.");
    }
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleSnapPhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    playShutterSound();
    if (preferences?.hapticsEnabled !== false && typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(25);
      } catch {
        // unsupported
      }
    }
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 1080;
    canvas.height = video.videoHeight || 810;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `james-capture-${Date.now()}.jpg`, { type: "image/jpeg" });
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(blob));
        stopCamera();
        setPhase("preview");
      },
      "image/jpeg",
      0.88
    );
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    playShutterSound();
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    stopCamera();
    setPhase("preview");
    setErrorMsg(null);
  };

  const requestOptionalLocation = () => {
    if (!navigator.geolocation) {
      setLocStatus("Geolocation unavailable in this browser.");
      setLocationShared(false);
      return;
    }
    setLocStatus("Requesting approximate coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationShared(true);
        setLocStatus("Approximate location attached (fuzzed ~350 m for privacy).");
      },
      () => {
        setCoords(null);
        setLocationShared(false);
        setLocStatus("Location permission declined — you can still capture without sharing GPS.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const resetCapture = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setSelectedFile(null);
    setPreviewUrl(null);
    setOutcome(null);
    setErrorMsg(null);
    setNotes("");
    setPhase("capture");
  };

  const submitCapture = async () => {
    if (!selectedFile) return;
    setErrorMsg(null);

    if (demoMode) {
      setErrorMsg(
        "Demo Mode is read-only and never simulates fake AI verifications. Exit Demo Mode and sign in with a real account to submit photos."
      );
      return;
    }

    if (!isOnline) {
      try {
        localStorage.setItem(
          "james_go_offline_draft",
          JSON.stringify({ categorySlug, city, notes, savedAt: new Date().toISOString() })
        );
      } catch {
        // ignore storage quota
      }
      setErrorMsg("You are offline. Capture metadata saved as a draft — reconnect to upload.");
      return;
    }

    setPhase("verifying");
    setVerifyStage(0);
    playScanPulseSound();
    const t1 = setTimeout(() => setVerifyStage(1), 450);
    const t2 = setTimeout(() => setVerifyStage(2), 950);

    try {
      const fd = new FormData();
      fd.append("photo", selectedFile);
      fd.append("categorySlug", categorySlug);
      fd.append("city", city);
      fd.append("notes", notes);
      fd.append("idempotencyKey", `cap_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
      if (activeFirmId) fd.append("firmId", activeFirmId);
      fd.append("locationShared", locationShared ? "true" : "false");
      if (locationShared && coords) {
        fd.append("lat", String(coords.lat));
        fd.append("lng", String(coords.lng));
      }

      const res = await fetch("/api/captures", { method: "POST", body: fd });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Capture submission could not be processed.");
        setPhase("preview");
        return;
      }

      const out = data.outcome as CaptureOutcome;
      setOutcome(out);
      setPhase("result");

      if (out.verificationStatus === "verified" && out.rarity) {
        playRarityRevealSound(out.rarity);
        if (preferences?.hapticsEnabled !== false && typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            const pattern =
              out.rarity === "mythical" || out.rarity === "legendary"
                ? [50, 35, 70, 35, 110]
                : [35, 30, 65];
            navigator.vibrate(pattern);
          } catch {
            // unsupported
          }
        }
      }

      await refreshSession();
      if (out.verificationStatus === "verified") {
        showToast("JAMES DETECTED!", `+${out.xpAwarded} XP • +${out.coinsAwarded} James Coins`, "success");
      } else if (out.verificationStatus === "manual_review") {
        showToast("Queued for Manual Review", "An administrator will verify your sighting.", "info");
      }
    } catch {
      setErrorMsg("Upload failed due to a network error. Please retry.");
      setPhase("preview");
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
    }
  };

  const VERIFY_STEPS = [
    "Stripping EXIF & checking image sharpness...",
    "Running SHA-256 & 64-bit perceptual duplicate scan...",
    visionProvider === "gemini"
      ? "Analyzing James H. Brown branding & format..."
      : "Filing exhibit into Manual Verification Queue...",
  ];

  return (
    <div className="space-y-3.5">
      {/* Capture HUD Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide leading-none">
            Capture James
          </h1>
          <p className="text-[11px] font-semibold text-[var(--text-secondary)] mt-1">
            Verifier:{" "}
            <span className="text-[var(--text-primary)] font-bold">
              {visionProvider === "gemini" ? "Gemini Vision AI" : "Manual Review Mode"}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold uppercase">
              <WifiOff className="w-3 h-3" /> Offline
            </span>
          )}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="h-9 px-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-zinc-400" /> : <Volume2 className="w-4 h-4 text-[#FFD600]" />}
            <span className="hidden sm:inline">{muted ? "Muted" : "SFX On"}</span>
          </button>
        </div>
      </div>

      {/* Concise Stationary Safety Banner */}
      <div className="p-2.5 rounded-[8px] bg-[#1F1C0D] border border-[#FFD600]/45 text-[11px] text-zinc-200 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-[#FFD600] shrink-0" />
        <span>
          <strong>Stationary Only:</strong> Shoot from safe, lawful spots—never while driving or chasing transit. EXIF stripped automatically.
        </span>
      </div>

      <canvas ref={canvasRef} className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={handleFilePicked}
        className="hidden"
      />

      <AnimatePresence mode="wait">
        {/* STEP 1: Immersive Camera / Upload Viewfinder */}
        {phase === "capture" && (
          <motion.div
            key="capture-stage"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-3"
          >
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] max-h-[420px] rounded-[10px] overflow-hidden bg-[#101010] border-2 border-[#333333] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraActive ? "block" : "hidden"}`}
              />

              {/* Kinetic Yellow Radar Scan Line + Corner Brackets */}
              <div className="pointer-events-none absolute inset-4">
                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-[#FFD600]" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-[#FFD600]" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-[#FFD600]" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-[#FFD600]" />
                {cameraActive && (
                  <motion.div
                    animate={{ top: ["6%", "92%", "6%"] }}
                    transition={{ repeat: Infinity, duration: 2.8, ease: "easeInOut" }}
                    className="absolute left-2 right-2 h-0.5 bg-[#FFD600]/80 shadow-[0_0_12px_#FFD600]"
                  />
                )}
              </div>

              {/* HUD Top-left Telemetry Tag */}
              <div className="pointer-events-none absolute top-2.5 left-3 px-2 py-0.5 rounded bg-black/70 text-[9px] font-mono uppercase tracking-widest text-[#FFD600]">
                {cameraActive ? "LIVE OPTICS • READY" : "EXHIBIT SCANNER • STANDBY"}
              </div>

              {!cameraActive && (
                <div className="relative z-10 text-center px-6 max-w-xs">
                  <div className="h-14 w-14 mx-auto rounded-[10px] bg-[#FFD600]/15 border border-[#FFD600]/50 flex items-center justify-center mb-3">
                    <Camera className="w-7 h-7 text-[#FFD600]" />
                  </div>
                  <p className="font-display text-xl font-extrabold uppercase text-white tracking-wide">
                    Frame The Advertisement
                  </p>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    {cameraError || "Open your camera viewfinder or upload a photo of any Alberta James H. Brown ad."}
                  </p>
                  <div className="mt-4 flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => startCamera(facingMode)}
                      className="h-11 px-4 rounded-[8px] bg-[#FFD600] hover:bg-[#f0c800] text-[#151515] font-display text-base font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" /> Enable Live Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-11 px-4 rounded-[8px] bg-[#242424] hover:bg-[#303030] border border-zinc-700 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[#FFD600]" /> Upload Photo Instead
                    </button>
                  </div>
                </div>
              )}

              {cameraActive && (
                <div className="absolute bottom-3 inset-x-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      const next = facingMode === "environment" ? "user" : "environment";
                      setFacingMode(next);
                      startCamera(next);
                    }}
                    className="h-11 w-11 rounded-full bg-black/75 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Switch Camera"
                  >
                    <SwitchCamera className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSnapPhoto}
                    className="h-16 w-16 rounded-full bg-[#FFD600] border-4 border-[#151515] ring-2 ring-[#FFD600] flex items-center justify-center active:scale-90 transition cursor-pointer"
                    aria-label="Capture Photograph"
                  >
                    <Camera className="w-7 h-7 text-[#151515]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-11 w-11 rounded-full bg-black/75 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Upload Photo"
                  >
                    <Upload className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {visionProvider === "manual" && (
              <div className="james-card p-3 text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#FFD600] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[var(--text-primary)]">Manual Verification Active:</strong> Submitted photos enter the protected Admin Manual Review Queue rather than simulating AI approval.
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* STEP 2: Preview & Confirmation */}
        {phase === "preview" && previewUrl && (
          <motion.div
            key="preview-stage"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="space-y-3"
          >
            <div className="relative rounded-[10px] overflow-hidden border-2 border-[#FFD600] bg-black">
              <img src={previewUrl} alt="Advertisement preview" className="w-full max-h-64 object-contain" />
              <button
                type="button"
                onClick={resetCapture}
                className="absolute top-2.5 right-2.5 px-3 py-1.5 rounded-[6px] bg-black/85 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Retake
              </button>
            </div>

            <div className="james-card p-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                  Advertisement Format (Hint)
                </label>
                <select
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-medium"
                >
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.name} ({cat.encounterType === "roaming" ? "Roaming" : "Stationary"} •{" "}
                      {RARITY_META[cat.rarity].label} • {cat.baseXp} XP)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Alberta Community
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-11 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-medium"
                  >
                    {ALBERTA_CITIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    <option value="Alberta">Other Alberta Location</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Optional Map Location
                  </label>
                  <button
                    type="button"
                    onClick={requestOptionalLocation}
                    className={`w-full h-11 px-3 rounded-[8px] border text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                      locationShared
                        ? "bg-emerald-600/15 border-emerald-500 text-emerald-500"
                        : "bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-primary)]"
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                    {locationShared ? "Approx. GPS Attached" : "Attach Approx. Location"}
                  </button>
                </div>
              </div>

              {locStatus && <p className="text-[11px] text-[var(--text-secondary)]">{locStatus}</p>}

              <input
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g. Chinook CTrain platform or 17th Ave shelter)"
                className="w-full h-10 px-3 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
              />

              {errorMsg && (
                <div className="p-3 rounded-[8px] bg-red-950/75 border border-red-700 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={submitCapture}
                className="w-full h-12 rounded-[8px] bg-[#FFD600] hover:bg-[#f0c800] text-[#151515] font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-5 h-5" />
                Submit For Verification
              </button>
            </div>
          </motion.div>
        )}

        {/* STEP 3: Multi-Stage Animated Verification Scanner */}
        {phase === "verifying" && (
          <motion.div
            key="verifying-stage"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="james-card-dark p-8 text-center space-y-4 relative overflow-hidden"
          >
            <motion.div
              animate={{ x: ["-100%", "100%"] }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
              className="absolute top-0 left-0 right-0 h-1 bg-[#FFD600]"
            />
            <div className="relative h-20 w-20 mx-auto">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 1.3, ease: "linear" }}
                className="absolute inset-0 rounded-full border-4 border-[#FFD600]/20 border-t-[#FFD600]"
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <Gavel className="w-8 h-8 text-[#FFD600]" />
              </div>
            </div>
            <h2 className="font-display text-3xl font-extrabold uppercase text-[#FFD600] tracking-wider">
              Examining Exhibit...
            </h2>
            <p className="text-xs font-semibold text-zinc-300 max-w-xs mx-auto">
              {VERIFY_STEPS[Math.min(verifyStage, VERIFY_STEPS.length - 1)]}
            </p>
          </motion.div>
        )}

        {/* STEP 4: Distinctive 6-Tier Rarity Reveal Celebration */}
        {phase === "result" && outcome && (
          <motion.div
            key="result-stage"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 20 }}
            className="space-y-3"
          >
            {outcome.verificationStatus === "verified" && outcome.rarity ? (
              <div
                className={`james-card-dark p-5 border-2 relative overflow-hidden ${RARITY_BANNER_STYLE[outcome.rarity].ringClass}`}
              >
                <div
                  className="absolute top-0 left-0 right-0 h-2"
                  style={{ backgroundColor: RARITY_META[outcome.rarity].colorHex }}
                />

                {/* Rarity Tier Impact Stamp */}
                <motion.div
                  initial={{ scale: 1.35, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 18 }}
                  className="text-center pt-1"
                >
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#27AE60]/20 text-[#27AE60] text-[11px] font-extrabold uppercase tracking-widest">
                    <CheckCircle2 className="w-3.5 h-3.5" /> JAMES DETECTED!
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-400 mt-2">
                    {RARITY_BANNER_STYLE[outcome.rarity].tagline}
                  </div>
                  <h2
                    className="font-display text-4xl font-extrabold uppercase mt-0.5 tracking-wide"
                    style={{ color: RARITY_META[outcome.rarity].colorHex }}
                  >
                    {RARITY_META[outcome.rarity].label} CAPTURE
                  </h2>
                  <p className="text-sm font-semibold text-white mt-0.5">{outcome.advertisementName}</p>
                </motion.div>

                {/* Animated Counting XP & Coins */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-[8px] bg-[#242424] border border-zinc-700 text-center">
                    <div className="font-display text-3xl font-extrabold text-[#FFD600]">
                      <AnimatedCounter value={outcome.xpAwarded} /> XP
                    </div>
                    <div className="text-[10px] uppercase tracking-widest text-zinc-400">Experience</div>
                  </div>
                  <div className="p-3 rounded-[8px] bg-[#242424] border border-zinc-700 text-center">
                    <div className="font-display text-3xl font-extrabold text-white flex items-center justify-center gap-1">
                      <Coins className="w-5 h-5 text-[#FFD600]" />
                      <AnimatedCounter value={outcome.coinsAwarded} />
                    </div>
                    <div className="text-[10px] uppercase tracking-widest text-zinc-400">James Coins</div>
                  </div>
                </div>

                {/* Reward Breakdown */}
                <div className="mt-3 space-y-1 text-xs bg-[#151515] p-3 rounded-[8px] border border-zinc-800">
                  {outcome.xpBreakdown.map((item, i) => (
                    <div key={i} className="flex items-center justify-between text-zinc-300">
                      <span>{item.label}</span>
                      <span className="font-bold text-[#FFD600]">+{item.amount} XP</span>
                    </div>
                  ))}
                  {outcome.abilityAwarded && (
                    <div className="flex items-center justify-between text-emerald-400 pt-1 border-t border-zinc-800">
                      <span className="inline-flex items-center gap-1">
                        <Zap className="w-3.5 h-3.5" /> Ability Earned
                      </span>
                      <span className="font-bold">{outcome.abilityAwarded.name}</span>
                    </div>
                  )}
                  {outcome.territoryClaimed && (
                    <div className="flex items-center justify-between text-violet-400 pt-1 border-t border-zinc-800">
                      <span>Territory Status</span>
                      <span className="font-bold">CLAIMED FOR YOUR FIRM!</span>
                    </div>
                  )}
                </div>

                {/* Collectible Card Reveal with Flip-In */}
                {outcome.unlockedCollectible && (
                  <motion.div
                    initial={{ rotateY: -25, opacity: 0 }}
                    animate={{ rotateY: 0, opacity: 1 }}
                    transition={{ delay: 0.2, duration: 0.4 }}
                    className="mt-4 p-3 rounded-[8px] bg-[#151515] border border-zinc-700"
                  >
                    <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#FFD600] mb-2">
                      {outcome.isNewCollectible ? "NEW JAMESDEX ENTRY UNLOCKED!" : "UNIQUE PLACEMENT RECORDED"}
                    </div>
                    <div className="grid grid-cols-[100px_1fr] gap-3 items-center">
                      <CollectibleCardArt
                        motif={outcome.unlockedCollectible.artMotif}
                        rarity={outcome.unlockedCollectible.rarity}
                        locked={false}
                        size="sm"
                      />
                      <div>
                        <div className="font-display text-lg font-extrabold uppercase text-white">
                          {outcome.unlockedCollectible.name}
                        </div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          {outcome.unlockedCollectible.flavorText}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {outcome.leveledUp && (
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.35 }}
                    className="mt-3 p-3 rounded-[8px] bg-[#FFD600] text-[#151515] text-center font-display text-lg font-extrabold uppercase"
                  >
                    LEVEL UP! LEVEL {outcome.newLevel} — {outcome.newRankTitle}
                  </motion.div>
                )}
              </div>
            ) : outcome.verificationStatus === "manual_review" ? (
              <div className="james-card p-5 text-center space-y-3 border-2 border-[#FFD600]">
                <div className="h-14 w-14 mx-auto rounded-full bg-[#FFD600]/20 text-[#D97706] dark:text-[#FFD600] flex items-center justify-center">
                  <Clock className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-extrabold uppercase">
                  Queued For Manual Review
                </h2>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                  {outcome.reason}
                </p>
                <div className="p-2.5 rounded-[8px] bg-[var(--bg-elevated)] text-xs font-medium">
                  0 XP awarded until approved. Once verified, rewards & Jamesdex cards credit automatically.
                </div>
                {user?.role === "admin" && (
                  <button
                    type="button"
                    onClick={onGoAdmin}
                    className="w-full h-11 rounded-[8px] bg-[#151515] text-[#FFD600] font-display text-base font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Open Admin Review Queue Now
                  </button>
                )}
              </div>
            ) : (
              <div className="james-card p-5 text-center space-y-3 border-2 border-red-600">
                <div className="h-14 w-14 mx-auto rounded-full bg-red-600/20 text-red-500 flex items-center justify-center">
                  <XCircle className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-red-500">
                  Capture Not Verified
                </h2>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                  {outcome.reason}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={resetCapture}
              className="w-full h-12 rounded-[8px] bg-[#FFD600] text-[#151515] font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Camera className="w-5 h-5" /> Capture Another Sighting
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
