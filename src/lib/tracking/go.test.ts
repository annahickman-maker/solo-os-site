import assert from "node:assert/strict";
import test from "node:test";
import { cleanSlug, isRealClick, redirectTarget, referrerHost } from "./go.ts";

const ua = (value: string, extra: Record<string, string> = {}) => new Headers({ "user-agent": value, ...extra });

test("people count; link previews, crawlers and prefetches do not", () => {
  const people = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0",
    "Mozilla/5.0 (Linux; Android 9; CUBOT X19) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  ];
  for (const p of people) assert.equal(isRealClick(ua(p)), true, p);
  const bots = ["", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "facebookexternalhit/1.1", "Twitterbot/1.0", "Slackbot-LinkExpanding 1.0",
    "WhatsApp/2.23", "curl/8.4.0", "python-requests/2.32", "Mozilla/5.0 (compatible; bingbot/2.0)", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0)"];
  for (const b of bots) assert.equal(isRealClick(ua(b)), false, b);
  assert.equal(isRealClick(ua(people[1], { "sec-purpose": "prefetch;prerender" })), false);
});

test("slugs are checked before they reach the database", () => {
  assert.equal(cleanSlug("My-Video"), "my-video");
  for (const bad of ["", "a b", "a/b", "../x", "x".repeat(61), undefined]) assert.equal(cleanSlug(bad), null);
});

test("UTMs are added to this site's pages only, and never replace the owner's", () => {
  const site = ["https://me.com"];
  assert.equal(redirectTarget("https://www.skool.com/x/about?ref=1", "v", site), "https://www.skool.com/x/about?ref=1");
  assert.equal(redirectTarget("https://me.com/free#form", "v", site), "https://me.com/free?utm_source=youtube&utm_medium=video&utm_campaign=v#form");
  assert.equal(redirectTarget("https://me.com/?utm_source=email", "v", site), "https://me.com/?utm_source=email&utm_medium=video&utm_campaign=v");
  assert.equal(redirectTarget("javascript:alert(1)", "v", site), null);
  assert.equal(redirectTarget("nope", "v", site), null);
});

test("only the referrer's host is kept", () => {
  assert.equal(referrerHost("https://www.youtube.com/watch?v=abc"), "www.youtube.com");
  assert.equal(referrerHost("nope"), null);
  assert.equal(referrerHost(null), null);
});
