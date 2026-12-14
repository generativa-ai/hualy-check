import { parseDocument, DomUtils } from "htmlparser2";
import { fold, plain, type Page } from "../supabase/functions/_shared/types";
import type { SourceSignal } from "../supabase/functions/_shared/digital";
import { limitedBytes } from "../supabase/functions/_shared/reader";

export function ratingText(r: any) {
  const stars = Number(r?.ratingValue),
    max = Number(r?.bestRating ?? 5),
    count = Number(r?.reviewCount ?? r?.ratingCount);
  if (!(
    stars > 0 &&
    stars <= max &&
    max <= 100 &&
    Number.isSafeInteger(count) &&
    count > 0
  ))
    return "";
  return (
    stars + "/" + max + " · " + count.toLocaleString("es") + " valoraciones"
  );
}
export function publishedDate(date: unknown) {
  const value = plain(date, 10);
  return /^20\d\d-\d\d-\d\d$/.test(value) && Date.parse(value) <= Date.now()
    ? value
    : "";
}
const platforms: Record<string, string> = {
  "instagram.com": "Instagram",
  "linkedin.com": "LinkedIn",
  "facebook.com": "Facebook",
  "youtube.com": "YouTube",
  "x.com": "X",
  "tiktok.com": "TikTok",
};
export function socialUrl(value: string) {
  try {
    const u = new URL(value),
      host = u.hostname.replace(/^(www|m)\./, "");
    if (
      u.protocol !== "https:" ||
      u.port ||
      u.username ||
      u.password ||
      !platforms[host] ||
      !/^\/(?:company\/|school\/|channel\/|user\/|c\/)?@?[a-zA-Z0-9_.-]{2,100}\/?$/.test(
        u.pathname,
      ) ||
      /^\/(share|intent|sharer|login|watch|reel|stories|sharing|home)/i.test(
        u.pathname,
      )
    )
      return;
    return { url: u.origin + u.pathname, platform: platforms[host] };
  } catch {
    return;
  }
}
export function inspectSource(
  html: string,
  url: string,
  platform: string,
  brand: string,
): SourceSignal[] {
  const doc = parseDocument(html);
  const all = DomUtils.findAll(() => true, doc.children);
  const signals: SourceSignal[] = [];
  let last = "",
    reply = false;
  for (const n of all
    .filter(
      (e) => e.name === "script" && e.attribs.type === "application/ld+json",
    )
    .slice(0, 15)) {
    try {
      const items = [JSON.parse(DomUtils.textContent(n))]
        .flat()
        .flatMap((item) => item?.["@graph"] || item);
      for (const item of items.slice(0, 40)) {
        if (platform === "Trustpilot") {
          const rating = ratingText(item?.aggregateRating);
          if (rating && !signals.length)
            signals.push({ label: platform, detail: rating, url });
          for (const review of [item, ...[item?.review].flat()].filter(
            Boolean,
          )) {
            if (!/Review/.test(review["@type"])) continue;
            const date = publishedDate(review.datePublished);
            if (date > last) last = date;
            if (review.replyFromBusiness?.text || review.response?.text)
              reply = true;
          }
        } else if (/Posting|VideoObject|Article/.test(item?.["@type"])) {
          const date = publishedDate(item.datePublished || item.uploadDate);
          if (date > last) last = date;
        }
      }
    } catch {}
  }
  if (platform === "Trustpilot") {
    if (!signals.length) return [];
    if (
      reply ||
      all.some((e) =>
        Object.hasOwn(
          e.attribs,
          "data-service-review-business-reply-text-typography",
        ),
      )
    )
      signals.push({
        label: "Atención en Trustpilot",
        detail: "Se observó una respuesta pública de la empresa.",
        url,
      });
  } else {
    const meta = (p: string) =>
      all.find((e) => e.name === "meta" && e.attribs.property === p)?.attribs
        .content;
    const title = plain(meta("og:title"), 120);
    if (
      !title ||
      /login|log in|sign in|inicia sesi[oó]n|registrar|not found|unavailable/i.test(
        title,
      ) ||
      fold(title) === fold(platform)
    )
      return [];
    const common = fold(brand)
      .split(/[^a-z0-9]+/)
      .filter(
        (w) => w.length > 3 && !/^(grupo|seguros|empresa|inicio)$/.test(w),
      )
      .some((w) => fold(title).includes(w));
    signals.push({
      label: platform,
      detail:
        (common ? "Marca reconocible en el perfil · " : "Perfil enlazado · ") +
        title,
      url,
    });
  }
  if (last)
    signals.push({
      label:
        platform === "Trustpilot"
          ? "Reseña observada"
          : "Publicación en " + platform,
      detail: last,
      url,
    });
  return signals;
}
// Only fixed HTTPS origins. No redirect, cookies, API keys or private assessment URL.
export async function publicSignals(page: Page): Promise<SourceSignal[]> {
  const host = new URL(page.url).hostname.replace(/^www\./, "");
  const socials = page.channels
    .filter((c) => c.type === "Red social")
    .map((c) => socialUrl(c.value))
    .filter((v) => !!v);
  const sources = [
    {
      url: "https://www.trustpilot.com/review/" + host,
      platform: "Trustpilot",
    },
    ...socials.slice(0, 3),
  ];
  const deadline = AbortSignal.timeout(3400);
  return (
    await Promise.all(
      sources.map(async ({ url, platform }) => {
        try {
          const r = await fetch(url, {
            redirect: "error",
            signal: deadline,
            credentials: "omit",
            headers: {
              accept: "text/html",
              "user-agent": "HualyScore/1.0 (public presence review)",
            },
          });
          if (!r.ok || !r.headers.get("content-type")?.includes("text/html")) {
            await r.body?.cancel();
            return [];
          }
          const bytes = await limitedBytes(r, 800000);
          return bytes
            ? inspectSource(
                new TextDecoder().decode(bytes),
                url,
                platform,
                page.brand || host.split(".")[0],
              )
            : [];
        } catch {
          return [];
        }
      }),
    )
  ).flat();
}
