import { auth, isAllowed } from "@/auth";

// Book covers from Open Library, fetched by the server (Open Library sends covers on via archive.org,
// which phones sometimes fail to load). Only for the signed-in owner, and only Open Library covers.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user || !isAllowed(session.user.email, true)) return new Response("Not signed in", { status: 401 });
  const src = new URL(req.url).searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return new Response("Bad cover", { status: 400 });
  }
  if (url.protocol !== "https:" || url.hostname !== "covers.openlibrary.org") return new Response("Bad cover", { status: 400 });
  url.searchParams.set("default", "false"); // a 404 instead of a blank image when there's no cover
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10000), next: { revalidate: 604800 } });
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !type.startsWith("image/")) return new Response("No cover", { status: 404 });
    return new Response(await r.arrayBuffer(), { headers: { "content-type": type, "cache-control": "private, max-age=604800" } });
  } catch {
    return new Response("No cover", { status: 504 });
  }
}
