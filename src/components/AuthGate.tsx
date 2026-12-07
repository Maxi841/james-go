"use client";

import React, { useState } from "react";
import { ShieldAlert, ArrowRight, Eye, Lock, UserPlus, LogIn, Scale } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { useApp } from "./AppProvider";

export function AuthGate() {
  const { refreshSession, demoModeAllowed, enterDemoMode, showToast } = useApp();
  const [mode, setMode] = useState<"login" | "register">("register");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [safetyAccepted, setSafetyAccepted] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "register" && !safetyAccepted) {
      setError("Please acknowledge the Safe Gameplay reminder before creating your account.");
      return;
    }
    setBusy(true);
    try {
      const url = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register"
          ? { email, username, displayName, password, safetyAcknowledged: safetyAccepted }
          : { identifier, password };

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      showToast(
        mode === "register" ? "Welcome to JAMES GO!" : "Welcome back!",
        mode === "register" ? "Starter abilities added to your inventory." : "Signed in securely.",
        "success"
      );
      await refreshSession();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#151515] text-white flex flex-col justify-between">
      {/* Top Alberta Caution Accent Bar */}
      <div className="h-2 w-full alberta-stripe" />

      <main className="w-full max-w-md mx-auto px-5 py-8 flex-1 flex flex-col justify-center">
        <div className="mb-6">
          <BrandMark />
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight mt-4 leading-[0.95]">
            JUSTICE IS <span className="text-[#FFD600]">EVERYWHERE.</span>
          </h1>
          <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
            Spot, photograph, verify, and collect real-world James H. Brown ads across Alberta with your private Law Firm.
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-[#202020] border border-[#333333] rounded-[10px] p-5 shadow-xl">
          <div className="grid grid-cols-2 gap-1.5 bg-[#151515] p-1 rounded-[8px] mb-5">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-[6px] text-xs font-bold uppercase tracking-wider transition ${
                mode === "register" ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400 hover:text-white"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-[6px] text-xs font-bold uppercase tracking-wider transition ${
                mode === "login" ? "bg-[#FFD600] text-[#151515]" : "text-zinc-400 hover:text-white"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" ? (
              <>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@alberta.ca"
                    className="w-full h-11 px-3.5 rounded-[8px] bg-[#151515] border border-[#383838] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="heavy_hitter"
                      className="w-full h-11 px-3 rounded-[8px] bg-[#151515] border border-[#383838] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex M."
                      className="w-full h-11 px-3 rounded-[8px] bg-[#151515] border border-[#383838] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                  Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@alberta.ca or heavy_hitter"
                  className="w-full h-11 px-3.5 rounded-[8px] bg-[#151515] border border-[#383838] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
                className="w-full h-11 px-3.5 rounded-[8px] bg-[#151515] border border-[#383838] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
              />
            </div>

            {mode === "register" && (
              <label className="flex items-start gap-2.5 p-3 rounded-[8px] bg-[#151515] border border-amber-500/35 cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyAccepted}
                  onChange={(e) => setSafetyAccepted(e.target.checked)}
                  className="mt-0.5 accent-[#FFD600] h-4 w-4 shrink-0"
                />
                <span className="text-xs text-zinc-300 leading-snug">
                  <strong className="text-[#FFD600] inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" /> Safe Play Pledge:
                  </strong>{" "}
                  I will only photograph advertisements while safely stationary from lawful public spaces — never while driving, cycling, or approaching moving vehicles.
                </span>
              </label>
            )}

            {error && (
              <div className="p-3 rounded-[8px] bg-red-950/70 border border-red-700 text-xs text-red-200 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-[8px] bg-[#FFD600] hover:bg-[#f0c800] active:scale-[0.99] text-[#151515] font-display text-lg font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Processing..." : mode === "register" ? "Enter The Hunt" : "Sign In"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {demoModeAllowed && (
            <div className="mt-4 pt-4 border-t border-[#333333]">
              <button
                type="button"
                onClick={enterDemoMode}
                className="w-full h-11 rounded-[8px] bg-[#2A2A2A] hover:bg-[#333333] border border-[#444444] text-zinc-100 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#FFD600]" />
                Explore Demo Mode (Synthetic Alberta Data)
              </button>
              <p className="text-[11px] text-zinc-500 text-center mt-1.5">
                Demo data is completely isolated and never mixed with real player discoveries.
              </p>
            </div>
          )}
        </div>

        {/* Unofficial Fan Game Notice & Privacy Summary */}
        <div className="mt-5 flex items-start gap-2.5 text-[11px] text-zinc-500 leading-relaxed">
          <Scale className="w-4 h-4 shrink-0 text-zinc-400 mt-0.5" />
          <p>
            <strong className="text-zinc-300">Unofficial Fan Game:</strong> JAMES GO is an independent social game inspired by an Alberta inside joke and is not affiliated with or endorsed by James H. Brown Injury Lawyers or any transit authority. Private accounts & EXIF-stripped photos by default.
          </p>
        </div>
      </main>

      <footer className="px-5 py-3 border-t border-[#242424] text-center text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
        <Lock className="w-3 h-3" /> Private-by-default multiplayer • Alberta, Canada
      </footer>
    </div>
  );
}
