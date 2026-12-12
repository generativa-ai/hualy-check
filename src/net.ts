import ipaddr from "ipaddr.js";
const localName =
  /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|test|invalid|onion|arpa|example)$/i;
export function publicAddress(address: string) {
  try {
    const ip = ipaddr.parse(address);
    if (ip.kind() === "ipv6") {
      const v6 = ip as ipaddr.IPv6;
      if (!v6.match(ipaddr.parse("2000::") as ipaddr.IPv6, 3)) return false;
      if (
        v6.match(ipaddr.parse("2001::") as ipaddr.IPv6, 23) ||
        v6.match(ipaddr.parse("2002::") as ipaddr.IPv6, 16) ||
        v6.match(ipaddr.parse("3fff::") as ipaddr.IPv6, 20)
      )
        return false;
    }
    return ip.range() === "unicast";
  } catch {
    return false;
  }
}
export function cleanUrl(input: string): URL {
  const raw = input.trim();
  if (!raw || raw.length > 1500 || /[\s\\\u0000-\u001f]/.test(raw))
    throw Error("Introduce el dominio público de tu negocio.");
  const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : "https://" + raw);
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port ||
    !h.includes(".") ||
    localName.test(h) ||
    ipaddr.isValid(h.replace(/^\[|\]$/g, "")) ||
    !/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(h)
  )
    throw Error(
      "Usa un dominio público sin credenciales ni puertos especiales.",
    );
  u.hostname = h;
  u.hash = "";
  return u;
}
export function safeReadPath(u: URL) {
  let decoded = "";
  try {
    decoded = decodeURIComponent(u.pathname + u.search);
  } catch {
    return false;
  }
  return (
    !/(?:^|[\/?&=_-])(?:add-to-cart|addtocart|checkout|cart|carrito|cesta|wishlist|login|logout|registro|signup|signout|account|my-account|wp-admin|wp-json|api|delete|remove|cancel|subscribe|unsubscribe|token|session|callback|action|nonce|wc-ajax|pay|payment|pago|command)(?=$|[\/?&=_.-])/i.test(
      decoded,
    ) &&
    !/\.(?:pdf|jpg|png|jpeg|gif|webp|zip|svg|mp4|xml|json|css|js|woff2?)$/i.test(
      u.pathname,
    )
  );
}
export function sameBusiness(a: URL, b: URL) {
  return a.hostname.replace(/^www\./, "") === b.hostname.replace(/^www\./, "");
}

export class SiteReadError extends Error {
  constructor(message: string, readonly retryAlternateHost = false) {
    super(message);
  }
}

export async function publicDns(host: string) {
  const groups = await Promise.all(
    ["A", "AAAA"].map(async (type) => {
      const u = new URL("https://cloudflare-dns.com/dns-query");
      u.searchParams.set("name", host);
      u.searchParams.set("type", type);
      const res = await fetch(u, {
        headers: { accept: "application/dns-json" },
        signal: AbortSignal.timeout(4500),
        redirect: "manual",
      });
      if (!res.ok)
        throw new SiteReadError("No se pudo verificar el dominio.", true);
      const data = (await res.json()) as {
        Status: number;
        Answer?: { type: number; data: string }[];
      };
      if (data.Status !== 0 && data.Status !== 3)
        throw new SiteReadError("El DNS del dominio no respondió.", true);
      return (data.Answer || [])
        .filter((a) => a.type === 1 || a.type === 28)
        .map((a) => a.data);
    }),
  );
  const answers = groups.flat();
  if (!answers.length)
    throw new SiteReadError("No se encontró la dirección del dominio.", true);
  if (answers.some((a) => !publicAddress(a)))
    throw new SiteReadError("El dominio no tiene una dirección pública verificable.");
  return answers;
}
export type Transport = (url: URL, signal: AbortSignal) => Promise<Response>;
export const workerTransport: Transport = async (url, signal) => {
  await publicDns(url.hostname);
  // Workers' public Internet egress rejects connections to private networks at connect time.
  return fetch(url, {
    redirect: "manual",
    signal,
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": "HualyScore/1.0 (commercial website review)",
    },
  });
};
export const BYTE_LIMIT = 2_500_000;

function connectionError(error: unknown, signal: AbortSignal) {
  if (error instanceof SiteReadError) return error;
  const code = String((error as { code?: unknown } | null)?.code || "");
  if (code === "ERR_HUALY_NONPUBLIC_HOST")
    return new SiteReadError("El dominio no tiene una dirección pública verificable.");
  if (
    signal.aborted ||
    (error instanceof Error && error.name === "TimeoutError") ||
    ["ETIMEDOUT", "ESOCKETTIMEDOUT"].includes(code)
  )
    return new SiteReadError("El sitio tardó demasiado en responder.", true);
  const certificateError =
    /^(?:ERR_TLS_|CERT_|UNABLE_TO_VERIFY_|UNABLE_TO_GET_ISSUER_|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN)/;
  if (certificateError.test(code))
    return new SiteReadError("No se pudo validar el certificado HTTPS del dominio.", true);
  if (["ENOTFOUND", "EAI_AGAIN"].includes(code))
    return new SiteReadError("No se encontró la dirección del dominio.", true);
  return new SiteReadError("No se pudo establecer la conexión con el sitio.", true);
}

export async function readPublicPage(
  input: string,
  transport: Transport,
  origin?: string,
) {
  let u = cleanUrl(input);
  const scope = origin ? cleanUrl(origin) : u;
  const deadline = AbortSignal.timeout(10000);
  const visited = new Set<string>();
  for (let i = 0; i < 6; i++) {
    if (visited.has(u.href)) break;
    visited.add(u.href);
    if (!sameBusiness(scope, u) || !safeReadPath(u))
      throw Error("El enlace se sale del recorrido público de la empresa.");
    let res: Response;
    try {
      res = await transport(u, deadline);
    } catch (error) {
      throw connectionError(error, deadline);
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const next = res.headers.get("location");
      await res.body?.cancel();
      if (!next) break;
      const redirected = cleanUrl(new URL(next, u).href);
      if (u.protocol === "https:" && redirected.protocol !== "https:")
        throw Error("Redirección insegura.");
      u = redirected;
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      const { status } = res;
      if ([525, 526].includes(status))
        throw new SiteReadError("No se pudo establecer una conexión HTTPS válida con el sitio.", true);
      if (status === 429)
        throw new SiteReadError("El sitio está limitando las solicitudes. Puedes reintentar más tarde.");
      if ([401, 403, 407, 511].includes(status))
        throw new SiteReadError("El sitio solicita autorización para ver esta página.");
      const retry = [404, 408, 410, 421].includes(status) || status >= 500;
      throw new SiteReadError(`El sitio respondió con un error HTTP ${status}.`, retry);
    }
    if (
      !/(text\/html|application\/xhtml\+xml)/i.test(
        res.headers.get("content-type") || "",
      ) ||
      Number(res.headers.get("content-length")) > BYTE_LIMIT
    ) {
      await res.body?.cancel();
      throw Error(
        "La página no ofreció HTML accesible dentro del límite de lectura.",
      );
    }
    const reader = res.body?.getReader();
    if (!reader) throw Error("La página está vacía.");
    const parts: Uint8Array[] = [];
    let count = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        count += value.length;
        if (count > BYTE_LIMIT) {
          await reader.cancel();
          throw Error("La página supera el tamaño de lectura.");
        }
        parts.push(value);
      }
    } catch (error) {
      if (deadline.aborted) throw connectionError(error, deadline);
      throw error;
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(count);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    const charset =
      (res.headers.get("content-type") || "").match(
        /charset=["']?([\w-]+)/i,
      )?.[1] || "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder();
    }
    return { html: decoder.decode(bytes), url: u.href };
  }
  throw Error("La página tiene demasiadas redirecciones.");
}

// The entry URL may have been typed without "www". Limit recovery to that
// single hostname variant and keep the supplied path and protocol.
export async function readEntryPage(input: string, transport: Transport) {
  const requested = cleanUrl(input);
  try {
    return await readPublicPage(requested.href, transport);
  } catch (error) {
    if (!(error instanceof SiteReadError && error.retryAlternateHost) || requested.search)
      throw error;
    const alternate = new URL(requested);
    alternate.hostname = requested.hostname.startsWith("www.")
      ? requested.hostname.slice(4)
      : "www." + requested.hostname;
    if (!sameBusiness(requested, alternate)) throw error;

    try {
      return await readPublicPage(alternate.href, transport, requested.href);
    } catch {
      throw error;
    }
  }
}
