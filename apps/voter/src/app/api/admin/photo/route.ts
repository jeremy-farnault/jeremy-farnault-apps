import { isAdmin } from "@/lib/auth-guards";
import { httpRemoteImages } from "@/lib/remote-images";
import { isPhotoSiteImage } from "@/service/voter-service";

/**
 * A photo candidate's image, fetched for the admin's photo picker. Served from Voter so the
 * browser's face detector may read its pixels (photo sites don't all allow that). Admins
 * only, and only from the photo sites' image hosts.
 */
export async function GET(request: Request) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!isPhotoSiteImage(url)) return new Response("Not a photo site image", { status: 400 });
  try {
    const { image, contentType } = await httpRemoteImages.fetch(url);
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "Couldn't fetch it", {
      status: 502,
    });
  }
}
