import { getSetting } from "@/lib/db";

// Pinterest, browse only. You make boards on Pinterest; the dashboard shows them.
// Easy way: paste links to your (public) boards in Settings; each board's own RSS feed is read.
// Other way: PINTEREST_TOKEN from a Pinterest developer app (needs Pinterest's approval).
const API = "https://api.pinterest.com/v5";

export type Board = { id: string; name: string; description: string; pinCount: number; cover?: string; link: string; updated?: string };
export type Pin = { id: string; title: string; image?: string; color?: string; link: string; boardId: string };

export function pinterestConnected() {
  return Boolean(process.env.PINTEREST_TOKEN);
}

/** True when either your board links or a Pinterest token are set up. */
export async function pinterestReady() {
  if (pinterestConnected()) return true;
  return (await getSetting<string[]>("pinterest_boards", [])).length > 0;
}

// ---------------------------------------------------------------- board links (RSS)
/** Tidies a board link: https://www.pinterest.com/name/board/ (pin.it short links are opened first). */
export async function boardUrl(input: string): Promise<string | null> {
  let u = input.trim();
  if (!u) return null;
  if (!/^https?:\/\//.test(u)) u = `https://${u}`;
  try {
    if (/^https?:\/\/(www\.)?pin\.it\//.test(u)) {
      const res = await fetch(u, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" } });
      u = res.url;
    }
    const url = new URL(u);
    if (!/(^|\.)pinterest\.[a-z.]+$/.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean).filter((x) => !x.startsWith("_"));
    if (parts.length < 2 || parts[0] === "pin") return null;
    return `https://www.pinterest.com/${parts[0]}/${parts[1]}/`;
  } catch {
    return null;
  }
}

const decode = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");

async function rssBoard(url: string): Promise<{ board: Board; pins: Pin[] }> {
  const res = await fetch(`${url.replace(/\/$/, "")}.rss`, { next: { revalidate: 1800 }, headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`Pinterest said no (${res.status}). Is the board public?`);
  const xml = await res.text();
  const items = xml.split("<item>").slice(1);
  const pins = items.map((it, i) => {
    const html = tag(it, "description");
    const img = html.match(/<img[^>]+src="([^"]+)"/)?.[1];
    return {
      id: `${url}#${i}`,
      title: decode(tag(it, "title")) || decode(html.replace(/<[^>]+>/g, " ")).slice(0, 120),
      image: img?.replace(/\/\d+x\//, "/736x/"),
      link: tag(it, "link") || url,
      boardId: url,
    } as Pin;
  });
  const name = decode(tag(xml.split("<item>")[0], "title")) || url.split("/").slice(-2, -1)[0].replace(/-/g, " ");
  return { board: { id: url, name, description: "", pinCount: pins.length, cover: pins.find((x) => x.image)?.image, link: url }, pins };
}

async function p(path: string) {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${process.env.PINTEREST_TOKEN}` },
    next: { revalidate: 900 }, // look again every 15 minutes
  });
  if (!res.ok) throw new Error(`Pinterest said no (${res.status}).`);
  return res.json();
}

function bestImage(media: any): string | undefined {
  const images = media?.images ?? {};
  return images["600x"]?.url ?? images["1200x"]?.url ?? images["400x300"]?.url ?? images["150x150"]?.url;
}

export async function listBoards(): Promise<Board[]> {
  if (!pinterestConnected()) {
    const urls = await getSetting<string[]>("pinterest_boards", []);
    const got = await Promise.all(urls.map((u) => rssBoard(u).then((x) => x.board, () => null)));
    return got.filter((b): b is Board => b !== null);
  }
  const j = await p(`/boards?page_size=100`);
  return (j.items ?? []).map((b: any) => ({
    id: b.id,
    name: b.name,
    description: b.description ?? "",
    pinCount: b.pin_count ?? 0,
    cover: b.media?.image_cover_url,
    link: `https://www.pinterest.com/${b.owner?.username ?? ""}/${slug(b.name)}/`,
    updated: b.board_pins_modified_at,
  }));
}

function slug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export async function listPins(boardId: string, max = 50): Promise<Pin[]> {
  if (boardId.startsWith("https://")) return (await rssBoard(boardId)).pins.slice(0, max);
  const j = await p(`/boards/${boardId}/pins?page_size=${Math.min(max, 100)}`);
  return (j.items ?? []).map((x: any) => ({
    id: x.id,
    title: x.title || x.description || "",
    image: bestImage(x.media),
    color: x.dominant_color,
    link: `https://www.pinterest.com/pin/${x.id}/`,
    boardId,
  }));
}

/** The board named like "Theme · Q1" (any separator) for this quarter, if you made one. */
export function themeBoard(boards: Board[], quarter: number): Board | undefined {
  return boards.find((b) => new RegExp(`theme\\W*q${quarter}\\b`, "i").test(b.name));
}
