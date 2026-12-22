import { voterService } from "@/service";
import type { Voter } from "@/service/voter-service";
import { getSession } from "@jf/auth";
import { cookies } from "next/headers";
import { DEVICE_COOKIE } from "./device-cookie";

/**
 * Who is voting: the signed-in user, else this device's anonymous id. The first visit after
 * signing in moves the device's votes and preferences into the account (merging again is a
 * no-op). Null only when a request skipped the middleware.
 */
export async function currentVoter(): Promise<Required<Voter> | null> {
  const device = (await cookies()).get(DEVICE_COOKIE)?.value;
  const deviceVoterId = device ? `device:${device}` : null;
  const session = await getSession();
  if (!session) return deviceVoterId ? { voterId: deviceVoterId, anonymous: true } : null;

  const userVoterId = `user:${session.user.id}`;
  if (deviceVoterId) await voterService().mergeVoter(deviceVoterId, userVoterId);
  return { voterId: userVoterId, anonymous: false };
}
