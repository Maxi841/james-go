import { describe, expect, it } from "vitest";
import sharp from "sharp";

import { calculateLevelFromXp, resolveNearestAlbertaCity, xpRequiredForLevel } from "@/lib/game-config";
import { fuzzCoordinate, hammingDistanceHex, haversineMeters } from "@/lib/utils";
import { AiVerificationSchema, analyzeAdvertisementPhoto } from "@/lib/ai-vision";
import { computePerceptualHash, processImageInMemory } from "@/lib/image-processing";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase";

describe("JAMES GO — Progression, Privacy, Supabase Config & Image Pipeline", () => {
  it("computes progressive XP curve and exact Alberta legal ranks", () => {
    expect(xpRequiredForLevel(1)).toBe(0);
    expect(xpRequiredForLevel(2)).toBeGreaterThan(0);
    expect(xpRequiredForLevel(50)).toBeGreaterThan(xpRequiredForLevel(25));

    expect(calculateLevelFromXp(0).rankTitle).toBe("Legal Intern");
    expect(calculateLevelFromXp(xpRequiredForLevel(5)).rankTitle).toBe("Paralegal");
    expect(calculateLevelFromXp(xpRequiredForLevel(20)).rankTitle).toBe("Attorney");
    expect(calculateLevelFromXp(xpRequiredForLevel(50)).rankTitle).toBe("Supreme James");
    expect(calculateLevelFromXp(xpRequiredForLevel(100)).rankTitle).toBe("The Ultimate Heavy Hitter");
  });

  it("fuzzes coordinates for privacy and resolves Alberta cities accurately", () => {
    const exactLat = 51.0447123;
    const fuzzed = fuzzCoordinate(exactLat);
    expect(Math.abs(fuzzed - exactLat)).toBeLessThan(0.005);
    expect(resolveNearestAlbertaCity(51.0447, -114.0719)).toBe("Calgary");
    expect(resolveNearestAlbertaCity(53.5461, -113.4938)).toBe("Edmonton");
    expect(resolveNearestAlbertaCity(52.2681, -113.8112)).toBe("Red Deer");
    expect(resolveNearestAlbertaCity(null, null)).toBe("Alberta");
    expect(haversineMeters(51.0447, -114.0719, 51.0447, -114.0719)).toBe(0);
  });

  it("normalizes Supabase dashboard URLs to Project API URLs and reads publishable key", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.com/dashboard/project/tdtphpumwmmgbexwibno";
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";
      expect(getSupabaseUrl()).toBe("https://tdtphpumwmmgbexwibno.supabase.co");
      expect(getSupabasePublishableKey()).toBe("sb_publishable_test_key");
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
    }
  });

  it("validates structured AI output schema and never simulates approval in manual mode", async () => {
    const sample = {
      isJamesAdvertisement: true,
      confidence: 0.96,
      advertisementType: "bus_side",
      encounterType: "roaming",
      campaignVariant: "injury_law_team",
      visibleText: ["James H. Brown", "Injury Lawyers"],
      fleetNumber: null,
      verificationStatus: "verified",
      reviewRequired: false,
    };
    expect(AiVerificationSchema.parse(sample).confidence).toBe(0.96);

    const prevProvider = process.env.AI_VISION_PROVIDER;
    process.env.AI_VISION_PROVIDER = "manual";
    try {
      const svg = `<svg width="400" height="300" xmlns="http://www.w3.org/2000/svg">
        <rect width="400" height="300" fill="#181818"/>
        <rect x="20" y="30" width="360" height="160" fill="#FFD600"/>
        <text x="40" y="110" font-family="Arial" font-size="32" font-weight="bold" fill="#151515">JAMES H. BROWN</text>
      </svg>`;
      const img = await sharp(Buffer.from(svg)).jpeg().toBuffer();
      const result = await analyzeAdvertisementPhoto(img, "roadside_billboard");
      expect(result.provider).toBe("manual");
      expect(result.parsed.verificationStatus).toBe("manual_review");
      expect(result.parsed.isJamesAdvertisement).toBe(false);
    } finally {
      if (prevProvider === undefined) delete process.env.AI_VISION_PROVIDER;
      else process.env.AI_VISION_PROVIDER = prevProvider;
    }
  });

  it("strips EXIF metadata in-memory (Vercel safe), generates thumbnail, and computes stable perceptual dHash", async () => {
    const svg = `<svg width="420" height="320" xmlns="http://www.w3.org/2000/svg">
      <rect width="420" height="320" fill="#151515"/>
      <rect x="24" y="40" width="372" height="180" fill="#FFD600" stroke="#000" stroke-width="6"/>
      <text x="45" y="135" font-family="Arial" font-size="32" font-weight="bold" fill="#151515">JAMES H. BROWN</text>
    </svg>`;
    const withExif = await sharp(Buffer.from(svg))
      .withMetadata({ exif: { IFD0: { Make: "TestPhoneCamera", Software: "SecretGPS" } } })
      .jpeg()
      .toBuffer();

    const processed = await processImageInMemory(withExif, "user-abc", "cap-123");
    const strippedMeta = await sharp(processed.cleanedJpegBuffer).metadata();
    expect(strippedMeta.exif).toBeUndefined();
    expect(processed.photoStoragePath).toBe("user-abc/cap-123.jpg");
    expect(processed.thumbnailStoragePath).toBe("user-abc/cap-123_thumb.jpg");
    expect(processed.quality.suitable).toBe(true);

    const hash2 = await computePerceptualHash(processed.cleanedJpegBuffer);
    expect(hammingDistanceHex(processed.perceptualHash, hash2)).toBe(0);
  });
});
