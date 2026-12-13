// Pinterest, browse only. You make boards on Pinterest; the dashboard shows them.
// Needs PINTEREST_TOKEN (from a Pinterest developer app; Trial access is enough to read your boards).
const API = "https://api.pinterest.com/v5";

export type Board = { id: string; name: string; description: string; pinCount: number; cover?: string; link: string; updated?: string };
export type Pin = { id: string; title: string; image?: string; color?: string; link: string; boardId: string };

export function pinterestConnected() {
  return Boolean(process.env.PINTEREST_TOKEN);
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
