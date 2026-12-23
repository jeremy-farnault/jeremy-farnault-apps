import type { SafetyCheckAdapter } from "@/service/adapters";

/** Moderation categories (and their children) that keep a photo out. Swimwear is fine. */
const REFUSED = new Set([
  "Explicit",
  "Explicit Nudity",
  "Non-Explicit Nudity of Intimate parts and Kissing",
  "Violence",
  "Visually Disturbing",
  "Hate Symbols",
]);

/** How sure Rekognition must be before a label counts, in percent. */
const MIN_CONFIDENCE = 70;

/**
 * AWS Rekognition's moderation labels on the uploaded bytes. CSAM hash matching isn't an API
 * call here: it runs on the CDN in front of the bucket (Cloudflare's CSAM Scanning Tool), set
 * up with the launch infrastructure.
 */
export const rekognitionSafetyCheck: SafetyCheckAdapter = {
  async check(image) {
    const { DetectModerationLabelsCommand, RekognitionClient } = await import(
      "@aws-sdk/client-rekognition"
    );
    const client = new RekognitionClient({
      region: process.env.AWS_REGION ?? "",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
      },
    });
    const { ModerationLabels = [] } = await client.send(
      new DetectModerationLabelsCommand({ Image: { Bytes: image }, MinConfidence: MIN_CONFIDENCE })
    );
    const refused = ModerationLabels.find(
      (label) => REFUSED.has(label.Name ?? "") || REFUSED.has(label.ParentName ?? "")
    );
    return refused
      ? { ok: false, reason: "This photo can't be used: nudity, violence or disturbing content." }
      : { ok: true };
  },
};
