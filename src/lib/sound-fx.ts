"use client";

import type { Rarity } from "./types";

const MUTE_KEY = "james_go_sound_muted";

export function isSoundMuted(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(MUTE_KEY) === "true";
}

export function setSoundMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(MUTE_KEY, muted ? "true" : "false");
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || isSoundMuted()) return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.14
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playShutterSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 880, 0, 0.05, "square", 0.08);
  playTone(ctx, 440, 0.04, 0.06, "triangle", 0.09);
}

export function playScanPulseSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 520, 0, 0.12, "sine", 0.07);
  playTone(ctx, 660, 0.11, 0.12, "sine", 0.07);
}

export function playGavelSound() {
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 180, 0, 0.12, "sawtooth", 0.14);
  playTone(ctx, 120, 0.04, 0.18, "triangle", 0.16);
}

export function playRarityRevealSound(rarity: Rarity) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const chords: Record<Rarity, number[]> = {
    common: [440, 554.37],
    uncommon: [440, 554.37, 659.25],
    rare: [523.25, 659.25, 783.99],
    epic: [523.25, 659.25, 783.99, 987.77],
    legendary: [523.25, 659.25, 783.99, 1046.5, 1318.5],
    mythical: [440, 554.37, 659.25, 880, 1108.73, 1318.5, 1760],
  };
  const notes = chords[rarity] || chords.common;
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, idx * 0.085, 0.28, rarity === "mythical" || rarity === "legendary" ? "sawtooth" : "triangle", 0.11);
  });
}
