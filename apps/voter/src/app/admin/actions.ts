"use server";

import { isAdmin } from "@/lib/auth-guards";
import { type JobGroup, isJobGroup } from "@/lib/job-groups";
import { type PersonEdits, voterService } from "@/service";
import { VoterError } from "@/service/errors";
import type { PoolRule } from "@/service/pools";
import { IMAGE_TYPES } from "@jf/ui/image-limits";
import { revalidatePath } from "next/cache";

export type AdminResult = { ok: true } | { ok: false; message: string };

async function asAdmin(run: () => Promise<void>): Promise<AdminResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only" };
  try {
    await run();
  } catch (error) {
    if (error instanceof VoterError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/admin");
  return { ok: true };
}

export async function approvePersonAction(
  personId: string,
  edits: PersonEdits,
  ageConfirmed: boolean
): Promise<AdminResult> {
  return asAdmin(() => voterService().approvePerson(personId, { edits, ageConfirmed }));
}

export async function rejectPersonAction(personId: string, reason: string): Promise<AdminResult> {
  return asAdmin(() => voterService().rejectPerson(personId, reason));
}

export async function dismissReportAction(reportId: string): Promise<AdminResult> {
  return asAdmin(() => voterService().dismissReport(reportId));
}

export async function removePhotoAction(photoId: string): Promise<AdminResult> {
  return asAdmin(() => voterService().removePhoto(photoId));
}

export async function removePersonAction(personId: string): Promise<AdminResult> {
  return asAdmin(() => voterService().removePerson(personId, "Removed on request"));
}

export async function revokeUploadsAction(userId: string): Promise<AdminResult> {
  return asAdmin(() => voterService().revokeUploads(userId));
}

export async function setAnonymousVoteWeightAction(weight: number): Promise<AdminResult> {
  return asAdmin(() => voterService().setAnonymousVoteWeight(weight));
}

export async function createPoolAction(input: {
  slug: string;
  name: string;
  rule: PoolRule;
}): Promise<AdminResult> {
  return asAdmin(async () => {
    await voterService().createPool(input);
  });
}

export type CopyResult =
  | {
      ok: true;
      copied: number;
      /** Photos that failed this run, to skip for the rest of the loop. */
      failed: string[];
      /** Photos still to copy, leaving out the skipped ones. */
      left: number;
      firstReason: string | null;
    }
  | { ok: false; message: string };

/** One run of copying the photos still served by Wikimedia to Voter's own storage. */
export async function copyPhotosAction(skip: string[] = []): Promise<CopyResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only" };
  // Each run stops starting copies after 40 seconds, inside the page's 60-second limit.
  const { copied, failed, left } = await voterService().copyPhotos({
    max: 200,
    budgetMs: 40_000,
    skip,
  });
  revalidatePath("/admin");
  return {
    ok: true,
    copied,
    failed: failed.map((f) => f.photoId),
    left,
    firstReason: failed[0]?.reason ?? null,
  };
}

/**
 * Adds the admin's photo of a person, cut to the crop they chose; with `replaces`, it takes
 * that photo's place.
 */
export async function adminAddPhotoAction(formData: FormData): Promise<AdminResult> {
  const personId = String(formData.get("personId") ?? "");
  const file = formData.get("photo");
  if (!(file instanceof File) || !(file.type in IMAGE_TYPES)) {
    return { ok: false, message: "Choose a JPEG, PNG or WebP photo" };
  }
  let crop: { x: number; y: number; width: number; height: number } | undefined;
  try {
    const parsed = JSON.parse(String(formData.get("crop") ?? "null"));
    if (parsed && typeof parsed === "object") crop = parsed;
  } catch {
    crop = undefined;
  }
  const replaces = String(formData.get("replaces") ?? "") || undefined;
  const result = await asAdmin(async () => {
    await voterService().adminAddPhoto({
      personId,
      image: new Uint8Array(await file.arrayBuffer()),
      contentType: file.type,
      credit: String(formData.get("credit") ?? ""),
      source: String(formData.get("source") ?? "") || null,
      crop,
      replaces,
    });
  });
  if (result.ok) revalidatePath(`/admin/photos/${personId}`);
  return result;
}

/** Removes one of the person's photos from the photo picker. */
export async function removePickedPhotoAction(
  personId: string,
  photoId: string
): Promise<AdminResult> {
  const result = await asAdmin(() => voterService().removePhoto(photoId));
  if (result.ok) revalidatePath(`/admin/photos/${personId}`);
  return result;
}

export type AddPeopleResult =
  | {
      ok: true;
      added: { personId: string; name: string }[];
      skipped: { wikidataId: string; name: string | null; reason: string }[];
    }
  | { ok: false; message: string };

/** Adds ticked people from the famous list: approved, waiting in the photo picker. */
export async function addFamousPeopleAction(wikidataIds: string[]): Promise<AddPeopleResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only" };
  try {
    const result = await voterService().addFamousPeople(wikidataIds);
    revalidatePath("/admin");
    revalidatePath("/admin/people");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof VoterError) return { ok: false, message: error.message };
    throw error;
  }
}

export type BulkBatchResult =
  | { ok: true; found: number; added: number; withPhoto: number; skipped: number }
  | { ok: false; message: string };

/** Runs one batch of the bulk add: one gender and one job group. */
export async function bulkAddBatchAction(
  gender: "female" | "male",
  job: JobGroup,
  limit: number
): Promise<BulkBatchResult> {
  if (!(await isAdmin())) return { ok: false, message: "Admins only" };
  if (!isJobGroup(job) || (gender !== "female" && gender !== "male")) {
    return { ok: false, message: "Unknown batch" };
  }
  try {
    const result = await voterService().bulkAddBatch({ gender, job, limit });
    revalidatePath("/admin");
    return {
      ok: true,
      found: result.found,
      added: result.added.length,
      withPhoto: result.added.filter((a) => a.hasPhoto).length,
      skipped: result.skipped.length,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "It failed" };
  }
}
