import {
  findPeerSites,
  peerScope,
  selectPeerSample,
  summarizePeers,
  verifyPeer,
  type PeerReading,
} from "../_shared/peers.ts";
import {
  digitalReview,
  card,
  narration,
  type SourceSignal,
} from "../_shared/digital.ts";
import { interviewAudio } from "../_shared/voice.ts";
import {
  answerIds,
  plain,
  publicView as baseView,
  type Answers,
  type Manual,
  type Page,
  type Phase,
  type Row,
} from "../_shared/types.ts";
import { fingerprint, openEnvelope, randomToken } from "../_shared/crypto.ts";
import {
  interviewWithAI,
  enrichReport,
  rememberTurn,
  answerInterviewInquiry,
} from "../_shared/ai.ts";
import {
  anticipatedPrompt,
  baseContext,
  conversationalPrompt,
  interviewProgress,
} from "../_shared/interview.ts";
import {
  buildReport,
  currentReport,
  reportSpeech,
} from "../_shared/scoring.ts";

declare const Deno: {
  env: { get: (key: string) => string | undefined };
  serve: (fn: (req: Request) => Promise<Response>) => void;
};
function publicView(r: Row) {
  return {
    ...baseView(r),
    ...(r.phase === "interview" ? directInterview(r) : {}),
    voiceAvailable: Boolean(Deno.env.get("ELEVENLABS_API_KEY")),
  };
}
function directInterview(r: Row) {
  const { questions, answers } = interviewProgress(r.questions, r.answers);
  return { questions, answers };
}
type Payload = {
  question?: string;
  reply?: string;
  inquiry?: string;
  previous?: string;
  audio?: string;
  mime?: string;
  op: string;
  id?: string;
  token?: string;
  client?: string;
  url?: string;
  stage?: "home" | "more";
  lease?: string;
  pages?: Page[];
  renderedHome?: Page;
  missed?: string[];
  manual?: Manual;
  answers?: Answers;
  voice?: boolean;
  share?: string;
  referral?: string;
  event?: string;
  signals?: SourceSignal[];
  peerPages?: Page[][];
  started?: string;
  lead?: {
    name?: string;
    email?: string;
    company?: string;
    whatsapp?: string;
    consent?: boolean;
  };
};
class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const stop = (status: number, message: string): never => {
  throw new ApiError(status, message);
};
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function response(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
const dbUrl = Deno.env.get("SUPABASE_URL")!;
const modernKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
const dbKey =
  modernKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
async function db(
  path: string,
  method = "GET",
  body?: unknown,
  prefer = "return=representation",
) {
  const headers: Record<string, string> = {
    apikey: dbKey,
    "content-type": "application/json",
    Prefer: prefer,
  };
  if (dbKey.startsWith("eyJ")) headers.authorization = "Bearer " + dbKey;
  const r = await fetch(dbUrl + "/rest/v1/" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) {
    console.error("hualy_database", method, path.split("?")[0], r.status);
    throw new ApiError(
      503,
      "El almacenamiento no respondió. Vuelve a intentarlo.",
    );
  }
  const data = await r.text();
  return data ? JSON.parse(data) : null;
}
function snapshot(pages: Page[], url: string, date: string) {
  return digitalReview(
    pages,
    baseContext(pages, null, url),
    date,
    pages[0].publicSignals,
  );
}
async function recentPeers(key: string, ownHost: string) {
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  return (await db(
    "hualy_peer_samples?market=eq." +
      encodeURIComponent(key) +
      "&host=neq." +
      encodeURIComponent(ownHost) +
      "&observed=gte." +
      encodeURIComponent(since) +
      "&select=host,brand,x,y,score&order=observed.desc,host.asc&limit=1000",
  )) as PeerReading[];
}
async function throttle(bucket: string, max: number, seconds: number) {
  if (
    !(await db("rpc/hualy_take_limit", "POST", {
      p_bucket: bucket,
      p_limit: max,
      p_seconds: seconds,
    }))
  )
    stop(429, "Se alcanzó el límite de solicitudes. Inténtalo más tarde.");
}
async function update(
  id: string,
  patch: Partial<Row>,
  condition = "",
): Promise<Row> {
  const rows = await db(
    "hualy_assessments?id=eq." + id + condition,
    "PATCH",
    patch,
  );
  if (!rows?.length)
    stop(
      409,
      "Otra operación está en curso. Vuelve a intentar en unos segundos.",
    );
  return rows[0];
}
async function own(b: Payload): Promise<Row> {
  if (!uuid.test(b.id || "") || !/^[a-f0-9]{64}$/.test(b.token || ""))
    return stop(404, "No se encontró el diagnóstico privado.");
  const rows = await db(
    "hualy_assessments?id=eq." +
      b.id +
      "&owner_hash=eq." +
      (await fingerprint(b.token!)),
  );
  if (!rows[0]) stop(404, "No se encontró el diagnóstico privado.");
  const row: Row = rows[0];
  if (row.phase === "done") row.report = currentReport(row);
  return row;
}
function phase(r: Row, ...allowed: Phase[]) {
  if (!allowed.includes(r.phase))
    stop(409, "Esta etapa ya cambió. Actualiza el diagnóstico para continuar.");
}
const unlocked = () =>
  "&or=(lease_id.is.null,lease_until.lt." +
  encodeURIComponent(new Date().toISOString()) +
  ")";
async function lease(r: Row) {
  const id = crypto.randomUUID();
  const row = await update(
    r.id,
    { lease_id: id, lease_until: new Date(Date.now() + 85000).toISOString() },
    "&phase=eq." + r.phase + unlocked(),
  );
  return { ticket: id, row };
}
const release = { lease_id: null, lease_until: null };
const withLease = (id: string) => "&lease_id=eq." + id;
function readAnswers(input: unknown, required = false): Answers {
  if (
    !input ||
    typeof input !== "object" ||
    Object.keys(input).some(
      (k) => !answerIds.includes(k as (typeof answerIds)[number]),
    )
  )
    return stop(422, "Revisa las respuestas de la entrevista.");
  const a = Object.fromEntries(
    answerIds
      .map((k) => [k, plain((input as Answers)[k], 350)])
      .filter(([, v]) => v),
  );
  if (required && Object.keys(a).length !== answerIds.length)
    stop(
      422,
      "Responde las cinco preguntas. También puedes elegir «No lo sé» o «No aplica».",
    );
  return a;
}
let approvedFingerprint = "";
let validUntil = 0;
async function authenticate(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) stop(403, "Acceso no autorizado.");
  if (Date.now() > validUntil) {
    const settings = await db("hualy_gateway?id=eq.1&select=fingerprint");
    approvedFingerprint = settings[0]?.fingerprint || "";
    validUntil = Date.now() + (approvedFingerprint ? 60000 : 1000);
  }
  if ((await fingerprint(token)) !== approvedFingerprint)
    stop(403, "Acceso no autorizado.");
}
Deno.serve(async (req) => {
  try {
    if (req.method !== "POST")
      return response({ error: "Método no permitido." }, 405);
    const gate = req.headers.get("x-hualy-gateway") || "";
    await authenticate(gate);
    const voiceUpload = req.headers.get("x-hualy-upload") === "voice";
    const raw = await req.text();
    if (raw.length > (voiceUpload ? 1400500 : 135000))
      stop(413, "Solicitud demasiado grande.");
    const b = JSON.parse(raw) as Payload;
    if (!b || typeof b.op !== "string") stop(400, "Solicitud inválida.");
    const ip = plain(b.client, 72);
    if (!/^[a-f0-9]{64}$/.test(ip)) stop(400, "Solicitud inválida.");
    await throttle("api:" + ip, 180, 600);
    const ai = async () => ({
      key:
        Deno.env.get("OPENAI_API_KEY") ||
        (await openEnvelope(
          gate,
          req.headers.get("x-hualy-ai-envelope") || "",
        )),
      model:
        Deno.env.get("OPENAI_MODEL") ||
        req.headers.get("x-hualy-model") ||
        "gpt-4.1-mini",
    });
    if (b.op === "start") {
      await throttle("start:" + ip, 24, 3600);
      await throttle("start:all", 160, 86400);
      const token = randomToken();
      const referral =
        uuid.test(b.referral || "") &&
        (
          await db(
            "hualy_assessments?digital_share=eq." +
              b.referral +
              "&select=digital_share",
          )
        )[0]?.digital_share;
      const rows = await db("hualy_assessments", "POST", {
        owner_hash: await fingerprint(token),
        url: plain(b.url, 1500),
        phase: "new",
        referral: referral || null,
      });
      return response({ view: publicView(rows[0]), token }, 201);
    }
    if (b.op === "digital-public") {
      if (!uuid.test(b.share || "")) return stop(404, "Tarjeta no encontrada.");
      const row = (
        await db(
          "hualy_assessments?digital_share=eq." + b.share + "&select=digital",
        )
      )[0];
      if (!row?.digital) return stop(404, "Tarjeta no encontrada.");
      return response(card(row.digital));
    }
    if (b.op === "shared") {
      if (!uuid.test(b.share || "")) stop(404, "Resumen no encontrado.");
      const rows = await db(
        "hualy_assessments?share_id=eq." +
          b.share +
          "&phase=eq.done&select=url,report,context,pages,answers,manual",
      );
      if (!rows[0]?.report) stop(404, "Este resumen ya no está disponible.");
      const { url } = rows[0] as Row;
      const report = currentReport(rows[0]);
      return response({
        business: new URL(url).hostname,
        score: report!.score,
        coverage: report!.coverage,
        classification: report!.classification,
        dimensions: report!.dimensions.map((d) => ({
          label: d.label,
          score: d.score,
        })),
      });
    }
    const r = await own(b);
    if (b.op === "beginComparison" || b.op === "finishComparison") {
      if (!r.digital || r.digital.score === null || r.manual || !r.pages.length)
        return response({ status: "unavailable", digital: r.digital });
      if (r.digital.comparison)
        return response({ status: "ready", digital: r.digital });
      const scope = peerScope(r.pages);
      if (!scope)
        return response({ status: "unavailable", digital: r.digital });
      const filter = "&comparison_started_at=";
      const prior = r.comparison_started_at;
      if (b.op === "finishComparison") {
        if (!prior || prior !== b.started)
          return response({ status: "pending", digital: r.digital });
        const scores = (b.peerPages || [])
          .slice(0, 12)
          .map((pages) =>
            pages.length
              ? verifyPeer(pages.slice(0, 5), scope, r.created_at)
              : undefined,
          )
          .filter(
            (peer): peer is PeerReading =>
              !!peer && peer.host !== r.digital!.domain,
          );
        const entry = new URL(r.url);
        const ownSite = verifyPeer(r.pages, scope, r.created_at);
        if (
          ownSite &&
          entry.pathname === "/" &&
          !entry.search &&
          r.pages.every((p) => !p.reading || p.reading === "rendered")
        )
          scores.push(ownSite);
        const unique = [
          ...new Map(scores.map((peer) => [peer.host, peer])).values(),
        ];
        if (unique.length)
          await db(
            "hualy_peer_samples",
            "POST",
            unique.map((peer) => ({
              ...peer,
              market: scope.key,
              observed: new Date().toISOString(),
            })),
            "resolution=merge-duplicates,return=minimal",
          );
        const peers = await recentPeers(scope.key, r.digital.domain);
        const sample = selectPeerSample(
          peers.filter((peer) => peer.brand !== ownSite?.brand),
        );
        const comparison = summarizePeers(
          r.digital.score,
          scope.country,
          sample,
        );
        console.info("hualy_peer_comparison", {
          read: b.peerPages?.length ?? 0,
          verified: scores.length,
          sample: sample.length,
        });
        const digital = {
          ...r.digital,
          comparison,
          comparisonSources: comparison
            ? sample.slice(0, 30).map((p) => p.host)
            : [],
        };
        await update(
          r.id,
          { digital, comparison_finished: true },
          filter + "eq." + encodeURIComponent(prior),
        );
        return response({
          status: comparison ? "ready" : "unavailable",
          digital,
        });
      }
      const elapsed = prior ? Date.now() - Date.parse(prior) : Infinity;
      if (!r.comparison_finished && elapsed < 90000)
        return response({ status: "pending", digital: r.digital });
      if (elapsed < 86400000)
        return response({ status: "unavailable", digital: r.digital });
      const condition = prior ? "eq." + encodeURIComponent(prior) : "is.null";
      const now = new Date().toISOString();
      const locked = await db(
        "hualy_assessments?id=eq." + r.id + filter + condition,
        "PATCH",
        { comparison_started_at: now, comparison_finished: false },
      );
      if (!locked?.length)
        return response({ status: "pending", digital: r.digital });
      const peers = await recentPeers(scope.key, r.digital.domain);
      // Reuse a group with five distinct businesses. New eligible reviews still expand it.
      const ownSite = verifyPeer(r.pages, scope, r.created_at);
      const sample = selectPeerSample(
        peers.filter((peer) => peer.brand !== ownSite?.brand),
      );
      let sources: string[] = [];
      if (sample.length < 5) {
        await throttle("peer-search:all", 100, 86400);
        try {
          sources = await findPeerSites(
            await ai(),
            scope,
            r.digital.domain,
            peers.slice(0, 20).map((peer) => peer.host),
          );
        } catch {
          console.warn("hualy_peer_search_unavailable");
        }
      }
      return response({
        status: "collect",
        sources,
        skip: [r.digital.domain, ...peers.map((p) => p.host)],
        started: locked[0].comparison_started_at,
      });
    }
    if (b.op === "digital-share" || b.op === "digital-event") {
      if (!r.digital) return stop(409, "Todavía no hay un resultado digital.");
      if (b.op === "digital-event") {
        if (
          ![
            "linkedin",
            "x",
            "whatsapp",
            "png",
            "pdf",
            "copy",
            "interview",
          ].includes(b.event || "")
        )
          return stop(422, "Evento desconocido.");
        await db(
          "hualy_events",
          "POST",
          { assessment_id: r.id, event: b.event },
          "resolution=ignore-duplicates,return=minimal",
        );
        return response({ ok: true });
      }
      if (r.digital_share) return response({ share: r.digital_share });
      const updated = await db(
        "hualy_assessments?id=eq." +
          r.id +
          "&digital_share=is.null&select=digital_share",
        "PATCH",
        { digital_share: crypto.randomUUID() },
      );
      return response({
        share: updated[0]?.digital_share || (await own(b)).digital_share,
      });
    }
    if (b.op === "speak" || b.op === "transcribe" || b.op === "inquiry") {
      phase(
        r,
        ...(b.op === "speak" && b.reply === "digital"
          ? ["context" as const]
          : []),
        "interview",
        "done",
      );
      const digitalVoice =
        b.op === "speak" && b.reply === "digital" && r.digital;
      const summary = b.op === "speak" && b.reply === "report";
      if (summary && (r.phase !== "done" || !r.report))
        return stop(409, "El informe aún no está listo.");
      const question = directInterview(r).questions.find(
        (q) => q.id === b.question,
      );
      if (b.op === "inquiry") {
        if (!question) return stop(422, "Pregunta desconocida.");
        const inquiry = plain(b.inquiry, 350);
        if (!inquiry) return stop(422, "Falta la consulta.");
        await throttle("inquiry:" + r.id, 16, 3600);
        await throttle("inquiry:all", 1200, 86400);
        const reply = await answerInterviewInquiry(
          question,
          inquiry,
          directInterview(r).answers,
          r.context,
          ai,
        );
        return response({ reply });
      }
      if (!summary && !digitalVoice && !question)
        return stop(422, "Pregunta desconocida.");
      const key = Deno.env.get("ELEVENLABS_API_KEY");
      if (!key)
        return stop(
          503,
          "La voz de Hualy está temporalmente fuera de servicio.",
        );
      // A long response may require several uploads. Preserve an independent
      // allowance for spoken prompts, clarifications and the final summary.
      await throttle(b.op + ":" + r.id, b.op === "transcribe" ? 36 : 18, 3600);
      await throttle("voice:all", 1800, 86400);
      let spoken = digitalVoice
        ? narration(digitalVoice)
        : summary
          ? reportSpeech(r.report!)
          : question!.title;
      if (b.op === "speak" && b.reply === "next" && question) {
        // Select server-defined transitions only. Never synthesize a raw answer.
        const store = r.context?.model === "store";
        const previous = plain(b.previous, 350);
        spoken = previous
          ? conversationalPrompt(question, previous, store)
          : anticipatedPrompt(question, store);
      }
      if (b.op === "speak" && b.reply === "presence")
        spoken = "Sí, te escucho. Cuéntame, te sigo.";
      if (b.op === "speak" && b.reply === "inquiry" && question) {
        const inquiry = plain(b.inquiry, 350);
        if (!inquiry) return stop(422, "Falta la consulta.");
        spoken = await answerInterviewInquiry(
          question,
          inquiry,
          directInterview(r).answers,
          r.context,
          ai,
        );
      }
      const result = await interviewAudio(
        b.op,
        key,
        spoken,
        b.audio,
        b.mime,
        Deno.env.get("ELEVENLABS_VOICE_ID"),
      );
      if (b.op === "speak" && b.reply && !summary && result.ok)
        result.headers.set("x-hualy-reply", encodeURIComponent(spoken));
      return result;
    }
    if (b.op === "get") {
      if (
        !r.digital &&
        r.context &&
        !r.manual &&
        r.pages.length &&
        ["interview", "done"].includes(r.phase)
      ) {
        const result = snapshot(r.pages, r.url, r.created_at);
        const rows = await db(
          "hualy_assessments?id=eq." + r.id + "&digital=is.null&select=digital",
          "PATCH",
          { digital: result },
        );
        r.digital = rows[0]?.digital || (await own(b)).digital;
      }
      const saved = !!(
        await db(
          "hualy_leads?assessment_id=eq." + r.id + "&select=assessment_id",
        )
      ).length;
      return response({ view: { ...publicView(r), saved } });
    }
    if (b.op === "claimCrawl") {
      const home = b.stage === "home",
        expected = home ? "new" : "home";
      if (r.phase !== expected) return response({ view: publicView(r) });
      const { ticket } = await lease(r);
      return response({
        lease: ticket,
        url: r.url,
        home:
          !home && r.pages[0]
            ? {
                url: r.pages[0].url,
                brand: r.pages[0].brand,
                channels: r.pages[0].channels,
              }
            : undefined,
        partial:
          !home && ["metadata", "pending"].includes(r.pages[0]?.reading || "")
            ? r.pages[0]
            : undefined,
        targets: home
          ? [r.url]
          : (r.pages[0]?.next || []).slice(0, 4).map((p) => p.url),
      });
    }
    if (b.op === "finishCrawl") {
      if (!uuid.test(b.lease || "") || r.lease_id !== b.lease)
        stop(409, "La exploración ya cambió.");
      const home = r.phase === "new";
      phase(r, "new", "home");
      const supplied = (b.pages || []).slice(0, home ? 1 : 4);
      const pending = !home && r.pages[0]?.reading === "pending";
      const enhanced =
        !home &&
        (pending || r.pages[0]?.reading === "metadata") &&
        b.renderedHome?.reading === "browser";
      const unavailable = pending && !enhanced;
      const prior = enhanced ? [b.renderedHome!] : r.pages;
      const pages = unavailable ? [] : [...prior, ...supplied].slice(0, 5);
      if (!home && pages.length && b.signals?.length)
        pages[0].publicSignals = b.signals.slice(0, 10);
      const next = await update(
        r.id,
        {
          ...release,
          pages,
          missed: [
            ...(enhanced ? [] : r.missed),
            ...(unavailable
              ? [
                  "El sitio requiere JavaScript y no se pudo recuperar su contenido.",
                ]
              : []),
            ...(b.missed || []).slice(0, 4).map((v) => plain(v, 220)),
          ],
          phase: !pages.length ? "manual" : home ? "home" : "context",
          ...(!home && pages.length
            ? { digital: snapshot(pages, r.url, r.created_at) }
            : {}),
        },
        withLease(b.lease!),
      );
      return response({ view: publicView(next) });
    }
    if (b.op === "manual") {
      phase(r, "manual");
      const m = b.manual;
      if (
        !m ||
        !plain(m.name, 90) ||
        plain(m.description, 420).length < 12 ||
        !["store", "leads", "mixed", "unknown"].includes(m.model)
      )
        stop(
          422,
          "Indica el nombre y describe el negocio en al menos 12 caracteres.",
        );
      const manual = {
        name: plain(m!.name, 90),
        description: plain(m!.description, 420),
        model: m!.model,
        channels: plain(m!.channels, 160),
      };
      return response({
        view: publicView(
          await update(r.id, { phase: "context", manual }, "&phase=eq.manual"),
        ),
      });
    }
    if (b.op === "context" || b.op === "report") {
      const interview = b.op === "context";
      if (
        (interview && ["interview", "done"].includes(r.phase)) ||
        (!interview && r.phase === "done")
      )
        return response({ view: publicView(r) });
      phase(r, interview ? "context" : "interview");
      if (!interview) readAnswers(directInterview(r).answers, true);
      await throttle("ai:" + r.id, 8, 3600);
      await throttle("ai:all", 350, 86400);
      const { ticket } = await lease(r);
      try {
        const config = await ai();
        let patch: Partial<Row>;
        if (interview) {
          const result = await interviewWithAI(
            r.pages,
            r.manual,
            r.url,
            config,
          );
          patch = { ...result, phase: "interview" };
          if (r.pages.length && !r.manual && !r.digital) {
            patch.digital = snapshot(r.pages, r.url, r.created_at);
          }
        } else {
          const current = await own(b);
          const answers = readAnswers(directInterview(current).answers, true);
          const report = buildReport(r.pages, r.context!, answers, r.manual);
          patch = {
            report: await enrichReport(report, r.context!, answers, config),
            answers,
            phase: "done",
          };
        }
        return response({
          view: publicView(
            await update(r.id, { ...release, ...patch }, withLease(ticket)),
          ),
        });
      } catch (e) {
        await update(r.id, release, withLease(ticket));
        throw e;
      }
    }
    if (b.op === "answers") {
      phase(r, "interview", "done");
      const answers = readAnswers(b.answers);
      const progress = interviewProgress(r.questions, r.answers);
      const changed = answerIds.filter(
        (id) => answers[id] && answers[id] !== progress.answers[id],
      );
      if (!changed.length) return response({ view: publicView(r) });
      const [id] = changed;
      if (
        changed.length !== 1 ||
        (!progress.answers[id] && id !== progress.pending)
      )
        return stop(422, "Responde la pregunta actual antes de continuar.");
      if (answerIds.some((key) => progress.answers[key] && !answers[key]))
        return stop(409, "La entrevista cambió. Actualízala para continuar.");
      // The conditional PATCH already returns the latest locked assessment.
      const { ticket, row: current } = await lease(r);
      try {
        if (
          JSON.stringify(readAnswers(current.answers)) !==
          JSON.stringify(readAnswers(r.answers))
        )
          stop(
            409,
            "La entrevista cambió en otra ventana. Actualízala para continuar.",
          );
        const remembered = await rememberTurn(
          current.questions.map((q, index) =>
            q.id === id
              ? {
                  ...q,
                  title: progress.questions[index].title,
                  answeredFrom: undefined,
                }
              : q,
          ),
          current.answers,
          { ...current.answers, [id]: answers[id] },
          current.context,
          async () => {
            await throttle("turn:" + r.id, 16, 3600);
            await throttle("turn:all", 1200, 86400);
            return ai();
          },
          b.voice === true,
        );
        return response({
          view: publicView(
            await update(
              r.id,
              {
                ...release,
                ...remembered,
                phase: "interview",
                report: null,
                share_id: null,
              },
              withLease(ticket),
            ),
          ),
        });
      } catch (e) {
        await update(r.id, release, withLease(ticket));
        throw e;
      }
    }
    phase(r, "done");
    if (b.op === "share") {
      if (r.share_id) return response({ share: r.share_id });
      const latest = await db(
        "hualy_assessments?id=eq." + r.id + "&phase=eq.done&share_id=is.null",
        "PATCH",
        { share_id: crypto.randomUUID() },
      );
      return response({
        share: latest[0]?.share_id || (await own(b)).share_id,
      });
    }
    if (b.op === "promo") {
      const lead = b.lead === undefined ? null : validateLead(b.lead, r.id);
      const { row, ticket } = await lease(r);
      try {
        const report = currentReport(row);
        if (report?.match.level !== "Alta")
          return stop(422, "La promoción corresponde a compatibilidad alta.");
        // The existing RPC checks the stored match. Bring older reports up to
        // date under the same lease used for changes to interview answers.
        if (row.report?.match.level !== "Alta")
          await update(r.id, { report }, withLease(ticket));
        const result = await db("rpc/hualy_request_promo", "POST", {
          p_assessment: r.id,
          p_lead: lead,
        });
        if (result === "lead_required")
          return stop(422, "Guarda tus datos para solicitar la promoción.");
        if (result !== "saved")
          return stop(
            409,
            "El diagnóstico cambió. Actualízalo para solicitar la promoción.",
          );
      } finally {
        await update(r.id, release, withLease(ticket));
      }
      return response({ ok: true, lead });
    }
    if (b.op === "save") {
      const lead = validateLead(b.lead, r.id);
      await db(
        "hualy_leads?on_conflict=assessment_id",
        "POST",
        lead.whatsapp
          ? lead
          : Object.fromEntries(
              Object.entries(lead).filter(([key]) => key !== "whatsapp"),
            ),
        "resolution=merge-duplicates,return=minimal",
      );
      return response({ ok: true, lead });
    }
    return response({ error: "Acción desconocida." }, 404);
  } catch (e) {
    if (e instanceof ApiError) return response({ error: e.message }, e.status);
    if (e instanceof SyntaxError)
      return response({ error: "JSON inválido." }, 400);
    console.error(
      "hualy_operation_failed",
      e instanceof Error ? e.name : "Unknown",
    );
    return response(
      { error: "No se pudo completar esta etapa. Puedes volver a intentarlo." },
      503,
    );
  }
});

function validateLead(lead: Payload["lead"], assessmentId: string) {
  const name = plain(lead?.name, 90);
  const company = plain(lead?.company, 110);
  const email = plain(lead?.email, 190).toLowerCase();
  const consent = lead?.consent;
  if (
    !name ||
    !company ||
    !/^[^\s@]{1,64}@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email) ||
    typeof consent !== "boolean"
  )
    return stop(422, "Revisa el nombre, la empresa y el correo.");

  const whatsapp = plain(lead?.whatsapp, 35);
  if (
    whatsapp &&
    (!/^\+?[\d\s().-]{6,32}$/.test(whatsapp) ||
      whatsapp.replace(/\D/g, "").length < 6)
  )
    return stop(422, "Revisa el número de teléfono.");

  return {
    assessment_id: assessmentId,
    name,
    email,
    company,
    whatsapp: whatsapp || null,
    commercial_consent: consent,
    consent_at: consent ? new Date().toISOString() : null,
  };
}
