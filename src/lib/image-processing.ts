import crypto from "crypto";
import sharp from "sharp";
import { getStorageBucketName, getSupabaseAdminClient, isSupabaseConfigured } from "./supabase";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_FORMATS = new Set(["jpeg", "jpg", "png", "webp", "avif", "heif"]);

export interface ImageQualityReport {
  sharpnessVariance: number;
  meanLuminance: number;
  isBlurryOrBlank: boolean;
  isTooDark: boolean;
  suitable: boolean;
  reason: string | null;
}

/**
 * Evaluates photograph sharpness (discrete 3x3 Laplacian variance) and exposure
 * so severely blurry, blank, or pitch-black images are caught cleanly before verification.
 */
export async function assessImageQuality(buffer: Buffer): Promise<ImageQualityReport> {
  const width = 160;
  const height = 120;
  const { data } = await sharp(buffer)
    .greyscale()
    .resize(width, height, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let sumLum = 0;
  for (let i = 0; i < data.length; i++) sumLum += data[i];
  const meanLuminance = sumLum / data.length;

  let lapSum = 0;
  let lapSqSum = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const lap =
        4 * data[idx] -
        data[idx - 1] -
        data[idx + 1] -
        data[idx - width] -
        data[idx + width];
      lapSum += lap;
      lapSqSum += lap * lap;
      count++;
    }
  }
  const meanLap = lapSum / Math.max(1, count);
  const sharpnessVariance = Math.max(0, lapSqSum / Math.max(1, count) - meanLap * meanLap);

  const isTooDark = meanLuminance < 14;
  const isBlurryOrBlank = sharpnessVariance < 18;
  const suitable = !isTooDark && !isBlurryOrBlank;

  let reason: string | null = null;
  if (isTooDark) {
    reason = "Photo is too dark to verify text or branding. Try photographing in clearer lighting while safely stationary.";
  } else if (isBlurryOrBlank) {
    reason = "Photo appears severely blurred or lacks readable detail. Hold steady while stationary and take a sharper shot.";
  }

  return {
    sharpnessVariance: Math.round(sharpnessVariance * 10) / 10,
    meanLuminance: Math.round(meanLuminance * 10) / 10,
    isBlurryOrBlank,
    isTooDark,
    suitable,
    reason,
  };
}

export interface ProcessedImageResult {
  photoStoragePath: string;
  thumbnailStoragePath: string;
  sha256Hash: string;
  perceptualHash: string;
  cleanedJpegBuffer: Buffer;
  thumbnailBuffer: Buffer;
  width: number;
  height: number;
  quality: ImageQualityReport;
}

/**
 * Computes a 64-bit perceptual difference hash (dHash) from an image buffer.
 */
export async function computePerceptualHash(buffer: Buffer): Promise<string> {
  const { data } = await sharp(buffer)
    .greyscale()
    .resize(9, 8, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  let bits = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = data[y * 9 + x];
      const right = data[y * 9 + x + 1];
      bits += left > right ? "1" : "0";
    }
  }

  let hex = "";
  for (let i = 0; i < 64; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

/**
 * Validates and processes an uploaded photograph 100% in memory (Vercel serverless safe):
 * - Strips ALL EXIF/GPS/camera metadata via sharp re-encode without .withMetadata()
 * - Generates compressed main JPEG + 420x420 thumbnail
 * - Computes exact SHA-256 + 64-bit perceptual dHash + Laplacian sharpness quality report
 */
export async function processImageInMemory(
  rawBuffer: Buffer,
  userId: string,
  captureId: string
): Promise<ProcessedImageResult> {
  if (!rawBuffer || rawBuffer.length === 0) {
    throw new Error("Empty image upload.");
  }
  if (rawBuffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 10 MB upload limit.");
  }

  const meta = await sharp(rawBuffer).metadata();
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format.toLowerCase())) {
    throw new Error("Unsupported image format. Please upload a JPEG, PNG, or WebP photo.");
  }
  if (!meta.width || !meta.height || meta.width < 120 || meta.height < 120) {
    throw new Error("Photo resolution is too small for reliable verification (minimum 120×120).");
  }

  const { data: cleanedJpegBuffer, info } = await sharp(rawBuffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });

  const thumbnailBuffer = await sharp(cleanedJpegBuffer)
    .resize({ width: 420, height: 420, fit: "cover" })
    .jpeg({ quality: 75 })
    .toBuffer();

  const sha256Hash = crypto.createHash("sha256").update(rawBuffer).digest("hex");
  const perceptualHash = await computePerceptualHash(cleanedJpegBuffer);
  const quality = await assessImageQuality(cleanedJpegBuffer);

  return {
    photoStoragePath: `${userId}/${captureId}.jpg`,
    thumbnailStoragePath: `${userId}/${captureId}_thumb.jpg`,
    sha256Hash,
    perceptualHash,
    cleanedJpegBuffer,
    thumbnailBuffer,
    width: info.width,
    height: info.height,
    quality,
  };
}

/**
 * Uploads EXIF-stripped photo & thumbnail to the private Supabase Storage bucket.
 */
export async function uploadProcessedPhotoToStorage(processed: ProcessedImageResult): Promise<void> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase Storage is not configured.");
  }
  const sb = getSupabaseAdminClient();
  const bucket = getStorageBucketName();

  const [mainRes, thumbRes] = await Promise.all([
    sb.storage.from(bucket).upload(processed.photoStoragePath, processed.cleanedJpegBuffer, {
      contentType: "image/jpeg",
      upsert: false,
    }),
    sb.storage.from(bucket).upload(processed.thumbnailStoragePath, processed.thumbnailBuffer, {
      contentType: "image/jpeg",
      upsert: false,
    }),
  ]);

  if (mainRes.error) throw new Error(`Photo storage upload failed: ${mainRes.error.message}`);
  if (thumbRes.error) {
    await sb.storage.from(bucket).remove([processed.photoStoragePath]).catch(() => undefined);
    throw new Error(`Thumbnail storage upload failed: ${thumbRes.error.message}`);
  }
}

export async function downloadStoredPhoto(storagePath: string): Promise<Buffer | null> {
  const sb = getSupabaseAdminClient();
  const bucket = getStorageBucketName();
  const { data, error } = await sb.storage.from(bucket).download(storagePath);
  if (error || !data) return null;
  const ab = await data.arrayBuffer();
  return Buffer.from(ab);
}

export async function deleteStoredPhotos(paths: Array<string | null | undefined>): Promise<void> {
  const clean = paths.filter((p): p is string => Boolean(p && p.trim()));
  if (clean.length === 0) return;
  try {
    const sb = getSupabaseAdminClient();
    const bucket = getStorageBucketName();
    await sb.storage.from(bucket).remove(clean);
  } catch {
    // non-fatal cleanup error
  }
}

export function buildPhotoApiUrl(storagePath: string | null | undefined): string | null {
  if (!storagePath) return null;
  return `/api/uploads/${storagePath.split("/").map(encodeURIComponent).join("/")}`;
}
