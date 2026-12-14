import { readPeerSites } from "./peerReader";
import { publicSignals } from "./publicSignals";
import { emailLead } from "./leadEmail";
import { pagePreview } from "./preview";
import { browserEvidence, readEvidence, screenshotPreview } from "./dynamic";
import {
  cleanUrl,
  readEntryPage,
  readPublicPage,
  safeReadPath,
  sameBusiness,
  type Transport,
} from "./net";
import { fingerprint } from "../supabase/functions/_shared/crypto";
import type { Page } from "../supabase/functions/_shared/types";
export type Env = {
  SUPABASE_URL?: string;
  HUALY_GATEWAY_TOKEN?: string;
  HUALY_AI_ENVELOPE?: string;
  OPENAI_MODEL?: string;
  HUALY_INFO_URL?: string;
  HUALY_OFFER_TERMS?: string;
  HUALY_LEAD_WEBHOOK_URL?: string;
  BREVO_API_KEY?: string;
  BREVO_FROM_EMAIL?: string;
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
async function readBody(req: Request, limit = 8500) {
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
      if (size > limit) {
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
      : "No se pudo completar la lectura de la página.";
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
    if (op === "config" && req.method === "GET") {
      const country = (req as Request & { cf?: { country?: string } }).cf?.country;
      return json({
        terms:
          env.HUALY_OFFER_TERMS ||
          "50% sobre el primer mes con Hualy. El equipo confirmará la activación y las condiciones aplicables.",
        infoUrl: httpsLink(env.HUALY_INFO_URL) || "https://hualy.ai/",
        ...(/^[A-Z]{2}$/.test(country || "") ? { country } : {}),
      });
    }
    if (req.method !== "POST") throw new Problem(405, "Método no permitido.");
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin)
      throw new Problem(403, "Origen no autorizado.");
    if (!req.headers.get("content-type")?.includes("application/json"))
      throw new Problem(415, "Se requiere JSON.");
    if (
      ![
        "speak",
        "transcribe",
        "preview-image",
        "preview",
        "inquiry",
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
        "digital-share", "digital-public", "digital-event", "digital-compare",
        "shared",
      ].includes(op)
    )
      throw new Problem(404, "Ruta desconocida.");
    const b = await readBody(req, op === "transcribe" ? 1400500 : op === "more" ? 280000 : 8500),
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
      if (action === "beginComparison" || action === "report" || action === "context" || action === "answers" || action === "inquiry" ||
          (action === "speak" && payload.reply === "inquiry")) {
        headers["x-hualy-ai-envelope"] = env.HUALY_AI_ENVELOPE || "";
        headers["x-hualy-model"] = env.OPENAI_MODEL || "gpt-4.1-mini";
      }
      if (action === "transcribe") headers["x-hualy-upload"] = "voice";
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
      if (
        action === "speak" &&
        r.ok &&
        r.headers.get("content-type")?.startsWith("audio/")
      )
        return new Response(r.body, {
          headers: {
            "content-type": "audio/mpeg",
            ...(r.headers.has("x-hualy-reply") ? { "x-hualy-reply": r.headers.get("x-hualy-reply")! } : {}),
            "cache-control": "no-store",
          },
        });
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
    if (op === "digital-compare") {
      const claim = await edge("beginComparison");
      if (claim.status !== "collect") return json(claim);
      const peerPages = await readPeerSites(claim.sources, claim.skip, transport);
      return json(await edge("finishComparison", { started:claim.started, peerPages }));
    }
    if (op === "digital-public") return json(await edge(op,{share:b.share}));
    if (op === "digital-event") return json(await edge(op,{event:b.event}));
    if (op === "speak") {
      const audio = await edge(op, {
        question: b.question,
        reply: b.reply,
        inquiry: b.inquiry,
        previous: b.previous,
      });
      if (!(audio instanceof Response))
        throw new Problem(503, "Audio no disponible.");
      return audio;
    }
    if (op === "transcribe")
      return json(
        await edge(op, { question: b.question, audio: b.audio, mime: b.mime }),
      );
    if (op === "inquiry")
      return json(await edge(op, { question: b.question, inquiry: b.inquiry }));
    if (op === "preview" || op === "preview-image") {
      const { view } = await edge("get");
      const index = b.index ?? 0;
      const source = Number.isInteger(index) && index >= 0 && index < 5 && view.sources?.[index];
      if (!source) return new Response(null, { status: 404 });
      if (op === "preview") {
        if (source.reading) {
          const entered = new URL(view.url);
          const matchesSource = entered.hostname === new URL(source.url).hostname;
          const input = index === 0 && entered.protocol === "https:" && matchesSource
            ? entered.href
            : source.url;
          const screenshot = await screenshotPreview(input, source.url).catch(() => undefined);
          return screenshot || json({document:null});
        }
        const page = await readPublicPage(source.url, transport, view.url);
        if (page.url !== source.url) return new Response(null, { status: 404 });
        const document = await pagePreview(page.html, page.url, transport);
        return json({ document });
      }
      const value = source.previewImage;
      if (!value) return new Response(null, { status: 404 });
      const asset = cleanUrl(value);
      const stem = new URL(asset.href);
      stem.pathname = stem.pathname.replace(/\.(?:png|jpe?g|webp)$/i, "");
      if (
        asset.protocol !== "https:" ||
        asset.search ||
        !sameBusiness(cleanUrl(view.url), asset) ||
        !/\.(?:png|jpe?g|webp)$/i.test(asset.pathname) ||
        !safeReadPath(stem)
      )
        return new Response(null, { status: 404 });
      const res = await transport(asset, AbortSignal.timeout(3500));
      const type = res.headers.get("content-type")?.split(";")[0] || "";
      const limit = 1000000;
      if (
        !res.ok ||
        !["image/png", "image/jpeg", "image/webp"].includes(type) ||
        Number(res.headers.get("content-length")) > limit ||
        !res.body
      ) {
        await res.body?.cancel();
        return new Response(null, { status: 404 });
      }
      const reader = res.body.getReader();
      const chunks: BlobPart[] = [];
      let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > limit) {
            await reader.cancel();
            return new Response(null, { status: 413 });
          }
          chunks.push(new Uint8Array(value));
        }
      } finally {
        reader.releaseLock();
      }
      return new Response(new Blob(chunks, { type }), {
        headers: {
          "content-type": type,
          "x-content-type-options": "nosniff",
          "cache-control": "private, no-store",
        },
      });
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
      return json(await edge("start", { url: target.href, referral:b.referral }), 201);
    }
    if (op === "home" || op === "more") {
      const claim = await edge("claimCrawl", { stage: op });
      if (claim.view) return json(claim);
      const renderedHome = claim.partial && browserEvidence(claim.partial, b.content);
      const signals = op==="more" && claim.home ? publicSignals(claim.home) : [];
      const pages: Page[] = [],
        missed: string[] = [];
      const fetchOne = async (link: string) => {
        try {
          const isEntry = op === "home";
          const { html, url: finalUrl } = isEntry
            ? await readEntryPage(link, transport)
            : await readPublicPage(link, transport, claim.url);
          const sameHost = new URL(link).hostname === new URL(finalUrl).hostname;
          const renderUrl = sameHost ? link : finalUrl;
          return { page: await readEvidence(html, finalUrl, renderUrl, isEntry) };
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
          if (result.page?.reading === "metadata")
            missed.push(new URL(result.page.url).hostname + " · Lectura parcial. Solo se pudo verificar la descripción publicada por el sitio.");
          if (result.page && !pages.some((p) => p.url === result.page!.url))
            pages.push(result.page);
          if (result.miss) missed.push(result.miss);
        }
      }
      return json(
        await edge("finishCrawl", { lease: claim.lease, pages, missed, renderedHome, signals:await signals }),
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
      if (saved.lead && env.BREVO_API_KEY && env.BREVO_FROM_EMAIL) {
        const delivered = await emailLead({
          apiKey: env.BREVO_API_KEY,
          from: env.BREVO_FROM_EMAIL,
          id,
          lead: saved.lead,
          promotion: op === "promo",
        });
        if (!delivered) console.warn("hualy_lead_email_failed");
      } else if (saved.lead && !hook) {
        console.warn("hualy_lead_email_unconfigured");
      }
      if (hook && b.lead) {
        try {
          const sent = await fetch(hook, {
            method: "POST",
            redirect: "manual",
            signal: AbortSignal.timeout(4000),
            headers: {
              "content-type": "application/json",
              "idempotency-key": "hualy:" + id + ":" + op,
            },
            body: JSON.stringify({
              event: "diagnosis.saved",
              promotion: op === "promo",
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
      return json({ ok: true });
    }
    const payload =
      op === "manual"
        ? { manual: b.manual }
        : op === "answers" || op === "report"
          ? { answers: b.answers, voice: op === "answers" && b.voice === true }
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
