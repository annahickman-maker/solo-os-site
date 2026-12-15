/**
 * Tracking links, the pure half of GET /go/<slug> (no framework or database),
 * so `node --test` runs it. The links are made in the dashboard (its
 * TRACKING.md); this site counts the click and sends the visitor on.
 */

/** The last tracking link this visitor came through. Read by /api/leads and /api/checkout. */
export const TRACKING_COOKIE = "so_link";
export const TRACKING_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function cleanSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.toLowerCase();
  return slug.length <= 60 && SLUG_RE.test(slug) ? slug : null;
}

const BOT_RE =
  /(?<!cu)bot\b|bot[/;_-]|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|meta-external|whatsapp|telegram|discord|embedly|quora link|pinterest\/|skypeuri|vkshare|headless|lighthouse|pingdom|uptime|monitor|curl\/|wget\/|python|go-http|okhttp|axios|node-fetch|java\//i;

/** True for a person opening the link; false for link previews, crawlers and prefetches. */
export function isRealClick(headers: { get(name: string): string | null }): boolean {
  const ua = headers.get("user-agent") || "";
  if (!ua || BOT_RE.test(ua)) return false;
  const purpose = `${headers.get("sec-purpose") || ""} ${headers.get("purpose") || ""} ${headers.get("x-purpose") || ""}`;
  return !/prefetch|prerender|preview/i.test(purpose);
}

/** The site they came from, host only. */
export function referrerHost(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).hostname.slice(0, 200) || null;
  } catch {
    return null;
  }
}

/**
 * Where to send the visitor. A page on this site also gets UTM values, so the
 * dashboard's Website report shows YouTube as the source. Other sites' links
 * are left exactly as the owner wrote them. Null when it is not an https page.
 */
export function redirectTarget(destination: string, slug: string, siteOrigins: readonly string[]): string | null {
  let url: URL;
  try {
    url = new URL(destination);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (!siteOrigins.includes(url.origin)) return destination;
  for (const [key, value] of [["utm_source", "youtube"], ["utm_medium", "video"], ["utm_campaign", slug]]) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  return url.href;
}
