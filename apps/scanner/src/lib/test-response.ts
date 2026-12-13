/** A real Response for the price reader's fake networks, with the URL it was served from. */
export function fakeResponse(body: string, init: { status?: number; url?: string } = {}): Response {
  const res = new Response(body, { status: init.status ?? 200 });
  if (init.url) Object.defineProperty(res, "url", { value: init.url });
  return res;
}
