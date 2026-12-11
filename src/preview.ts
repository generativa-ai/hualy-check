import { parseDocument, DomUtils } from "htmlparser2";
import { Text, Element } from "domhandler";
import { cleanUrl, safeReadPath, sameBusiness, type Transport } from "./net";

// Only embed passive resources. The frame never needs network access or a script.
const policy =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
const remove = new Set(
  "base meta script noscript template object embed iframe frame frameset portal audio video track source foreignobject animate animatetransform set title".split(
    " ",
  ),
);
const allowed =
  /^(?:class|id|style|dir|lang|role|title|alt|hidden|width|height|type|placeholder|colspan|rowspan|open|checked|disabled|aria-[\w-]+|data-(?!hx-)[\w-]+|viewbox|d|fill|stroke|stroke-width|transform|cx|cy|r|x|y|points|xmlns)$/;
const mediaTypes =
  /^image\/(?:jpeg|png|webp|avif|gif|svg\+xml)$|^font\/woff2?$/;
const cssUrl = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;

function assetUrl(raw: string, base: URL, site: URL, style = false) {
  if (!raw || raw.startsWith("#") || raw.startsWith("data:")) return;
  try {
    const url = cleanUrl(new URL(raw, base).href);
    const suffix = style
      ? /\.css$/i
      : /\.(?:png|jpe?g|webp|avif|gif|svg|woff2?)$/i;
    if (
      url.protocol !== "https:" ||
      !sameBusiness(site, url) ||
      !suffix.test(url.pathname)
    )
      return;
    const stem = new URL(url);
    stem.pathname = stem.pathname.replace(suffix, "");
    if (safeReadPath(stem)) return url.href;
  } catch {
    /* Ignore malformed publisher URLs. */
  }
}

async function readAsset(
  href: string,
  style: boolean,
  transport: Transport,
  signal: AbortSignal,
) {
  const res = await transport(new URL(href), signal);
  const type = res.headers.get("content-type")?.split(";")[0].trim() || "";
  const limit = style ? 380000 : 800000;
  if (
    !res.ok ||
    !res.body ||
    Number(res.headers.get("content-length")) > limit ||
    !(style ? type === "text/css" : mediaTypes.test(type))
  ) {
    await res.body?.cancel();
    return "";
  }
  const reader = res.body.getReader();
  const bytes: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      return "";
    }
    bytes.push(new Uint8Array(value));
  }
  const blob = new Blob(bytes);
  if (style) return blob.text();
  const data = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < data.length; i += 16384)
    binary += String.fromCharCode(...data.subarray(i, i + 16384));
  return "data:" + type + ";base64," + btoa(binary);
}

export async function pagePreview(
  html: string,
  address: string,
  transport: Transport,
) {
  const site = cleanUrl(address);
  const doc = parseDocument(html);
  const elements = DomUtils.findAll(() => true, doc.children);
  for (const el of elements)
    if (remove.has(el.name)) DomUtils.removeElement(el);
  const images = new Map<Element, string>();
  const styles = new Map<Element, string>();
  const resources = new Map<string, string>();
  const signal = AbortSignal.timeout(5200);
  let budget = 3800000;
  async function load(urls: string[], style: boolean) {
    const queue = [...new Set(urls)].filter((url) => !resources.has(url));
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (queue.length && !signal.aborted && budget > 0) {
          const url = queue.shift()!;
          const value = await readAsset(url, style, transport, signal).catch(
            () => "",
          );
          if (value && value.length <= budget) {
            resources.set(url, value);
            budget -= value.length;
          }
        }
      }),
    );
  }
  let declaredStyles = false;
  for (const el of DomUtils.findAll(() => true, doc.children)) {
    const attrs = el.attribs;
    if (el.name === "link") {
      const isSheet = attrs.rel === "stylesheet" && attrs.media !== "print";
      if (isSheet) declaredStyles = true;
      const href = isSheet && assetUrl(attrs.href, site, site, true);
      if (!href) {
        DomUtils.removeElement(el);
        continue;
      }
      const sheet = new Element("style", {});
      DomUtils.replaceElement(el, sheet);
      styles.set(sheet, href);
      continue;
    }
    el.attribs = Object.fromEntries(
      Object.entries(attrs).filter(([k]) => allowed.test(k)),
    );
    if (el.name === "a" && attrs.href) {
      try {
        const target = cleanUrl(new URL(attrs.href, site).href);
        el.attribs["data-hx-link"] = target.origin + target.pathname;
        el.attribs.href = "#";
      } catch {
        /* Non-web contact links remain inert. */
      }
    }
    if (el.name === "img") {
      const src = attrs["data-src"] || attrs["data-lazy-src"] || attrs.src;
      const url = assetUrl(src, site, site);
      if (url) images.set(el, url);
      else if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(src))
        el.attribs.src = src;
    }
  }
  const sheets = [...new Set(styles.values())];
  // Keep the theme and overrides even on sites with many plugin stylesheets.
  await Promise.all([
    load([...sheets.slice(0, 2), ...sheets.slice(-4)], true),
    load([...new Set(images.values())].slice(0, 4), false),
  ]);
  const included = new Set<string>();
  const css: { text: string; base: URL; apply: (value: string) => void }[] = [];
  for (const el of DomUtils.findAll(() => true, doc.children)) {
    if (el.name === "style") {
      const href = styles.get(el);
      const text = href
        ? (!included.has(href) && resources.get(href)) || ""
        : DomUtils.textContent(el);
      if (href) included.add(href);
      css.push({
        text,
        base: href ? new URL(href) : site,
        apply: (value) => {
          el.children = [];
          DomUtils.appendChild(
            el,
            new Text(value.replace(/<\/style/gi, "<\\/style")),
          );
        },
      });
    } else if (el.attribs.style) {
      css.push({
        text: el.attribs.style,
        base: site,
        apply: (value) => {
          el.attribs.style = value;
        },
      });
    }
  }
  const extra = new Set<string>();
  for (const { text, base } of css) {
    for (const match of text.matchAll(cssUrl)) {
      const url = assetUrl(match[2], base, site);
      if (url && !resources.has(url)) extra.add(url);
    }
  }
  await load([...extra].slice(0, 3), false);
  // Bound repeated uses of large data URLs as well as downloaded bytes.
  let remaining = 4800000;
  function embed(url?: string) {
    const data = url && resources.get(url);
    if (!data || data.length > remaining) return "";
    remaining -= data.length;
    return data;
  }
  for (const [el, url] of images) {
    const data = embed(url);
    if (data) el.attribs.src = data;
  }
  for (const { text, base, apply } of css) {
    apply(
      text.replace(cssUrl, (original, _, raw) => {
        if (/^(?:data:|#)/i.test(raw)) return original;
        return 'url("' + embed(assetUrl(raw, base, site)) + '")';
      }),
    );
  }
  if (
    declaredStyles &&
    !sheets.some((s) => resources.has(s)) &&
    !css.some((c) => c.base === site && c.text.length > 300)
  )
    return null;
  const reset =
    "html,body{scroll-behavior:auto!important;scrollbar-width:none!important}::-webkit-scrollbar{display:none}*,*::before,*::after{animation:none!important;transition:none!important}img:not([src]){visibility:hidden}";
  return (
    '<!doctype html><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '"><meta name="referrer" content="no-referrer">' +
    DomUtils.getInnerHTML(doc).replace(/^<!doctype[^>]*>/i, "") +
    "<style>" +
    reset +
    "</style>"
  );
}
