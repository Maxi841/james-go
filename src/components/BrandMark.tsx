"use client";

import React from "react";

/**
 * Original JAMES GO crest and wordmark — uses legal-themed scales & shield iconography
 * in Alberta highway yellow (#FFD600) and obsidian (#151515).
 * Unofficial fan game; does not reproduce or imply endorsement by any law firm.
 */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 44 44"
        className="h-9 w-9 shrink-0"
        aria-hidden="true"
      >
        <rect width="44" height="44" rx="8" fill="#151515" />
        <rect x="2" y="2" width="40" height="40" rx="6" fill="none" stroke="#FFD600" strokeWidth="2" />
        <path
          d="M22 7 L34 11.5 V23 C34 30.5 28.8 35 22 37.5 C15.2 35 10 30.5 10 23 V11.5 Z"
          fill="#242424"
          stroke="#FFD600"
          strokeWidth="1.8"
        />
        <rect x="20.75" y="13" width="2.5" height="16.5" rx="1" fill="#FFD600" />
        <rect x="13.5" y="16" width="17" height="2" rx="1" fill="#FFD600" />
        <path d="M15 18 L12.5 24 H17.5 Z" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M29 18 L26.5 24 H31.5 Z" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinejoin="round" />
        <rect x="17" y="29" width="10" height="2.6" rx="1" fill="#FFD600" />
      </svg>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-2xl font-extrabold tracking-wide uppercase flex items-center gap-1">
            <span className="text-[var(--text-primary)]">JAMES</span>
            <span className="bg-[#FFD600] text-[#151515] px-1.5 py-0.5 rounded-[4px] text-xl leading-none">
              GO
            </span>
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-secondary)] mt-0.5">
            The Alberta Hunt
          </div>
        </div>
      )}
    </div>
  );
}
