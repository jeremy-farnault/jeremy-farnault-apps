import { headers } from "next/headers";
import { appAccess } from "./access";
import { auth } from "./auth";

/** Reads the current session and returns it with its access to an app. */
export async function getAppAccess(appId: string) {
  const session = await auth.api.getSession({ headers: await headers() });
  return { session, access: appAccess(session, appId) };
}
