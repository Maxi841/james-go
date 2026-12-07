"use client";

import React from "react";
import { RARITY_META } from "@/lib/game-config";
import type { Rarity } from "@/lib/types";

/**
 * Original vector artwork generator for Jamesdex Collectible Cards (Section 9).
 * Uses original geometric legal-themed motifs, prairie horizons, transit silhouettes,
 * and metallic rarity framing — never copies copyrighted ad graphics.
 */
export function CollectibleCardArt({
  motif,
  rarity,
  locked,
  size = "md",
}: {
  motif: string;
  rarity: Rarity;
  locked: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const accent = locked ? "#52525B" : RARITY_META[rarity].colorHex;
  const heightClass = size === "sm" ? "h-24" : size === "lg" ? "h-52" : "h-32";

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden rounded-[6px] border ${
        locked ? "bg-zinc-900 border-zinc-700" : "bg-[#151515] border-zinc-700"
      } flex items-center justify-center`}
    >
      {/* Architectural drafting grid backdrop */}
      <svg className="absolute inset-0 w-full h-full opacity-25" aria-hidden="true">
        <defs>
          <pattern id={`grid-${motif}-${size}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M 16 0 L 0 0 0 16" fill="none" stroke={accent} strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${motif}-${size})`} />
      </svg>

      {/* Alberta horizon bar */}
      <div
        className="absolute bottom-0 left-0 right-0 h-5 opacity-90"
        style={{
          background: locked
            ? "#27272A"
            : `linear-gradient(90deg, #151515 0%, ${accent} 50%, #151515 100%)`,
        }}
      />

      {/* Corner legal exhibit stamps */}
      <div className="absolute top-2 left-2 text-[9px] font-mono uppercase tracking-widest text-zinc-400">
        {locked ? "SEALED" : "EXH. AB"}
      </div>
      <div
        className="absolute top-2 right-2 h-2 w-2 rounded-full"
        style={{ backgroundColor: locked ? "#52525B" : "#FFD600" }}
      />

      {/* Original geometric emblem per motif */}
      <svg
        viewBox="0 0 120 90"
        className={`relative z-10 ${size === "lg" ? "w-40 h-32" : "w-24 h-20"} ${
          locked ? "opacity-30" : "opacity-100"
        }`}
        aria-hidden="true"
      >
        {motif === "bus" || motif === "crown_bus" ? (
          <g>
            <rect x="14" y="24" width="92" height="40" rx="6" fill="#242424" stroke="#FFD600" strokeWidth="3" />
            <rect x="20" y="30" width="24" height="14" rx="2" fill={accent} />
            <rect x="48" y="30" width="24" height="14" rx="2" fill={accent} />
            <rect x="76" y="30" width="22" height="14" rx="2" fill="#FFFFFF" opacity="0.85" />
            <rect x="20" y="49" width="78" height="7" rx="2" fill="#FFD600" />
            <circle cx="34" cy="66" r="8" fill="#151515" stroke="#FFFFFF" strokeWidth="3" />
            <circle cx="86" cy="66" r="8" fill="#151515" stroke="#FFFFFF" strokeWidth="3" />
            {motif === "crown_bus" && (
              <path d="M44 20 L50 10 L60 17 L70 10 L76 20 Z" fill="#FFD600" stroke="#151515" strokeWidth="1.5" />
            )}
          </g>
        ) : motif === "train_crown" ? (
          <g>
            <path d="M12 64 L108 64" stroke="#FFD600" strokeWidth="3" />
            <rect x="18" y="22" width="84" height="36" rx="9" fill="#242424" stroke={accent} strokeWidth="3.5" />
            <rect x="26" y="30" width="20" height="12" rx="2" fill="#FFD600" />
            <rect x="50" y="30" width="20" height="12" rx="2" fill="#FFD600" />
            <rect x="74" y="30" width="20" height="12" rx="2" fill="#FFFFFF" />
            <path d="M42 18 L48 7 L60 15 L72 7 L78 18 Z" fill="#FFD600" />
          </g>
        ) : motif === "billboard" || motif === "spark" ? (
          <g>
            <rect x="56" y="54" width="8" height="24" fill="#71717A" />
            <rect x="16" y="14" width="88" height="42" rx="4" fill="#242424" stroke="#FFD600" strokeWidth="3.5" />
            <rect x="24" y="22" width="44" height="8" rx="1.5" fill="#FFD600" />
            <rect x="24" y="35" width="72" height="5" rx="1.5" fill="#FFFFFF" opacity="0.8" />
            <rect x="24" y="44" width="52" height="4" rx="1.5" fill={accent} />
            {motif === "spark" && (
              <path d="M88 18 L82 30 H90 L84 42 L98 26 H90 L96 18 Z" fill="#FFD600" />
            )}
          </g>
        ) : motif === "building" || motif === "pillar" ? (
          <g>
            <rect x="28" y="14" width="64" height="62" rx="3" fill="#242424" stroke={accent} strokeWidth="3" />
            <rect x="36" y="22" width="48" height="20" rx="2" fill="#FFD600" />
            <rect x="42" y="28" width="36" height="4" fill="#151515" />
            <rect x="42" y="35" width="24" height="3" fill="#151515" />
            <rect x="38" y="50" width="12" height="18" fill="#3F3F46" />
            <rect x="54" y="50" width="12" height="18" fill="#3F3F46" />
            <rect x="70" y="50" width="12" height="18" fill="#3F3F46" />
          </g>
        ) : motif === "bench" ? (
          <g>
            <rect x="18" y="28" width="84" height="24" rx="3" fill="#FFD600" stroke="#151515" strokeWidth="2.5" />
            <rect x="28" y="35" width="64" height="5" fill="#151515" />
            <rect x="28" y="43" width="44" height="3" fill="#151515" />
            <rect x="14" y="54" width="92" height="7" rx="2" fill="#71717A" />
            <rect x="24" y="61" width="6" height="15" fill="#52525B" />
            <rect x="90" y="61" width="6" height="15" fill="#52525B" />
          </g>
        ) : (
          /* Scales / Shield / Golden Attorney / Nighttime Gavel */
          <g>
            <path
              d="M60 10 L92 22 V48 C92 64 78 75 60 80 C42 75 28 64 28 48 V22 Z"
              fill="#242424"
              stroke={motif === "golden_scales" ? "#FFD600" : accent}
              strokeWidth="3.5"
            />
            <rect x="57.5" y="22" width="5" height="38" rx="1" fill="#FFD600" />
            <rect x="40" y="30" width="40" height="4" rx="1" fill="#FFD600" />
            <path d="M43 34 L36 48 H50 Z" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M77 34 L70 48 H84 Z" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinejoin="round" />
            <rect x="48" y="59" width="24" height="5" rx="1.5" fill="#FFD600" />
          </g>
        )}
      </svg>

      {locked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <span className="font-display text-xs font-bold tracking-[0.2em] uppercase px-2.5 py-1 rounded bg-zinc-950/90 text-zinc-300 border border-zinc-700">
            UNDISCOVERED
          </span>
        </div>
      )}
    </div>
  );
}
