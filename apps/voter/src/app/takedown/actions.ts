"use server";

import { voterService } from "@/service";
import { VoterError } from "@/service/errors";

export type TakedownResult = { ok: true } | { ok: false; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The public takedown form: anyone can ask, no account needed. */
export async function requestTakedownAction(input: {
  personId: string;
  photoId: string | null;
  name: string;
  email: string;
  details: string;
}): Promise<TakedownResult> {
  if (!input.name.trim()) return { ok: false, message: "Add your name" };
  if (!EMAIL.test(input.email.trim())) return { ok: false, message: "Add a valid email" };
  try {
    await voterService().requestTakedown(input);
    return { ok: true };
  } catch (error) {
    if (error instanceof VoterError) return { ok: false, message: error.message };
    throw error;
  }
}
