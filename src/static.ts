import { renderCard, socialTags } from "./og";
import { assets } from "virtual:hualy-assets";
import { gateway, type Env } from "./gateway";
import { type Transport } from "./net";
export async function handle(
  request: Request,
  env: Env,
  ip: string,
  transport: Transport,
) {
  const path = new URL(request.url).pathname;
  if (path === "/api/digital-image" && request.method === "POST") {
    const r = await gateway(
      new Request(new URL("/api/get", request.url), request),
      env,
      ip,
      transport,
    );
    if (!r.ok) return r;
    const digital = ((await r.json()) as any).view?.digital;
    if (!digital) return new Response(null, { status: 404 });
    return new Response(renderCard(digital), {
      headers: {
        "content-type": "image/png",
        "cache-control": "private, no-store",
      },
    });
  }
  if (path.startsWith("/api/")) return gateway(request, env, ip, transport);
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405 });
  const share = path.match(/^\/q\/([a-f0-9-]{36})(\.png)?$/);
  const origin = new URL(request.url).origin;
  let head = path === "/" ? socialTags(null, origin + "/") : "";
  if (share) {
    const r = await gateway(
      new Request(new URL("/api/digital-public", request.url), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ share: share[1] }),
      }),
      env,
      ip,
      transport,
    );
    if (!r.ok)
      return new Response("Resultado no disponible", { status: r.status });
    const snapshot = await r.json();
    if (share[2])
      return new Response(
        request.method === "HEAD" ? null : renderCard(snapshot),
        {
          headers: {
            "content-type": "image/png",
            "cache-control": "public, max-age=120",
            "x-content-type-options": "nosniff",
          },
        },
      );
    head = socialTags(snapshot, origin + path);
  }
  const asset = assets[path === "/" || share ? "/index.html" : path];
  if (!asset) return new Response("Página no encontrada", { status: 404 });
  return new Response(
    request.method === "HEAD"
      ? null
      : head
        ? asset.body.replace(/<title>.*?<\/title>/, () => head)
        : asset.base64
          ? Uint8Array.from(atob(asset.body), (char) => char.charCodeAt(0))
          : asset.body,
    {
      headers: {
        "content-type": asset.type,
        "cache-control": path.startsWith("/assets/")
          ? "public,max-age=31536000,immutable"
          : "no-cache",
        "content-security-policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://storage.googleapis.com/reader-6b7dc.appspot.com/; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' https://r.jina.ai; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "permissions-policy": "camera=(), microphone=(self), geolocation=()",
      },
    },
  );
}
