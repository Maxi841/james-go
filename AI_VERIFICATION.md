# AI Advertisement Verification — JAMES GO: The Alberta Hunt

## 1. Multi-Stage Verification Pipeline

Every uploaded photograph (`POST /api/captures`) passes through five server-side stages (`src/lib/image-processing.ts` + `src/lib/ai-vision.ts`):

1. **Format, Size & Dimension Validation:** Accepts JPEG, PNG, WebP, AVIF, or HEIF up to 10 MB and >= 120×120 px.
2. **EXIF Metadata Stripping:** Re-encodes with `sharp().rotate()` (applying orientation while removing all GPS, camera, and timestamp EXIF metadata).
3. **Physical Image Quality Gate (`assessImageQuality`):** Computes a 3×3 Laplacian sharpness variance score and mean luminance. Severely blurred, blank, or pitch-black photos are rejected immediately with actionable feedback before calling AI or cluttering manual review.
4. **Anti-Cheat Duplicate Hashing:** Computes exact SHA-256 and 64-bit perceptual difference hash (`dHash`) to block repeated or cropped re-uploads.
5. **Dynamic Vision Classifier OR Honest Manual Review Queue:**
   - **Dynamic Campaign Extensibility:** `buildDynamicRecognitionPrompt()` loads active `advertisement_categories` (all 13 stationary & roaming formats) and `advertisement_campaigns` directly from the database so new campaign redesigns work without code edits.
   - **No Yellow-Only Shortcuts & No Facial Recognition:** The prompt and server post-validator (`evaluateStructuredVisionResponse`) forbid facial recognition and require corroborating brand/legal text (`James H. Brown`, `Heavy Hitters`, `Injury Law`) before auto-verifying—preventing false positives on generic yellow road signs.
   - **Server-Enforced Stationary vs. Roaming Consistency:** Even if a model mislabels `encounterType`, the server normalizes `encounterType` from the canonical database category definition.
   - **Screenshot Rejection:** Any image flagged `appearsScreenshotOrReuse: true` is rejected regardless of confidence.

## 2. Structured Validation Schema (`AiVerificationSchema`)

```json
{
  "isJamesAdvertisement": true,
  "confidence": 0.95,
  "advertisementType": "wrapped_bus",
  "encounterType": "roaming",
  "campaignVariant": "transit_justice",
  "visibleText": ["James H. Brown", "The Heavy Hitters in Injury Law"],
  "fleetNumber": "CT-8124",
  "appearsScreenshotOrReuse": false,
  "suitableForVerification": true,
  "verificationStatus": "verified",
  "reviewRequired": false,
  "reason": "Clear full-body wrapped bus sighting."
}
```

## 3. Confidence Thresholds & Honest Manual Fallback

Stored centrally in `application_settings.verification_thresholds`:
- **Auto-Verify (`>= 0.82` + corroborating brand text):** Atomically settles XP, coins, Jamesdex card, unique placement, Bingo, challenges, and achievements.
- **Manual Review (`0.45 – 0.81` or missing legible brand text):** Routed to the Admin Manual Review Queue (`0 XP` awarded until approved).
- **Rejected (`< 0.45`, blurry/dark, unrelated ad, or screenshot):** Returned with a clear reason and retry prompt.
- **Manual Fallback (`AI_VISION_PROVIDER=manual` or missing `GEMINI_API_KEY`):** Never simulates AI approval; transparently queues submissions for Administrator review.

## 4. Gemini API Data Privacy Disclosure

- **Gemini Free Tier:** Google's Free Tier terms permit uploaded inputs/images to be reviewed and used to improve Google products.
- **Gemini Paid Tier:** Inputs are **not** used to train Google's models (typically <\$1/month for a small friend group).
- **Manual Review Mode:** Photos never leave your application server.
