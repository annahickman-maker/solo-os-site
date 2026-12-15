/**
 * GET /go/<slug> - a tracking link from a video description.
 *
 * Looks the link up, records one click and redirects. The visitor always goes
 * somewhere: if the click cannot be saved they are still sent on, and an
 * unknown link goes to the sales page. Hidden links keep redirecting, because
 * they are still under a published video. No IP address or user agent is stored.
 */
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { generateVisitorId, VISITOR_COOKIE_MAX_AGE, VISITOR_COOKIE_NAME } from "@/lib/personalization/visitor";
import { cleanSlug, isRealClick, redirectTarget, referrerHost, TRACKING_COOKIE, TRACKING_COOKIE_MAX_AGE } from "@/lib/tracking/go";

export const dynamic = "force-dynamic";

// tracking_links is not in the generated schema types yet; query it untyped.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => createAdminClient() as any;

async function findDestination(slug: string): Promise<string | null> {
  // One retry: a blip in the database should not lose the visitor.
  for (let attempt = 1; ; attempt++) {
    const { data, error } = await db().from("tracking_links").select("destination").eq("slug", slug).abortSignal(AbortSignal.timeout(3000)).maybeSingle();
    if (!error) return data?.destination ?? null;
    if (attempt === 2) {
      console.error("[go] lookup failed:", slug, error.message);
      return null;
    }
  }
}

async function saveClick(slug: string, visitorId: string, referrer: string | null) {
  try {
    const { error } = await db()
      .from("tracking_clicks")
      .insert({ slug, visitor_id: visitorId, referrer_host: referrerHost(referrer) })
      .abortSignal(AbortSignal.timeout(3000));
    if (error) console.error("[go] click not saved:", slug, error.message);
  } catch (e) {
    console.error("[go] click not saved:", slug, e instanceof Error ? e.message : e);
  }
}

function origins(request: NextRequest): string[] {
  const found = [request.nextUrl.origin];
  for (const value of [process.env.NEXT_PUBLIC_SITE_URL, process.env.SITE_URL]) {
    try {
      if (value) found.push(new URL(value).origin);
    } catch {
      // Not an address: ignore it.
    }
  }
  return found;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const slug = cleanSlug((await params).slug);
  const destination = slug ? await findDestination(slug) : null;
  const target = slug && destination ? redirectTarget(destination, slug, origins(request)) : null;

  const response = NextResponse.redirect(target ?? new URL("/", request.url), 302);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (!slug || !target || request.method !== "GET" || !isRealClick(request.headers)) return response;

  const visitorId = request.cookies.get(VISITOR_COOKIE_NAME)?.value?.slice(0, 100) || generateVisitorId();
  await saveClick(slug, visitorId, request.headers.get("referer"));

  const cookie = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
  response.cookies.set(VISITOR_COOKIE_NAME, visitorId, { ...cookie, maxAge: VISITOR_COOKIE_MAX_AGE });
  response.cookies.set(TRACKING_COOKIE, slug, { ...cookie, maxAge: TRACKING_COOKIE_MAX_AGE });
  return response;
}
