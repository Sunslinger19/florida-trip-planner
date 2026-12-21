import { NextRequest, NextResponse } from "next/server";
import { loadCatalog, loadReviews } from "@/lib/data";
import type { Preview } from "@/lib/types";

// Link preview for a catalog golf course: the course website's og:image and title.
// Falls back to the course's GolfPass page image when the site blocks automated fetches
// or only offers a logo.
// Only catalog URLs are fetched (never arbitrary ones), and results are cached for a day.
const cache = new Map<string, { at: number; data: Preview }>();
const DAY = 24 * 3600 * 1000;
const BLOCKED = /access denied|just a moment|attention required|forbidden|request blocked|captcha/i;

function decode(s: string): string {
  // Some sites double-encode: "&amp;amp;" -> "&".
  let prev = "";
  while (prev !== s) {
    prev = s;
    s = s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  }
  return s;
}

function meta(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  const v = tag?.match(/content=["']([^"']+)["']/i)?.[1];
  return v ? decode(v) : null;
}

async function scrape(url: string): Promise<{ title: string | null; image: string | null }> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh) florida-trip-planner link preview", Accept: "text/html" },
    });
    const html = (await res.text()).slice(0, 400_000);
    const title = meta(html, "og:title") ?? html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? null;
    if (!res.ok || (title && BLOCKED.test(title))) return { title: null, image: null };
    const img = meta(html, "og:image") ?? meta(html, "twitter:image");
    return { title: title ? decode(title) : null, image: img ? new URL(img, url).toString() : null };
  } catch {
    return { title: null, image: null };
  }
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const course = (await loadCatalog()).golf.find((g) => g.id === id);
  if (!course?.website) return NextResponse.json({ error: "unknown course" }, { status: 404 });
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < DAY) return NextResponse.json(hit.data);

  const url = course.website;
  const first = await scrape(url);
  const title = first.title;
  // A site logo is not a course photo; some sites' og:image shows the hotel, not the course
  // (catalog preview: "reviews" forces the GolfPass photo).
  let image = course.preview === "reviews" || (first.image && /logo/i.test(first.image)) ? null : first.image;
  if (!image) {
    const reviewsUrl = (await loadReviews()).courses[id]?.reviews_url;
    if (reviewsUrl) image = (await scrape(reviewsUrl)).image;
  }
  const data: Preview = { url, domain: new URL(url).hostname.replace(/^www\./, ""), title, image };
  cache.set(id, { at: Date.now(), data });
  return NextResponse.json(data);
}
