// Substack, browse only, through each publication's RSS feed (Substack has no official API).
export type Post = { title: string; link: string; date: string; publication: string; summary: string };

function tag(xml: string, name: string) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return (m?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>/g, "").trim();
}

function clean(s: string) {
  return s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&#8217;/g, "’").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
}

export function feedUrl(input: string): string {
  const u = input.trim().replace(/\/+$/, "");
  if (/\/feed$/.test(u)) return u;
  if (/^https?:\/\//.test(u)) return `${u}/feed`;
  return `https://${u.replace(/^@/, "")}.substack.com/feed`;
}

export async function latestPosts(publications: string[], perPub = 3): Promise<Post[]> {
  const all = await Promise.all(
    publications.map(async (pub) => {
      try {
        const res = await fetch(feedUrl(pub), { next: { revalidate: 1800 }, headers: { "User-Agent": "personal-dashboard" } });
        if (!res.ok) return [];
        const xml = await res.text();
        const name = clean(tag(xml.split("<item>")[0], "title"));
        return xml
          .split("<item>")
          .slice(1, perPub + 1)
          .map((item) => ({
            title: clean(tag(item, "title")),
            link: tag(item, "link"),
            date: new Date(tag(item, "pubDate")).toISOString(),
            publication: name,
            summary: clean(tag(item, "description")).slice(0, 180),
          }));
      } catch {
        return [];
      }
    }),
  );
  return all.flat().sort((a, b) => b.date.localeCompare(a.date));
}
