import { cookies } from "next/headers";
import { DEVICE_COOKIE } from "./device-cookie";

/** Who is voting: the device id until accounts arrive (ticket 08). */
export async function currentVoterId(): Promise<string | null> {
  return (await cookies()).get(DEVICE_COOKIE)?.value ?? null;
}
