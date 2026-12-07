import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { assessImageQuality } from "@/lib/image-processing";
import {
  analyzeAdvertisementPhoto,
  buildDynamicRecognitionPrompt,
  evaluateStructuredVisionResponse,
} from "@/lib/ai-vision";

async function makeSharpAdImage(): Promise<Buffer> {
  const svg = `<svg width="480" height="320" xmlns="http://www.w3.org/2000/svg">
    <rect width="480" height="320" fill="#181818"/>
    <rect x="24" y="40" width="432" height="180" fill="#FFD600" stroke="#000000" stroke-width="8"/>
    <text x="50" y="115" font-family="Arial" font-size="36" font-weight="bold" fill="#151515">JAMES H. BROWN</text>
    <text x="50" y="165" font-family="Arial" font-size="24" font-weight="bold" fill="#151515">THE HEAVY HITTERS IN INJURY LAW</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

describe("JAMES GO — Advertisement Recognition Pipeline (Section 3)", () => {
  const thresholds = { auto_verify: 0.82, manual_review: 0.45 };

  it("rejects severely blurred or pitch-black images before AI calls", async () => {
    const blankYellow = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 255, g: 214, b: 0 } },
    })
      .jpeg()
      .toBuffer();
    const blankQuality = await assessImageQuality(blankYellow);
    expect(blankQuality.suitable).toBe(false);
    expect(blankQuality.isBlurryOrBlank).toBe(true);

    const pitchBlack = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 3, g: 3, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    const darkQuality = await assessImageQuality(pitchBlack);
    expect(darkQuality.suitable).toBe(false);
    expect(darkQuality.isTooDark).toBe(true);

    const result = await analyzeAdvertisementPhoto(blankYellow, "bus_shelter", { quality: blankQuality });
    expect(result.parsed.verificationStatus).toBe("rejected");
    expect(result.parsed.suitableForVerification).toBe(false);
  });

  it("verifies valid James H. Brown stationary & roaming ads with corroborating text", async () => {
    const sharpImg = await makeSharpAdImage();
    const quality = await assessImageQuality(sharpImg);
    expect(quality.suitable).toBe(true);

    // Valid roaming wrapped bus
    const busRes = await analyzeAdvertisementPhoto(sharpImg, "wrapped_bus", {
      quality,
      customRunner: async () =>
        JSON.stringify({
          isJamesAdvertisement: true,
          confidence: 0.95,
          advertisementType: "wrapped_bus",
          encounterType: "roaming",
          campaignVariant: "transit_justice",
          visibleText: ["James H. Brown", "The Heavy Hitters in Injury Law"],
          fleetNumber: "CT-8124",
          appearsScreenshotOrReuse: false,
          suitableForVerification: true,
          verificationStatus: "verified",
          reviewRequired: false,
          reason: "Clear full-body wrapped bus sighting.",
        }),
    });
    expect(busRes.parsed.verificationStatus).toBe("verified");
    expect(busRes.parsed.encounterType).toBe("roaming");
    expect(busRes.parsed.advertisementType).toBe("wrapped_bus");

    // Valid stationary shopping centre ad
    const mallRes = await analyzeAdvertisementPhoto(sharpImg, "shopping_centre_ad", {
      quality,
      customRunner: async () =>
        JSON.stringify({
          isJamesAdvertisement: true,
          confidence: 0.91,
          advertisementType: "shopping_centre_ad",
          encounterType: "roaming", // intentionally wrong from model — server MUST correct to stationary!
          campaignVariant: "injury_law_team",
          visibleText: ["James H. Brown", "Injury Lawyers"],
          fleetNumber: null,
          appearsScreenshotOrReuse: false,
          suitableForVerification: true,
          verificationStatus: "verified",
          reviewRequired: false,
          reason: "Mall directory ad.",
        }),
    });
    expect(mallRes.parsed.verificationStatus).toBe("verified");
    expect(mallRes.parsed.encounterType).toBe("stationary"); // server-enforced!
  });

  it("refuses auto-verify on yellow-only guesses with no readable brand text and rejects unrelated ads & screenshots", () => {
    // Yellow-only false positive guard -> downgraded from verified to manual_review
    const yellowOnly = evaluateStructuredVisionResponse(
      {
        isJamesAdvertisement: true,
        confidence: 0.9,
        advertisementType: "bus_side",
        encounterType: "roaming",
        campaignVariant: "heavy_hitters",
        visibleText: ["CONSTRUCTION AHEAD"],
        fleetNumber: null,
        appearsScreenshotOrReuse: false,
        suitableForVerification: true,
        verificationStatus: "verified",
        reviewRequired: false,
        reason: "Yellow sign",
      },
      thresholds
    );
    expect(yellowOnly.verificationStatus).toBe("manual_review");
    expect(yellowOnly.reviewRequired).toBe(true);

    // Unrelated advertisement -> rejected
    const unrelated = evaluateStructuredVisionResponse(
      {
        isJamesAdvertisement: false,
        confidence: 0.12,
        advertisementType: null,
        encounterType: null,
        campaignVariant: null,
        visibleText: ["Joe's Pizza Calgary"],
        fleetNumber: null,
        appearsScreenshotOrReuse: false,
        suitableForVerification: true,
        verificationStatus: "rejected",
        reviewRequired: false,
        reason: "Unrelated local restaurant ad.",
      },
      thresholds
    );
    expect(unrelated.verificationStatus).toBe("rejected");

    // Screenshot / monitor photo -> rejected even if high confidence
    const screenshot = evaluateStructuredVisionResponse(
      {
        isJamesAdvertisement: true,
        confidence: 0.98,
        advertisementType: "roadside_billboard",
        encounterType: "stationary",
        campaignVariant: "heavy_hitters",
        visibleText: ["James H. Brown", "Injury Lawyers"],
        fleetNumber: null,
        appearsScreenshotOrReuse: true,
        suitableForVerification: true,
        verificationStatus: "verified",
        reviewRequired: false,
        reason: "Monitor pixels visible",
      },
      thresholds
    );
    expect(screenshot.verificationStatus).toBe("rejected");
  });

  it("builds dynamic recognition prompt containing all stationary & roaming formats without facial recognition", async () => {
    const prompt = await buildDynamicRecognitionPrompt("train_lrt_ad");
    expect(prompt).toContain("shopping_centre_ad");
    expect(prompt).toContain("train_lrt_ad");
    expect(prompt).toContain("wrapped_bus");
    expect(prompt).toContain("wrapped_train");
    expect(prompt).toContain("NEVER use facial recognition");
    expect(prompt).toContain("NEVER rely solely on a yellow/black color scheme");
  });
});
