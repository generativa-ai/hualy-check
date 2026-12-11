import { extractPage } from "./extract";
import { cleanUrl, readPublicPage, safeReadPath, type Transport } from "./net";
import { fingerprint } from "../supabase/functions/_shared/crypto";
import type { Page } from "../supabase/functions/_shared/types";
export type Env = {
  SUPABASE_URL?: string;
  HUALY_GATEWAY_TOKEN?: string;
  HUALY_AI_ENVELOPE?: string;
  OPENAI_MODEL?: string;
  HUALY_OFFER_URL?: string;
  HUALY_INFO_URL?: string;
  HUALY_OFFER_TERMS?: string;
  HUALY_LEAD_WEBHOOK_URL?: string;
};
class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
const httpsLink = (value?: string) => {
  try {
    const u = new URL(value || "");
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
};
function offerWhatsApp(value?: string) {
  const configured = value?.trim() || "";
  const phone = configured.replace(/[+\s()-]/g, "");
  const link = /^[1-9]\d{6,14}$/.test(phone)
    ? `https://wa.me/${phone}`
    : httpsLink(configured);
  if (!link) return "";

  const url = new URL(link);
  const directChat =
    url.hostname === "wa.me" &&
    /^\/(?:[1-9]\d{6,14}|message\/[A-Za-z0-9]+)\/?$/.test(url.pathname);
  const sendLink =
    url.hostname === "api.whatsapp.com" &&
    /^\/send\/?$/.test(url.pathname) &&
    /^[1-9]\d{6,14}$/.test(url.searchParams.get("phone") || "");
  if (url.port || (!directChat && !sendLink)) return "";

  const chat = new URL(
    sendLink
      ? `https://wa.me/${url.searchParams.get("phone")}`
      : url.origin + url.pathname,
  );
  chat.searchParams.set(
    "text",
    "Hola, completé mi diagnóstico de Hualy Score y quiero solicitar el 50% de descuento en mi primer mes con Hualy.",
  );
  return chat.href;
}
async function readBody(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) return {};
  let size = 0;
  const dec = new TextDecoder();
  let str = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8500) {
        await reader.cancel();
        throw new Problem(413, "La solicitud supera el tamaño permitido.");
      }
      str += dec.decode(value, { stream: true });
    }
    str += dec.decode();
  } finally {
    reader.releaseLock();
  }
  const parsed = JSON.parse(str || "{}");
  if (!parsed || Array.isArray(parsed) || typeof parsed !== "object")
    throw new Problem(400, "Solicitud inválida.");
  return parsed;
}
function scrubMiss(url: string, err: unknown) {
  const path = new URL(url);
  const reason =
    err instanceof Error &&
    /página|sitio|dominio|redirecci|enlace|contenido/i.test(err.message)
      ? err.message
      : "No se pudo leer la página dentro del plazo.";
  return path.hostname + path.pathname + " · " + reason.slice(0, 130);
}
export async function gateway(
  req: Request,
  env: Env,
  sourceIp: string,
  transport: Transport,
) {
  try {
    const url = new URL(req.url),
      op = url.pathname.replace(/^\/api\//, "");
    if (op === "config" && req.method === "GET")
      return json({
        terms:
          env.HUALY_OFFER_TERMS ||
          "50% sobre el primer mes con Hualy. El equipo confirmará la activación y las condiciones aplicables.",
        offerUrl: offerWhatsApp(env.HUALY_OFFER_URL),
        infoUrl: httpsLink(env.HUALY_INFO_URL),
      });
    if (req.method !== "POST") throw new Problem(405, "Método no permitido.");
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin)
      throw new Problem(403, "Origen no autorizado.");
    if (!req.headers.get("content-type")?.includes("application/json"))
      throw new Problem(415, "Se requiere JSON.");
    if (
      ![
        "start",
        "home",
        "more",
        "manual",
        "context",
        "answers",
        "report",
        "get",
        "save",
        "promo",
        "share",
        "shared",
      ].includes(op)
    )
      throw new Problem(404, "Ruta desconocida.");
    const b = await readBody(req),
      supabase = env.SUPABASE_URL,
      token = env.HUALY_GATEWAY_TOKEN;
    if (!supabase || !token)
      throw new Problem(
        503,
        "La conexión de Hualy con Supabase necesita configuración.",
      );
    const endpoint = new URL("/functions/v1/diagnostico", supabase);
    if (
      endpoint.protocol !== "https:" ||
      !endpoint.hostname.endsWith(".supabase.co")
    )
      throw new Problem(503, "Destino de servicio inválido.");
    const client = await fingerprint("rate:" + token + ":" + sourceIp);
    const [id, owner] = /^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(
      req.headers.get("authorization")?.slice(7) || "",
    )
      ? req.headers.get("authorization")!.slice(7).split(".")
      : ["", ""];
    async function edge(action: string, payload: Record<string, unknown> = {}) {
      const headers: Record<string, string> = {
        "content-type": "application/json",
        "x-hualy-gateway": token!,
      };
      if (action === "report" || action === "context") {
        headers["x-hualy-ai-envelope"] = env.HUALY_AI_ENVELOPE || "";
        headers["x-hualy-model"] = env.OPENAI_MODEL || "gpt-4.1-mini";
      }
      const r = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...payload,
          id,
          token: owner,
          op: action,
          client,
        }),
        redirect: "manual",
        signal: AbortSignal.timeout(55000),
      });
      if (r.status >= 300 && r.status < 400) {
        await r.body?.cancel();
        throw new Problem(
          502,
          "El servicio devolvió una redirección inesperada.",
        );
      }
      const data = await r.json().catch(() => ({}));
      if (!r.ok)
        throw new Problem(
          r.status,
          typeof data.error === "string"
            ? data.error
            : "No se pudo comunicar con la función de diagnóstico.",
        );
      return data;
    }
    if (op === "start") {
      let target: URL;
      try {
        target = cleanUrl(typeof b.url === "string" ? b.url : "");
        if (!safeReadPath(target)) throw Error();
      } catch {
        throw new Problem(
          422,
          "Introduce una página pública de tu negocio, por ejemplo, tuempresa.com.",
        );
      }
      return json(await edge("start", { url: target.href }), 201);
    }
    if (op === "home" || op === "more") {
      const claim = await edge("claimCrawl", { stage: op });
      if (claim.view) return json(claim);
      const pages: Page[] = [],
        missed: string[] = [];
      const fetchOne = async (link: string) => {
        try {
          const { html, url: finalUrl } = await readPublicPage(
            link,
            transport,
            claim.url,
          );
          return { page: extractPage(html, finalUrl) };
        } catch (e) {
          return { miss: scrubMiss(link, e) };
        }
      };
      // Limit simultaneously open connections. Preserve the commercial priority of the links.
      for (let i = 0; i < claim.targets.length; i += 2) {
        const results = await Promise.all(
          (claim.targets as string[]).slice(i, i + 2).map(fetchOne),
        );
        for (const result of results) {
          if (result.page && !pages.some((p) => p.url === result.page!.url))
            pages.push(result.page);
          if (result.miss) missed.push(result.miss);
        }
      }
      return json(
        await edge("finishCrawl", { lease: claim.lease, pages, missed }),
      );
    }
    if (op === "save" || op === "promo") {
      const saved = await edge(op, { lead: b.lead });
      if (saved.ok !== true)
        throw new Problem(
          502,
          "No pudimos confirmar que la solicitud se guardó.",
        );
      const hook = httpsLink(env.HUALY_LEAD_WEBHOOK_URL);
      if (hook && b.lead) {
        try {
          const sent = await fetch(hook, {
            method: "POST",
            redirect: "manual",
            signal: AbortSignal.timeout(4000),
            headers: {
              "content-type": "application/json",
              "idempotency-key": "hualy:" + id,
            },
            body: JSON.stringify({
              event: "diagnosis.saved",
              id,
              lead: b.lead,
            }),
          });
          await sent.body?.cancel();
          if (!sent.ok) console.warn("hualy_webhook", sent.status);
        } catch {
          console.warn("hualy_webhook_unavailable");
        }
      }
      return json(
        op === "promo"
          ? { ...saved, whatsappUrl: offerWhatsApp(env.HUALY_OFFER_URL) }
          : saved,
      );
    }
    const payload =
      op === "manual"
        ? { manual: b.manual }
        : op === "answers" || op === "report"
          ? { answers: b.answers }
          : op === "shared"
            ? { share: b.share }
            : {};
    return json(await edge(op, payload));
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return json({ error: "JSON inválido." }, 400);
    console.error(
      "hualy_gateway_failure",
      e instanceof Error ? e.name : "unknown",
      e instanceof Error
        ? e.message.replace(/https?:\/\/\S+/g, "[host]").slice(0, 110)
        : "",
    );
    return json(
      {
        error:
          "No se pudo conectar con el servicio. Vuelve a intentar esta etapa.",
      },
      503,
    );
  }
}
