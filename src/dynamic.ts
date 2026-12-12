import {
  fetchReader,
  limitedBytes,
  trustedScreenshot,
} from "../supabase/functions/_shared/reader";
import { extractPage, SparsePage } from "./extract";
import { cleanUrl, safeReadPath, sameBusiness } from "./net";
import type { Page } from "../supabase/functions/_shared/types";

// Only send public, query-free page URLs. Never forward the assessment headers.
async function render(input: string, screenshot: boolean) {
  const url = cleanUrl(input);
  if (url.search || !safeReadPath(url) || url.protocol !== "https:") return;
  const data = await fetchReader(url.href, screenshot);
  if (data.status !== 200 || !data.finalUrl) return;
  const final = cleanUrl(data.finalUrl);
  if (
    final.protocol !== "https:" ||
    final.search ||
    !safeReadPath(final) ||
    !sameBusiness(url, final)
  )
    return;
  return {
    url: final.href,
    content: data.content,
    screenshotUrl: data.screenshotUrl,
  };
}

// Produce input for the existing evidence extractor only. Never display reader markup.
function evidenceHtml(markdown: string, title: string, description: string) {
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const lines = markdown
    .slice(0, 65000)
    .split(/\n+/)
    .map((line) => {
      const heading = line.match(/^(#{1,6})\s+/);
      const tag = heading ? "h" + Math.min(3, heading[1].length) : "p";
      const content = escape(line.slice(heading?.[0].length || 0))
        .replace(/!\[[^\]]{0,500}\]\([^)\n]{1,2000}\)/g, "")
        .replace(
          /\[([^\]]{0,500})\]\(((?:https?:\/\/|tel:|mailto:)[^\s)]{1,2000})\)/gi,
          '<a href="$2">$1</a>',
        );
      return "<" + tag + ">" + content + "</" + tag + ">";
    });
  return (
    "<title>" +
    escape(title) +
    '</title><meta name="description" content="' +
    escape(description) +
    '"><body>' +
    lines.join("\n") +
    "</body>"
  );
}

export async function readEvidence(
  html: string,
  address: string,
  original: string,
  home = false,
): Promise<Page> {
  try {
    return extractPage(html, address);
  } catch (error) {
    if (!(error instanceof SparsePage)) throw error;
    const { title, description, brand } = error;
    const source = cleanUrl(address);
    const input = cleanUrl(original);
    if (
      !source.search &&
      !input.search &&
      sameBusiness(source, input) &&
      error.hasScripts
    ) {
      const result = await render(
        input.protocol === "https:" ? input.href : source.href,
        false,
      ).catch(() => undefined);
      if (
        typeof result?.content === "string" &&
        result.content.trim().length >= 120
      ) {
        try {
          const page = extractPage(
            evidenceHtml(result.content, title, description),
            result.url,
          );
          return { ...page, brand: brand || page.brand, reading: "rendered" };
        } catch {
          /* Keep the publisher's own description when rendering is incomplete. */
        }
      }
    }
    if (
      (!title && !brand) ||
      description.length < 45 ||
      /enable javascript|habilita (?:el )?javascript|javascript (?:is )?required/i.test(
        description,
      )
    ) {
      if (!home || !error.hasScripts || source.search || input.search)
        throw error;
      // One final browser attempt before offering the manual form.
      return {
        url: address,
        reading: "pending",
        title,
        brand,
        description: "",
        heading: "",
        headings: [],
        excerpt: "",
        signals: {},
        channels: [],
        next: [],
      };
    }
    return {
      url: address,
      reading: "metadata",
      title,
      brand,
      description,
      heading: "",
      headings: [],
      excerpt: description,
      signals: { description: description.slice(0, 156) },
      channels: [],
      next: [],
    };
  }
}

export async function screenshotPreview(input: string, expected: string) {
  if (
    !sameBusiness(cleanUrl(input), cleanUrl(expected)) ||
    cleanUrl(expected).search
  )
    return;
  const result = await render(input, true);
  if (
    !result?.screenshotUrl ||
    !sameBusiness(cleanUrl(expected), cleanUrl(result.url))
  )
    return;
  const image = trustedScreenshot(result.screenshotUrl);
  if (!image) return;
  const response = await fetch(image, {
    redirect: "error",
    signal: AbortSignal.timeout(5500),
  });
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !type || !/^image\/(png|jpeg|webp)$/.test(type)) {
    await response.body?.cancel();
    return;
  }
  const bytes = await limitedBytes(response, 2500000);
  if (!bytes?.length) return;
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

// Browser-supplied text cannot expand the set of URLs fetched by the crawler.
export function browserEvidence(
  partial: Page,
  content: unknown,
): Page | undefined {
  if (
    (partial.reading !== "metadata" && partial.reading !== "pending") ||
    typeof content !== "string" ||
    content.length > 65000 ||
    content.trim().length < 120
  )
    return;
  try {
    const page = extractPage(
      evidenceHtml(content, partial.title, partial.description),
      partial.url,
    );
    return {
      ...page,
      brand: partial.brand || page.brand,
      reading: "browser",
      next: [],
    };
  } catch {
    return;
  }
}
