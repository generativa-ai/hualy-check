import { extractPage } from "./extract";
import { cleanUrl, readEntryPage, readPublicPage, type Transport } from "./net";
import type { Page } from "../supabase/functions/_shared/types";

const nonBusiness =
  /(?:^|\.)(?:google\.com|linkedin\.com|facebook\.com|instagram\.com|tripadvisor\.com|wikipedia\.org|youtube\.com|tiktok\.com|trustpilot\.com|reddit\.com|x\.com|gob\.[a-z]{2}|gov\.[a-z]{2})$/i;

export async function readPeerSites(
  sources: string[],
  skip: string[],
  transport: Transport,
) {
  const targets = new Map<string, string>();
  for (const value of sources) {
    try {
      const url = cleanUrl(value);
      const host = url.hostname.replace(/^www\./, "");
      if (
        url.protocol !== "https:" ||
        nonBusiness.test(host) ||
        skip.includes(host)
      )
        continue;
      targets.set(host, url.origin + "/");
    } catch {
      /* Ignore unsafe or malformed citations. */
    }
  }
  const deadline = AbortSignal.timeout(26000);
  const scoped: Transport = (url, signal) =>
    transport(url, AbortSignal.any([signal, deadline]));
  const queue = [...targets.values()].slice(0, 12);
  const results: Page[][] = [];
  async function readSite(url: string) {
    const entry = await readEntryPage(url, scoped);
    const home = extractPage(entry.html, entry.url);
    const pages = [home];
    for (const candidate of home.next.slice(0, 4)) {
      if (deadline.aborted) break;
      try {
        const page = await readPublicPage(candidate.url, scoped, entry.url);
        if (!pages.some((prior) => prior.url === page.url))
          pages.push(extractPage(page.html, page.url));
      } catch {
        /* Other verified pages can still support the score. */
      }
    }
    return pages.map((page) => ({
      ...page,
      excerpt: page.excerpt.slice(0, 1100),
      signals: Object.fromEntries(
        Object.entries(page.signals).map(([key, value]) => [
          key,
          value.slice(0, 70),
        ]),
      ),
      channels: page.channels.filter((channel) => channel.type === "Teléfono"),
      previewImage: undefined,
      review: undefined,
      headings: page.headings.slice(0, 4),
      next: [],
    }));
  }
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (!deadline.aborted && queue.length) {
        const target = queue.shift()!;
        try {
          results.push(await readSite(target));
        } catch {
          /* An unreadable result is excluded. */
        }
      }
    }),
  );
  // Preserve the Edge Function request limit, even if all candidate sites have rich HTML.
  while (JSON.stringify(results).length > 110000) results.pop();
  return results;
}
