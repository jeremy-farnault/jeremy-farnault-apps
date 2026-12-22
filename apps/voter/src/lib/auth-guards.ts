import { getSession, getViewerRole } from "@jf/auth";

/** The signed-in user's id, or null for anonymous visitors. */
export async function signedInUserId(): Promise<string | null> {
  return (await getSession())?.user.id ?? null;
}

/** Whether the viewer is the admin, who approves people and handles reports. */
export async function isAdmin(): Promise<boolean> {
  return (await getViewerRole()) === "admin";
}
