import { NextRequest, NextResponse } from "next/server";
import { loadCatalog } from "@/lib/data";
import type { Preview } from "@/lib/types";

// Link preview for a catalog golf course: reads the course website's og:image and title.
// Only catalog URLs are fetched (no arbitrary URLs), and results are cached for a day.
const cache = new Map<string, { at: number; data: Preview }>();
const DAY = 24 * 3600 * 1000;

function meta(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag?.match(/content=["']([^"']+)["']/i)?.[1] ?? null;
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const course = (await loadCatalog()).golf.find((g) => g.id === id);
  if (!course?.website) return NextResponse.json({ error: "unknown course" }, { status: 404 });
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < DAY) return NextResponse.json(hit.data);

  const url = course.website;
  const data: Preview = { url, domain: new URL(url).hostname.replace(/^www\./, ""), title: null, image: null };
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh) florida-trip-planner link preview", Accept: "text/html" },
    });
    const html = (await res.text()).slice(0, 400_000);
    const img = meta(html, "og:image") ?? meta(html, "twitter:image");
    data.image = img ? new URL(img, url).toString() : null;
    data.title = meta(html, "og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? null;
  } catch {
    // Site blocked or slow: the card still shows the name and domain.
  }
  cache.set(id, { at: Date.now(), data });
  return NextResponse.json(data);
}
