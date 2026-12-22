"use server";

import { signedInUserId } from "@/lib/auth-guards";
import { voterService } from "@/service";
import { VoterError } from "@/service/errors";
import { IMAGE_TYPES } from "@jf/ui/image-limits";
import { revalidatePath } from "next/cache";

export type AddPhotoResult = { ok: true } | { ok: false; message: string };

/** Adds an uploaded photo to a person, after the automated safety check. */
export async function addPhotoAction(formData: FormData): Promise<AddPhotoResult> {
  const userId = await signedInUserId();
  if (!userId) return { ok: false, message: "Sign in to add photos" };

  const personId = String(formData.get("personId") ?? "");
  const credit = String(formData.get("credit") ?? "").trim();
  const source = String(formData.get("source") ?? "").trim();
  const file = formData.get("photo");
  if (!(file instanceof File) || !(file.type in IMAGE_TYPES)) {
    return { ok: false, message: "Choose a JPEG, PNG or WebP photo" };
  }
  if (!credit) return { ok: false, message: "Add the photographer and licence" };

  try {
    await voterService().addPhoto({
      userId,
      personId,
      image: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type,
      credit,
      source: source || null,
    });
  } catch (error) {
    if (error instanceof VoterError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath(`/people/${personId}`);
  return { ok: true };
}
