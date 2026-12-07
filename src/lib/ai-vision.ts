import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { getAdminDb, getSetting } from "./db";
import { isSupabaseConfigured } from "./supabase";
import { DEFAULT_AD_CATEGORIES, DEFAULT_CAMPAIGNS } from "./game-config";
import type { ImageQualityReport } from "./image-processing";

export const AiVerificationSchema = z.object({
  isJamesAdvertisement: z.boolean(),
  confidence: z.number().min(0).max(1),
  advertisementType: z.string().min(1).max(64).nullable(),
  encounterType: z.enum(["stationary", "roaming"]).nullable(),
  campaignVariant: z.string().max(80).nullable(),
  visibleText: z.array(z.string().max(120)).max(25),
  fleetNumber: z.string().max(32).nullable(),
  appearsScreenshotOrReuse: z.boolean().optional().default(false),
  suitableForVerification: z.boolean().optional().default(true),
  verificationStatus: z.enum(["verified", "manual_review", "rejected"]),
  reviewRequired: z.boolean(),
  reason: z.string().max(400).optional().default(""),
});

export type AiVerificationOutput = z.infer<typeof AiVerificationSchema>;

export interface VisionPipelineResult {
  provider: "gemini" | "manual";
  modelName: string | null;
  parsed: AiVerificationOutput;
  rawJson: unknown;
}

export type VisionModelRunner = (prompt: string, jpegBuffer: Buffer) => Promise<string>;

export function getActiveVisionProvider(): "gemini" | "manual" {
  const configured = (process.env.AI_VISION_PROVIDER || "manual").toLowerCase();
  if (configured === "gemini" && process.env.GEMINI_API_KEY?.trim()) {
    return "gemini";
  }
  return "manual";
}

async function loadActiveCatalogFromDb() {
  if (isSupabaseConfigured()) {
    try {
      const sb = getAdminDb();
      const [catRes, campRes] = await Promise.all([
        sb
          .from("advertisement_categories")
          .select("slug, name, encounter_type, description")
          .eq("active", true)
          .order("sort_order", { ascending: true }),
        sb
          .from("advertisement_campaigns")
          .select("slug, name, description")
          .eq("active", true)
          .order("name", { ascending: true }),
      ]);
      if (catRes.data && catRes.data.length > 0) {
        return {
          categories: catRes.data as Array<{
            slug: string;
            name: string;
            encounter_type: "stationary" | "roaming";
            description: string;
          }>,
          campaigns: (campRes.data || []) as Array<{ slug: string; name: string; description: string }>,
        };
      }
    } catch {
      // fallback to defaults
    }
  }
  return {
    categories: DEFAULT_AD_CATEGORIES.map((c) => ({
      slug: c.slug,
      name: c.name,
      encounter_type: c.encounterType,
      description: c.description,
    })),
    campaigns: DEFAULT_CAMPAIGNS,
  };
}

export async function buildDynamicRecognitionPrompt(submittedCategoryHint: string | null): Promise<string> {
  const { categories, campaigns } = await loadActiveCatalogFromDb();
  const catLines = categories
    .map((c) => `- ${c.slug} [${c.encounter_type}]: ${c.name} — ${c.description}`)
    .join("\n");
  const campLines = campaigns
    .map((c) => `- ${c.slug}: ${c.name} (${c.description})`)
    .join("\n");

  return `You are an advertisement verification classifier for an unofficial Alberta fan game called JAMES GO.
Analyze the submitted real-world photograph and determine whether it clearly depicts an advertisement for "James H. Brown Injury Lawyers" (Alberta, Canada).

STRICT RECOGNITION GUIDELINES:
1. NEVER rely solely on a yellow/black color scheme (many unrelated road signs, construction banners, or taxis are yellow/black).
2. NEVER use facial recognition or identify individuals' faces.
3. Require corroborating textual & layout signals such as:
   - Brand text: "James H. Brown", "James H Brown", "Injury Lawyers", "Injury Law", "jameshbrown.com", or Alberta injury law phone/slogan copy.
   - Slogans: "The Heavy Hitters in Injury Law", "Heavy Hitters", "Precedent-Setting Injury Lawyers", or equivalent campaign copy.
   - Secondary visual identity: yellow-and-black OR red/white/black legal advertising layouts (support future campaign redesigns based on text & branding even if colors change).
4. Reject unrelated advertisements (other law firms, restaurants, real estate, generic transit ads).
5. Flag appearsScreenshotOrReuse=true if the photo shows a computer monitor, phone screen, browser chrome, moire screen pixels, or a screenshot instead of a real physical advertisement.
6. Flag suitableForVerification=false if the image is too blurry, obscured, or unreadable to confirm text/branding.
7. Correctly classify stationary vs roaming based on physical placement:
   - Stationary: fixed roadside billboards, bus shelters, bus stop benches/posters, shopping centre kiosks, indoor posters, building walls, LED digital billboards, specialty fixed signage.
   - Roaming: bus-side panels, bus-rear panels, fully wrapped buses, CTrain/Edmonton LRT panels, fully wrapped trains.
8. If a transit vehicle fleet number is ALREADY clearly visible inside the ad photo, put it in fleetNumber; otherwise null.

ACTIVE ADVERTISEMENT CATEGORIES:
${catLines}

ACTIVE CAMPAIGN VARIANTS (or use a descriptive snake_case slug if a brand-new redesign appears):
${campLines}

${submittedCategoryHint ? `Player suggested category hint: "${submittedCategoryHint}". Always verify independently from visual evidence.` : "Classify independently from visual evidence."}

Return STRICT JSON matching:
{
  "isJamesAdvertisement": boolean,
  "confidence": number (0.0 to 1.0),
  "advertisementType": string | null,
  "encounterType": "stationary" | "roaming" | null,
  "campaignVariant": string | null,
  "visibleText": string[],
  "fleetNumber": string | null,
  "appearsScreenshotOrReuse": boolean,
  "suitableForVerification": boolean,
  "verificationStatus": "verified" | "manual_review" | "rejected",
  "reviewRequired": boolean,
  "reason": string
}`;
}

export function evaluateStructuredVisionResponse(
  rawParsed: unknown,
  thresholds: { auto_verify: number; manual_review: number },
  categoriesCatalog?: Array<{ slug: string; encounter_type: "stationary" | "roaming" }>
): AiVerificationOutput {
  const validated = AiVerificationSchema.parse(rawParsed);
  const categories =
    categoriesCatalog ||
    DEFAULT_AD_CATEGORIES.map((c) => ({ slug: c.slug, encounter_type: c.encounterType }));
  const catMatch = validated.advertisementType
    ? categories.find((c) => c.slug === validated.advertisementType)
    : undefined;

  const normalizedType = catMatch ? catMatch.slug : validated.isJamesAdvertisement ? "unusual_format" : null;
  const normalizedEncounter = catMatch
    ? catMatch.encounter_type
    : validated.encounterType || (normalizedType ? "stationary" : null);

  let status: "verified" | "manual_review" | "rejected" = "rejected";
  let reviewRequired = false;
  let reason = validated.reason || "";

  const joinedText = validated.visibleText.join(" ").toLowerCase();
  const hasBrandTextCue =
    joinedText.includes("james") ||
    joinedText.includes("brown") ||
    joinedText.includes("heavy hitter") ||
    joinedText.includes("injury law");

  if (validated.appearsScreenshotOrReuse) {
    status = "rejected";
    reason =
      reason ||
      "Image appears to be a screenshot or photo of a screen rather than a real-world advertisement.";
  } else if (!validated.suitableForVerification) {
    status = "rejected";
    reason = reason || "Photo is too blurry, dark, or obstructed to verify clearly.";
  } else if (!validated.isJamesAdvertisement) {
    status = "rejected";
    reason =
      reason ||
      "Could not confirm a James H. Brown Injury Lawyers advertisement in this photograph.";
  } else if (validated.confidence >= thresholds.auto_verify && hasBrandTextCue) {
    status = "verified";
    reviewRequired = false;
    reason = reason || "Verified James H. Brown Injury Lawyers advertisement.";
  } else if (validated.confidence >= thresholds.manual_review) {
    status = "manual_review";
    reviewRequired = true;
    reason =
      reason ||
      (!hasBrandTextCue
        ? "Advertisement branding text could not be clearly read — routed to Manual Review rather than relying on colours alone."
        : "Possible James H. Brown advertisement detected with moderate confidence — queued for Manual Review.");
  } else {
    status = "rejected";
    reviewRequired = false;
    reason =
      reason ||
      "Confidence too low to confirm a James H. Brown advertisement. Please retake a clearer photo while safely stationary.";
  }

  return {
    ...validated,
    advertisementType: normalizedType,
    encounterType: normalizedEncounter,
    verificationStatus: status,
    reviewRequired,
    reason,
  };
}

export async function analyzeAdvertisementPhoto(
  jpegBuffer: Buffer,
  submittedCategoryHint: string | null,
  options?: {
    quality?: ImageQualityReport;
    customRunner?: VisionModelRunner;
  }
): Promise<VisionPipelineResult> {
  const thresholds = await getSetting("verification_thresholds", {
    auto_verify: 0.82,
    manual_review: 0.45,
  });

  if (options?.quality && !options.quality.suitable) {
    return {
      provider: options.customRunner ? "gemini" : getActiveVisionProvider(),
      modelName: null,
      parsed: {
        isJamesAdvertisement: false,
        confidence: 0,
        advertisementType: null,
        encounterType: null,
        campaignVariant: null,
        visibleText: [],
        fleetNumber: null,
        appearsScreenshotOrReuse: false,
        suitableForVerification: false,
        verificationStatus: "rejected",
        reviewRequired: false,
        reason: options.quality.reason || "Photo quality is too low for verification.",
      },
      rawJson: { qualityGateRejected: true, quality: options.quality },
    };
  }

  const provider = options?.customRunner ? "gemini" : getActiveVisionProvider();
  const { categories } = await loadActiveCatalogFromDb();

  if (provider === "manual") {
    const hintCat = categories.find((c) => c.slug === submittedCategoryHint) || null;
    return {
      provider: "manual",
      modelName: null,
      parsed: {
        isJamesAdvertisement: false,
        confidence: 0,
        advertisementType: hintCat ? hintCat.slug : null,
        encounterType: hintCat ? hintCat.encounter_type : null,
        campaignVariant: null,
        visibleText: [],
        fleetNumber: null,
        appearsScreenshotOrReuse: false,
        suitableForVerification: true,
        verificationStatus: "manual_review",
        reviewRequired: true,
        reason:
          "AI Vision API is not configured on this server. Your photo has been placed in the Manual Review Queue for Law Firm / Admin verification.",
      },
      rawJson: { mode: "manual_review_fallback" },
    };
  }

  const modelName = process.env.GEMINI_VISION_MODEL || "gemini-2.5-flash";
  const prompt = await buildDynamicRecognitionPrompt(submittedCategoryHint);

  try {
    let text = "{}";
    if (options?.customRunner) {
      text = await options.customRunner(prompt, jpegBuffer);
    } else {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: jpegBuffer.toString("base64"),
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });
      text = response.text || "{}";
    }

    const rawParsed = JSON.parse(text);
    const evaluated = evaluateStructuredVisionResponse(rawParsed, thresholds, categories);

    return {
      provider: "gemini",
      modelName,
      parsed: evaluated,
      rawJson: rawParsed,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown vision provider error";
    const hintCat = categories.find((c) => c.slug === submittedCategoryHint) || null;
    return {
      provider: "manual",
      modelName,
      parsed: {
        isJamesAdvertisement: false,
        confidence: 0,
        advertisementType: hintCat ? hintCat.slug : null,
        encounterType: hintCat ? hintCat.encounter_type : null,
        campaignVariant: null,
        visibleText: [],
        fleetNumber: null,
        appearsScreenshotOrReuse: false,
        suitableForVerification: true,
        verificationStatus: "manual_review",
        reviewRequired: true,
        reason: `Automated verification was temporarily unavailable (${message.slice(0, 100)}). Queued for manual review.`,
      },
      rawJson: { error: message },
    };
  }
}
