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
  if (path.startsWith("/api/")) return gateway(request, env, ip, transport);
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405 });
  const asset = assets[path === "/" ? "/index.html" : path];
  if (!asset) return new Response("Página no encontrada", { status: 404 });
  return new Response(request.method === "HEAD" ? null : asset.body, {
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
  });
}
