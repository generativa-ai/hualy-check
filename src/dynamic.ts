import { extractPage, SparsePage } from "./extract";
import { cleanUrl, safeReadPath, sameBusiness } from "./net";
import type { Page } from "../supabase/functions/_shared/types";

// Only send public, query-free page URLs. Never forward the assessment headers.
async function render(input: string, screenshot: boolean) {
  const url = cleanUrl(input);
  if (url.search || !safeReadPath(url) || url.protocol !== "https:") return;
  const response = await fetch("https://r.jina.ai/" + url.href, {
    redirect: "error",
    signal: AbortSignal.timeout(22000),
    headers: {
      accept: "application/json",
      "X-Timeout": "14",
      ...(screenshot
        ? { "X-Return-Format": "screenshot" }
        : { "X-Wait-For-Selector": "body a[href], body main, body h1" }),
    },
  });
  if (!response.ok) {
    await response.body?.cancel();
    return;
  }
  const bytes = await limitedBytes(response, 1200000);
  if (!bytes) return;
  const data = JSON.parse(new TextDecoder().decode(bytes)).data;
  if (data?.httpStatus !== 200 || data.url !== url.href) return;
  const final = cleanUrl(data.finalUrl || data.url);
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

async function limitedBytes(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(limit);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) return bytes.subarray(0, size);
    if (size + value.length > limit) {
      await reader.cancel();
      return;
    }
    bytes.set(value, size);
    size += value.length;
  }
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
    )
      throw error;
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
  const image = new URL(result.screenshotUrl);
  if (
    image.origin !== "https://storage.googleapis.com" ||
    !/^\/reader-6b7dc\.appspot\.com\/(?:instant-)?screenshots\//.test(
      image.pathname,
    )
  )
    return;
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
