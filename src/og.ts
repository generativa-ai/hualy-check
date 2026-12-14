import { unzlibSync, zlibSync } from "fflate";
import { art } from "virtual:hualy-art";
import type { Digital } from "../supabase/functions/_shared/digital";
const unpack = (s: string) =>
  unzlibSync(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const int = (value: number) =>
  Uint8Array.of(value >>> 24, value >>> 16, value >>> 8, value);
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let n = 0; n < 8; n++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
function chunk(name: string, data: Uint8Array) {
  const b = new Uint8Array(12 + data.length);
  b.set(int(data.length));
  b.set(new TextEncoder().encode(name), 4);
  b.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < b.length - 4; i++)
    crc = (crc >>> 8) ^ table[(crc ^ b[i]) & 255];
  b.set(int(~crc), b.length - 4);
  return b.buffer;
}
export function renderCard(s: Digital) {
  const image = unpack(art.base);
  const cache = new Map<string, Uint8Array>();
  function pixel(x: number, y: number, color: number[], alpha: number) {
    const p = (y * 1200 + x) * 4;
    for (let i = 0; i < 3; i++)
      image[p + i] = Math.round(image[p + i] * (1 - alpha) + alpha * color[i]);
  }
  function write(
    text: string,
    left: number,
    baseline: number,
    size: number,
    max: number,
    color = [255, 255, 255],
  ) {
    const chars = [...text].filter((ch) => art.glyphs[ch]);
    const scale = Math.min(
      size / 96,
      max / chars.reduce((sum, ch) => sum + art.glyphs[ch][0] - 8, 0),
    );
    for (const ch of chars) {
      const [w, source] = art.glyphs[ch];
      if (!cache.has(ch)) cache.set(ch, unpack(source));
      const alpha = cache.get(ch)!;
      for (let i = 0; i < w * scale; i++)
        for (let j = 0; j < 130 * scale; j++) {
          const a = alpha[Math.floor(j / scale) * w + Math.floor(i / scale)];
          if (a)
            pixel(
              Math.round(left - 4 * scale) + i,
              Math.round(baseline - 101 * scale) + j,
              color,
              a / 255,
            );
        }
      left += (w - 8) * scale;
    }
  }
  write(
    s.domain.length > 40 ? s.domain.slice(0, 37) + "..." : s.domain,
    64,
    222,
    38,
    542,
  );
  write(s.profile, 64, 310, 66, 545);
  write(
    s.score === null ? "Sin puntaje" : s.score + " / 100",
    64,
    417,
    90,
    535,
    [255, 111, 180],
  );
  write(
    s.comparison
      ? (s.comparison.average !== undefined
          ? "Promedio " + s.comparison.average + "/100"
          : s.sector) +
          " · " +
          s.comparison.count +
          " sitios"
      : s.sector + " · " + s.date,
    64,
    468,
    26,
    536,
  );
  function dot(
    x: number,
    y: number,
    r: number,
    color: number[],
    alpha: number,
  ) {
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++)
        if (i * i + j * j <= r * r)
          pixel(
            655 + Math.round(x * 4.65) + i,
            430 - Math.round(y * 3.3) + j,
            color,
            alpha,
          );
  }
  if (s.x !== null && s.y !== null) {
    const right = s.x >= 65,
      top = s.y >= 65;
    for (let x = right ? 959 : 655; x < (right ? 1120 : 957); x++)
      for (let y = top ? 100 : 217; y < (top ? 215 : 430); y++)
        pixel(x, y, [255, 79, 167], 0.16);
  }
  for (const [x, y] of s.comparison?.points || [])
    dot(x, y, 6, [224, 213, 225], 0.64);
  if (s.x !== null && s.y !== null) {
    for (const r of [32, 24, 18]) dot(s.x, s.y, r, [255, 67, 161], 0.21);
    dot(s.x, s.y, 14, [255, 255, 255], 1);
    dot(s.x, s.y, 10, [255, 38, 139], 1);
  } else write("Faltan datos", 785, 296, 30, 230);
  const rows = new Uint8Array(4801 * 630);
  for (let i = 0; i < 630; i++)
    rows.set(image.subarray(4800 * i, 4800 * (i + 1)), 4801 * i + 1);
  return new Blob(
    [
      Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
      chunk("IHDR", Uint8Array.of(...int(1200), ...int(630), 8, 6, 0, 0, 0)),
      chunk("IDAT", zlibSync(rows, { level: 2 })),
      chunk("IEND", new Uint8Array()),
    ],
    { type: "image/png" },
  );
}
export function tags(s: Digital, url: string) {
  const title = s.domain + " · " + s.profile + " | Hualy Score";
  const description =
    (s.score === null
      ? "Presencia digital"
      : s.score + "/100 en presencia digital") +
    ". ¿Dónde está tu empresa? Descúbrelo gratis.";
  const escape = (t: string) =>
    t
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  return (
    "<title>" +
    escape(title) +
    "</title>" +
    Object.entries({
      "og:title": title,
      "og:type": "website",
      "og:description": description,
      "og:image": url + ".png",
      "og:image:width": "1200",
      "og:image:height": "630",
      "og:url": url,
      "twitter:card": "summary_large_image",
      "twitter:title": title,
      "twitter:description": description,
      "twitter:image": url + ".png",
      robots: "noindex",
    })
      .map(
        ([key, value]) =>
          "<meta " +
          (key.startsWith("og:") ? "property" : "name") +
          '="' +
          key +
          '" content="' +
          escape(value) +
          '">',
      )
      .join("")
  );
}
