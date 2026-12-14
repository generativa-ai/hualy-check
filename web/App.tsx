import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Globe2,
  KeyRound,
  Link2,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
  X,
} from "lucide-react";
import { example } from "virtual:hualy-example";
import type { Manual, View } from "../supabase/functions/_shared/types";
import { readInBrowser } from "./reader";
import { Presence, InterviewIntro, EvaluationSteps } from "./Presence";
import { ConversationAudio } from "./conversation";
import MicrophoneButton from "./MicrophoneSetup";
import VoiceQuestion from "./VoiceQuestion";
import { interviewProgress } from "../supabase/functions/_shared/interview";
import { nextInterviewStep } from "./interviewStep";
import { DigitalResult } from "./Quadrant";
import type { Digital } from "../supabase/functions/_shared/digital";
import Landing from "./Landing";
import { LeadPhone, leadPhone } from "./LeadPhone";
import Dashboard from "./Dashboard";
import Interview from "./Interview";
import { BrandIcon, BrandLogo } from "./Brand";
import { Radar, ScoreRing } from "./charts";
import "./app.css";

type Screen =
  | "landing"
  | "work"
  | "manual"
  | "intro"
  | "digital"
  | "card"
  | "sample"
  | "interview"
  | "report"
  | "example"
  | "public"
  | "error";
type DialogKind =
  | "digital"
  | "save"
  | "promo"
  | "learn"
  | "share"
  | "private"
  | "privacy"
  | null;
type Summary = {
  business: string;
  score: number | null;
  classification: string;
  coverage: number;
  dimensions: { label: string; score: number | null }[];
};
type Config = { terms: string; infoUrl: string; country?: string };
const remembered = () => {
  try {
    return sessionStorage.getItem("hualy-session") || "";
  } catch {
    return "";
  }
};
function remember(v: string) {
  try {
    sessionStorage.setItem("hualy-session", v);
  } catch {
    /* private browsing */
  }
}
async function api(op: string, payload: unknown = {}, auth = "") {
  const res = await fetch("/api/" + op, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(auth ? { authorization: "Bearer " + auth } : {}),
    },
    body: JSON.stringify(payload),
    referrerPolicy: "no-referrer",
    cache: "no-store",
    keepalive: op === "digital-compare",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      typeof data.error === "string"
        ? data.error
        : "El servicio no respondió. Inténtalo de nuevo.",
    );
  return data;
}
function jump(hash: string) {
  if (location.pathname.startsWith("/q/"))
    document.title = "Hualy Score · Diagnóstico comercial";
  if (location.hash !== hash || location.pathname !== "/")
    history.pushState(null, "", "/" + hash);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function downloadReport(view: View) {
  if (!view.report) return;
  const r = view.report;
  const txt = [
    "HUALY SCORE",
    view.context?.name || view.url,
    "",
    r.score === null
      ? "Sin puntuación global"
      : "Hualy Score " + r.score + "/100",
    "Cobertura " + r.coverage + "%",
    r.summary,
    "",
    "DIMENSIONES",
    ...r.dimensions.flatMap((d) => [
      d.label +
        " · " +
        (d.score === null ? "Sin evaluar" : d.score + "/100") +
        " · Peso " +
        d.weight +
        "%",
      d.why,
      ...d.evidence.map(
        (e) => e.origin + " · " + e.text + (e.url ? " (" + e.url + ")" : ""),
      ),
      ...d.strengths,
      ...d.issues,
      ...d.opportunities,
      "",
    ]),
    "RECORRIDO DEL CLIENTE",
    ...r.journey.map((j) => j.label + " · " + j.status + " · " + j.detail),
    "",
    "HUALY MATCH · " + r.match.level,
    r.match.explanation,
    ...r.match.reasons.map((item) => item.need + " · " + item.feature),
    "",
    "PLAN DE ACCIÓN",
    ...r.actions.flatMap((a) => [
      a.tier.toUpperCase() + " · " + a.area,
      a.action,
      "Hallazgo: " + a.problem,
      "Motivo: " + a.why,
      "Impacto potencial: " + a.impact,
      "Esfuerzo: " + a.effort + " · Estimación: " + a.time,
      ...(a.example ? ["Ejemplo: " + a.example] : []),
      "",
    ]),
  ].join("\n");
  const href = URL.createObjectURL(
    new Blob([txt], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = href;
  a.download = "Hualy-Score-informe.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => {
      el?.close();
    };
  }, []);
  return (
    <dialog
      className="hs-dialog"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="hs-dialog-in">
        <button
          type="button"
          aria-label="Cerrar ventana"
          className="hs-close"
          onClick={close}
        >
          <X size={19} />
        </button>
        <BrandIcon size={36} />
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
function LinkField({
  url,
  privateLink = false,
  onCopy,
}: {
  url: string;
  privateLink?: boolean;
  onCopy?: () => void;
}) {
  const [copied, setCopied] = useState(false),
    input = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onCopy?.();
    } catch {
      input.current?.focus();
      input.current?.select();
    }
  }
  return (
    <div className="hs-link">
      <label htmlFor="result-link">
        {privateLink ? "Tu enlace privado" : "Enlace al resumen"}
      </label>
      <div>
        <input
          ref={input}
          readOnly
          value={url}
          id="result-link"
          onFocus={(e) => e.target.select()}
        />
        <button onClick={() => void copy()} type="button">
          {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
    </div>
  );
}
function LeadForm({
  view,
  mode,
  terms,
  country,
  busy,
  error,
  submit,
}: {
  view: View;
  mode: "promo" | "save";
  terms: string;
  country?: string;
  busy: boolean;
  error: string;
  submit: (data: Record<string, unknown>) => void;
}) {
  const company = view.manual?.name || view.context?.name || "";
  const domain = new URL(view.url).hostname.replace(/^www\./, "");
  const needsCompany =
    !view.manual?.name &&
    (!company || company.toLowerCase().replace(/^www\./, "") === domain);
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const phone = leadPhone(f);
    if (phone === null) {
      const input = event.currentTarget.elements.namedItem(
        "phone",
      ) as HTMLInputElement;
      input.setCustomValidity(
        "Revisa el número o selecciona el país de tu teléfono.",
      );
      input.reportValidity();
      return;
    }
    submit({
      name: f.get("name"),
      company: f.get("company") || company,
      email: f.get("email"),
      whatsapp: phone,
      consent: f.get("consent") === "on",
    });
  }
  return (
    <form className="hs-form" onSubmit={send}>
      <p>
        {mode === "promo"
          ? terms
          : "Recibe el enlace privado para volver a este diagnóstico y descarga el informe con tu plan de acción."}
      </p>
      {mode === "promo" && (
        <p>
          Completa los datos de tu empresa. El equipo de Hualy te contactará por
          correo para dar seguimiento a tu solicitud.
        </p>
      )}
      <label>
        {mode === "promo" ? "Nombre de contacto" : "Nombre"}
        <input name="name" autoComplete="given-name" maxLength={90} required />
      </label>
      <label>
        {mode === "promo"
          ? "Correo electrónico de contacto"
          : "Correo electrónico"}
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={190}
          required
        />
      </label>
      {(mode === "promo" || needsCompany) && (
        <label>
          Empresa
          <input
            name="company"
            defaultValue={needsCompany ? "" : company}
            autoComplete="organization"
            maxLength={110}
            required
          />
        </label>
      )}
      <LeadPhone country={country} required={mode === "promo"} />
      <label className="hs-check">
        <input type="checkbox" name="consent" />
        <span>
          {mode === "promo"
            ? "También quiero recibir novedades y ofertas de Hualy (opcional)."
            : "Quiero recibir comunicaciones comerciales de Hualy. Puedo guardar mi diagnóstico sin marcar esta opción."}
        </span>
      </label>
      {error && (
        <p role="alert" className="hs-error">
          {error}
        </p>
      )}
      <button className="hs-primary" type="submit" disabled={busy}>
        {busy ? (
          <LoaderCircle className="hs-spin" size={17} />
        ) : (
          <LockKeyhole size={17} />
        )}{" "}
        {mode === "promo"
          ? "Enviar solicitud del 50%"
          : "Guardar y recibir mi plan"}
      </button>
    </form>
  );
}
function ManualForm({
  retry,
  view,
  busy,
  error,
  submit,
}: {
  view: View;
  busy: boolean;
  error: string;
  retry: () => void;
  submit: (m: Manual) => void;
}) {
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormData(e.currentTarget);
    submit({
      name: String(v.get("name")),
      description: String(v.get("description")),
      model: v.get("model") as Manual["model"],
      channels: String(v.get("channels") || ""),
    });
  }
  return (
    <section className="hs-focus">
      <div className="hs-panel">
        <div className="hs-icon">
          <Globe2 />
        </div>
        <p className="hs-overline">Exploración del sitio</p>
        <h1>Cuéntanos sobre tu negocio</h1>
        <p>
          No pudimos leer el contenido de{" "}
          <strong>{new URL(view.url).hostname}</strong>. Puedes continuar con
          información declarada. Las dimensiones sin evidencia quedarán
          pendientes.
        </p>
        <button
          type="button"
          className="hs-secondary"
          disabled={busy}
          onClick={retry}
        >
          Volver a leer el sitio
        </button>
        {view.missed.length > 0 && (
          <details>
            <summary>Ver detalle de la lectura</summary>
            <p>{view.missed[0]}</p>
          </details>
        )}
        <form className="hs-form" onSubmit={send}>
          <label>
            Nombre de la empresa
            <input
              name="name"
              required
              maxLength={90}
              autoComplete="organization"
            />
          </label>
          <label>
            ¿Qué ofrecen y para quién?
            <textarea
              name="description"
              required
              minLength={12}
              maxLength={420}
              rows={3}
            />
          </label>
          <label>
            ¿Cómo se realiza la venta?
            <select name="model" defaultValue="leads">
              <option value="leads">Consultas y cotizaciones</option>
              <option value="store">Compra directa en línea</option>
              <option value="mixed">Ambos recorridos</option>
              <option value="unknown">No lo sé</option>
            </select>
          </label>
          <label>
            Canales de atención <small>(opcional)</small>
            <input
              name="channels"
              maxLength={160}
              placeholder="Por ejemplo, WhatsApp y correo"
            />
          </label>
          {error && (
            <p className="hs-error" role="alert">
              {error}
            </p>
          )}
          <button className="hs-primary" disabled={busy}>
            Continuar a la entrevista
          </button>
        </form>
      </div>
    </section>
  );
}
function SocialLinks({
  data,
  url,
  track,
}: {
  data: Digital;
  url: string;
  track: (e: string) => void;
}) {
  const message =
    (data.score === null
      ? "Analicé la presencia digital de " + data.domain
      : data.domain +
        " obtuvo " +
        data.score +
        "/100 en Hualy Score · " +
        data.profile) + ". ¿Dónde está tu empresa? Pruébalo gratis.";
  const [copied, setCopied] = useState(false);
  const copy = useRef<HTMLParagraphElement>(null);
  async function copyPost() {
    try {
      await navigator.clipboard.writeText(message + " " + url);
      setCopied(true);
      track("copy");
    } catch {
      if (copy.current) window.getSelection()?.selectAllChildren(copy.current);
    }
  }
  const links = [
    [
      "LinkedIn",
      "linkedin",
      "https://www.linkedin.com/sharing/share-offsite/?url=" +
        encodeURIComponent(url),
    ],
    [
      "X",
      "x",
      "https://twitter.com/intent/tweet?" +
        new URLSearchParams({ text: message, url }),
    ],
    [
      "WhatsApp",
      "whatsapp",
      "https://wa.me/?text=" + encodeURIComponent(message + " " + url),
    ],
  ];
  return (
    <>
      <img
        className="hq-preview"
        src={url + ".png"}
        alt={"Tarjeta de " + data.domain}
      />
      <p ref={copy}>{message}</p>
      <button className="hq-post" onClick={copyPost}>
        {copied ? "Texto y enlace copiados" : "Copiar texto y enlace"}
      </button>
      <div className="hq-social">
        {links.map(([title, id, href]) => (
          <a
            key={id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track(id)}
          >
            {title}
          </a>
        ))}
      </div>
      <LinkField url={url} onCopy={() => track("copy")} />
    </>
  );
}
function App() {
  const [screen, setScreen] = useState<Screen>("landing"),
    [view, setView] = useState<View | null>(null),
    [index, setIndex] = useState(0),
    [voice, setVoice] = useState<ConversationAudio | null>(null),
    [stage, setStage] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [dialog, setDialog] = useState<DialogKind>(null),
    [dialogError, setDialogError] = useState(""),
    [dialogBusy, setDialogBusy] = useState(false),
    [share, setShare] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null),
    [config, setConfig] = useState<Config>({
      terms: "50% de descuento durante el primer mes con Hualy.",
      infoUrl: "https://hualy.ai/",
    });
  const [card, setCard] = useState<Digital | null>(null);
  const referral = useRef("");
  const preparation = useRef<
    { key: string; result: Promise<View | null> } | undefined
  >(undefined);
  const comparing = useRef("");
  const [comparisonStatus, setComparisonStatus] = useState<{
    id: string;
    state: string;
  }>();
  function prepareInterview(key: string) {
    if (preparation.current?.key === key) return preparation.current.result;
    const result = api("context", {}, key)
      .then((r) => r.view as View)
      .catch(async () => {
        const restored = await api("get", {}, key).catch(() => null);
        return restored?.view?.phase === "interview"
          ? (restored.view as View)
          : null;
      });
    preparation.current = { key, result };
    void result.then((ready) => {
      if (ready && auth.current === key)
        setView((current) =>
          current?.id === ready.id && current.phase === "context"
            ? {
                ...ready,
                digital: current.digital?.comparison
                  ? current.digital
                  : ready.digital,
                digital_share: current.digital_share || ready.digital_share,
              }
            : current,
        );
      if (!ready && preparation.current?.key === key)
        preparation.current = undefined;
    });
    return result;
  }
  function track(event: string) {
    void api("digital-event", { event }, auth.current).catch(() => {});
  }
  const freshReport = useRef<View | null>(null);
  const auth = useRef(""),
    serial = useRef(0),
    progressing = useRef(false);
  const open = (value: DialogKind) => {
    setDialogError("");
    setDialog(value);
  };
  function home(method = false) {
    serial.current++;
    progressing.current = false;
    setBusy(false);
    setError("");
    setDialog(null);
    setScreen("landing");
    jump(method ? "#metodo" : "");
    if (method)
      requestAnimationFrame(() =>
        document.getElementById("metodo")?.scrollIntoView(),
      );
  }
  function showExample() {
    serial.current++;
    progressing.current = false;
    setBusy(false);
    setError("");
    setScreen("sample");
    jump("#ejemplo");
  }
  async function run(
    work: (n: number) => Promise<void>,
    where: "landing" | "error" | "inline" = "error",
  ) {
    if (progressing.current) return;
    progressing.current = true;
    const n = ++serial.current;
    setBusy(true);
    setError("");
    try {
      await work(n);
    } catch (e) {
      if (serial.current === n) {
        setError(
          e instanceof Error ? e.message : "Se interrumpió la conexión.",
        );
        if (where !== "inline") setScreen(where);
        else setScreen((prior) => (prior === "work" ? "error" : prior));
      }
    } finally {
      if (serial.current === n) {
        setBusy(false);
        progressing.current = false;
      }
    }
  }
  async function advance(v: View, key: string, n: number) {
    while (
      ["new", "home", "context"].includes(v.phase) &&
      !(v.phase === "context" && v.digital)
    ) {
      if (serial.current !== n) return;
      setScreen("work");
      setView(v);
      const op =
        v.phase === "new" ? "home" : v.phase === "home" ? "more" : "context";
      setStage(op === "home" ? 0 : op === "more" ? 1 : 2);
      const content =
        op === "more" &&
        ["metadata", "pending"].includes(v.sources[0]?.reading || "")
          ? await readInBrowser(v, false)
          : undefined;
      if (serial.current !== n) return;
      v = (await api(op, { content }, key)).view;
    }
    if (serial.current !== n) return;
    setView(v);
    if (v.phase === "manual") setScreen("manual");
    else if (v.phase === "done") setScreen("report");
    else if (v.phase === "context" && v.digital) {
      setIndex(0);
      setScreen("digital");
      void prepareInterview(key);
    } else {
      const pending = v.questions.findIndex((q) => !v.answers[q.id]);
      setIndex(pending >= 0 ? pending : v.questions.length - 1);
      setVoice(null);
      setScreen(
        Object.keys(v.answers).length
          ? "interview"
          : v.digital
            ? "digital"
            : "intro",
      );
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function start(url: string) {
    void run(async (n) => {
      const result = await api("start", { url, referral: referral.current });
      if (serial.current !== n) return;
      referral.current = "";
      auth.current = result.view.id + "." + result.token;
      remember(auth.current);
      jump("#evaluacion");
      try {
        await advance(result.view, auth.current, n);
      } catch (e) {
        if (serial.current === n) {
          setScreen("error");
          setError(
            e instanceof Error ? e.message : "No se pudo completar la lectura.",
          );
        }
      }
    }, "landing");
  }
  function restore(key: string) {
    void run(async (n) => {
      if (!key)
        throw Error("Abre tu enlace privado para recuperar el diagnóstico.");
      setScreen("work");
      setStage(-1);
      auth.current = key;
      const r = await api("get", {}, key);
      if (serial.current !== n) return;
      remember(key);
      await advance(r.view, key, n);
    });
  }
  function loadShared(id: string) {
    void run(async (n) => {
      setScreen("work");
      setStage(-1);
      const s = await api("shared", { share: id });
      if (serial.current === n) {
        setSummary(s);
        setScreen("public");
      }
    });
  }
  function route() {
    serial.current++;
    progressing.current = false;
    setBusy(false);
    setError("");
    setDialog(null);
    const hash = location.hash;
    const publicId = location.pathname.match(/^\/q\/([a-f0-9-]{36})$/)?.[1];
    if (publicId) {
      referral.current = publicId;
      void run(async (n) => {
        setScreen("work");
        setStage(-1);
        const result = await api("digital-public", { share: publicId });
        if (n === serial.current) {
          setCard(result);
          setScreen("card");
        }
      });
    } else if (hash === "#ejemplo") showExample();
    else if (hash === "#informe-ejemplo") setScreen("example");
    else if (hash.startsWith("#r=")) restore(hash.slice(3));
    else if (hash.startsWith("#s=")) loadShared(hash.slice(3));
    else if (hash === "#evaluacion") restore(remembered());
    else home(hash === "#metodo");
  }
  useEffect(() => {
    route();
    window.addEventListener("hashchange", route);
    void fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (v) setConfig(v);
      })
      .catch(() => {});
    return () => window.removeEventListener("hashchange", route);
  }, []);
  const comparisonId =
    view?.digital && view.digital.score !== null && !view.digital.comparison
      ? view.id
      : undefined;
  useEffect(() => {
    if (
      screen !== "digital" ||
      !comparisonId ||
      comparing.current === comparisonId
    )
      return;
    comparing.current = comparisonId;
    const key = auth.current;
    setComparisonStatus({ id: comparisonId, state: "pending" });
    void (async () => {
      let status = "unavailable";
      try {
        for (let attempt = 0; attempt < 18; attempt++) {
          const result = await api("digital-compare", {}, key);
          status = result.status;
          if (status === "ready") {
            setView((current) =>
              current?.id === comparisonId
                ? { ...current, digital: result.digital }
                : current,
            );
            break;
          }
          if (status !== "pending" || key !== auth.current) break;
          await new Promise((resolve) => setTimeout(resolve, 5500));
        }
      } catch {
        status = "unavailable";
      }
      setComparisonStatus((current) =>
        current?.id === comparisonId
          ? {
              id: comparisonId,
              state: status === "pending" ? "unavailable" : status,
            }
          : current,
      );
    })();
  }, [comparisonId, screen]);
  useEffect(() => () => voice?.close(), [voice]);
  useEffect(() => {
    if (screen !== "interview" && voice) setVoice(null);
  }, [screen, voice]);
  function answer(value: string) {
    if (!view) return;
    void run(async (n) => {
      const question = view.questions[index];
      const answerText =
        question.partialQuote &&
        !view.answers[question.id] &&
        !question.options.includes(value) &&
        (question.answeredFrom || !["No lo sé", "No aplica"].includes(value)) &&
        question.partialQuote.length + value.length + 3 <= 350
          ? question.partialQuote + " · " + value
          : value;
      const next = { ...view.answers, [question.id]: answerText };
      const result = await api(
        "answers",
        { answers: next, voice: !!voice },
        auth.current,
      );
      if (serial.current !== n) return;
      const updated: View = result.view;
      if (updated.id !== view.id)
        throw Error("La sesión de entrevista cambió.");
      const pending = nextInterviewStep(updated, index);
      setView(updated);
      if (pending !== null) {
        setIndex(pending);
        return;
      }
      window.scrollTo(0, 0);
      setStage(3);
      setScreen("work");
      try {
        const final = await api("report", {}, auth.current);
        if (serial.current === n) {
          freshReport.current = final.view;
          setView(final.view);
          setScreen("report");
          window.scrollTo(0, 0);
        }
      } catch (e) {
        setScreen("interview");
        throw e;
      }
    }, "inline");
  }
  function manual(m: Manual) {
    void run(async (n) => {
      const r = await api("manual", { manual: m }, auth.current);
      await advance(r.view, auth.current, n);
    }, "inline");
  }
  async function saveLead(data: Record<string, unknown>) {
    if (!view || dialogBusy) return;
    const requestingPromo = dialog === "promo";
    setDialogBusy(true);
    setDialogError("");
    try {
      const saved = await api(
        requestingPromo ? "promo" : "save",
        { lead: data },
        auth.current,
      );
      if (saved.ok !== true)
        throw Error("No pudimos confirmar que la solicitud se guardó.");
      setView({
        ...view,
        saved: true,
        promo_interest: requestingPromo || view.promo_interest,
      });
      open("private");
    } catch (e) {
      setDialogError(
        e instanceof Error ? e.message : "No se pudieron guardar los datos.",
      );
    } finally {
      setDialogBusy(false);
    }
  }
  async function makeShare() {
    if (dialogBusy) return;
    setDialogBusy(true);
    setDialogError("");
    try {
      const r = await api(
        dialog === "digital" ? "digital-share" : "share",
        {},
        auth.current,
      );
      if (dialog === "digital")
        setView((v) => (v ? { ...v, digital_share: r.share } : v));
      setShare(r.share);
    } catch (e) {
      setDialogError(
        e instanceof Error ? e.message : "No se pudo crear el enlace.",
      );
    } finally {
      setDialogBusy(false);
    }
  }
  const startAgain = () => home(),
    isLanding = screen === "landing",
    quadrant = ["card", "digital", "sample"].includes(screen),
    dark =
      isLanding ||
      quadrant ||
      screen === "work" ||
      screen === "intro" ||
      (screen === "interview" && voice),
    promoDone = Boolean(view?.saved && view?.promo_interest);
  return (
    <>
      <a
        className="hs-skip"
        href="#contenido"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("contenido")?.focus();
        }}
      >
        Saltar al contenido
      </a>
      <header className={dark ? "hs-header hs-header-dark" : "hs-header"}>
        <div className="hs-nav">
          {isLanding ? (
            <>
              <BrandLogo variant="white" />
              <nav aria-label="Navegación principal" className="hl-nav">
                <a href="#metodo">Cómo funciona</a>
                <a href="#ejemplo">
                  Ver ejemplo <ArrowUpRight size={16} />
                </a>
              </nav>
            </>
          ) : (
            <>
              <button
                className="hs-brand"
                onClick={startAgain}
                aria-label="Hualy Score, inicio"
              >
                <BrandLogo variant={dark ? "white" : "color"} />
              </button>
              <nav aria-label="Navegación principal">
                <button onClick={startAgain}>Nueva evaluación</button>
              </nav>
            </>
          )}
        </div>
      </header>
      <main
        className={isLanding || quadrant ? "hs-main-landing" : undefined}
        id="contenido"
        tabIndex={-1}
      >
        {((screen === "work" && stage >= 0) ||
          screen === "intro" ||
          screen === "manual" ||
          screen === "interview") && (
          <EvaluationSteps
            interview={
              screen === "intro" ||
              screen === "interview" ||
              (screen === "work" && stage === 3)
            }
            manual={screen === "manual" || !!view?.manual}
            complete={screen === "work" && stage === 3}
            dark={!!dark}
          />
        )}
        {isLanding && <Landing onStart={start} busy={busy} error={error} />}
        {screen === "card" && card && (
          <DigitalResult data={card} onTry={startAgain} />
        )}
        {screen === "sample" && example.digital && (
          <DigitalResult
            data={example.digital}
            example
            onTry={startAgain}
            onReport={() => {
              jump("#informe-ejemplo");
              setScreen("example");
            }}
          />
        )}
        {screen === "digital" && view?.digital && (
          <DigitalResult
            data={view.digital}
            comparisonStatus={
              comparisonStatus?.id === view.id
                ? comparisonStatus.state
                : undefined
            }
            interviewBusy={busy}
            interviewError={error}
            owner={view.digital}
            onReport={
              view.phase === "done"
                ? () => {
                    setScreen("report");
                    window.scrollTo(0, 0);
                  }
                : undefined
            }
            voice={view.voiceAvailable}
            token={auth.current}
            onTry={startAgain}
            onShare={() => {
              setShare(view.digital_share || "");
              open("digital");
            }}
            onTrack={track}
            onNext={(session) => {
              if (progressing.current) {
                session?.close();
                return;
              }
              const key = auth.current;
              void run(async (n) => {
                const ready =
                  view.phase === "context" ? await prepareInterview(key) : view;
                if (
                  n !== serial.current ||
                  !ready ||
                  ready.phase !== "interview"
                ) {
                  session?.close();
                  if (n === serial.current)
                    throw Error(
                      "No pudimos iniciar la entrevista. Vuelve a intentarlo.",
                    );
                  return;
                }
                track("interview");
                setVoice(session || null);
                setScreen("interview");
                window.scrollTo(0, 0);
              }, "inline");
            }}
          />
        )}
        {screen === "work" && stage === 3 && (
          <section className="hx-scene hx-intro" role="status">
            <div className="hx-stage">
              <div className="hx-caption">
                Gracias, ya tengo tus respuestas.
              </div>
              <h1>Preparando tu diagnóstico</h1>
              <p>
                Estoy reuniendo lo que me contaste y las señales de tu negocio.
              </p>
            </div>
          </section>
        )}
        {((screen === "work" && stage !== 3) || screen === "intro") && (
          <Presence
            key={stage < 0 ? "restore" : view?.id}
            view={stage < 0 ? null : view}
            stage={stage}
            token={auth.current}
          >
            {screen === "intro" && view && (
              <InterviewIntro
                view={view}
                startVoice={(session) => {
                  setVoice(session);
                  setScreen("interview");
                  window.scrollTo(0, 0);
                }}
                startWritten={() => {
                  setScreen("interview");
                  window.scrollTo(0, 0);
                }}
              />
            )}
          </Presence>
        )}
        {screen === "error" && (
          <section className="hs-focus">
            <div className="hs-panel">
              <div className="hs-icon">
                <Link2 />
              </div>
              <h1>La evaluación está en pausa</h1>
              <p role="alert">{error}</p>
              <div className="hs-button-row">
                <button
                  className="hs-primary"
                  onClick={() =>
                    location.pathname.startsWith("/q/")
                      ? route()
                      : location.hash.startsWith("#s=")
                        ? loadShared(location.hash.slice(3))
                        : restore(auth.current || remembered())
                  }
                >
                  Volver a intentar
                </button>
                <button className="hs-secondary" onClick={startAgain}>
                  Volver al inicio
                </button>
              </div>
            </div>
          </section>
        )}
        {screen === "manual" && view && (
          <ManualForm
            retry={() => start(view.url)}
            view={view}
            busy={busy}
            error={error}
            submit={manual}
          />
        )}
        {screen === "interview" && view && voice && view.questions[index] && (
          <VoiceQuestion
            key={view.id + view.questions[index].id}
            session={voice}
            nextQuestion={view.questions[index + 1]}
            store={view.context?.model === "store"}
            lastAnswer={
              index > 0 ? view.answers[view.questions[index - 1].id] : undefined
            }
            question={view.questions[index]}
            token={auth.current}
            saved={view.answers[view.questions[index].id] || ""}
            index={index}
            total={view.questions.length}
            busy={busy}
            error={error}
            submit={answer}
            write={() => setVoice(null)}
            previous={index ? () => setIndex(index - 1) : undefined}
          />
        )}
        {screen === "interview" &&
          view &&
          !voice &&
          view.voiceAvailable &&
          typeof navigator.mediaDevices?.getUserMedia === "function" &&
          typeof AudioWorkletNode !== "undefined" && (
            <MicrophoneButton
              className="hs-secondary hv-mode"
              label="Continuar con voz"
              disabled={busy}
              onReady={setVoice}
            />
          )}
        {screen === "interview" && view && !voice && (
          <Interview
            key={view.id}
            view={view}
            index={index}
            busy={busy}
            error={error}
            onIndex={(i) => {
              setIndex(i);
              setError("");
            }}
            onInquiry={async (question, inquiry) =>
              (await api("inquiry", { question, inquiry }, auth.current)).reply
            }
            onSubmit={answer}
          />
        )}
        {((screen === "report" && view) || screen === "example") && (
          <Dashboard
            key={screen === "example" ? "example" : view!.id}
            view={screen === "example" ? example : view!}
            example={screen === "example"}
            audioToken={
              screen === "report" && view?.voiceAvailable
                ? auth.current
                : undefined
            }
            autoPlay={freshReport.current === view}
            onQuadrant={() => {
              setScreen(screen === "example" ? "sample" : "digital");
              window.scrollTo(0, 0);
            }}
            onSave={() => open(view?.saved ? "private" : "save")}
            onShare={() => {
              setShare(view?.share_id || "");
              open("share");
            }}
            onPromo={() => open(promoDone ? "private" : "promo")}
            onLearn={() => open("learn")}
            onEdit={() => {
              if (screen === "example") {
                home();
                return;
              }
              if (!view) return;
              const { questions, answers } = interviewProgress(
                view.questions,
                view.answers,
              );
              setView({ ...view, questions, answers });
              setIndex(0);
              setScreen("interview");
              setError("");
              window.scrollTo(0, 0);
            }}
          />
        )}
        {screen === "public" && summary && (
          <section className="hs-focus">
            <div className="hs-panel hs-public">
              <p className="hs-overline">
                <ShieldCheck size={15} /> Resumen compartido
              </p>
              <h1>{summary.business}</h1>
              <ScoreRing score={summary.score} large />
              <h2>{summary.classification}</h2>
              <p>Cobertura del diagnóstico · {summary.coverage}%</p>
              <Radar values={summary.dimensions.map((d) => d.score)} />
              <p>
                El Hualy Score orienta sobre la preparación comercial de la
                empresa.
              </p>
              <button className="hs-primary" onClick={startAgain}>
                Evaluar mi negocio gratis
              </button>
            </div>
          </section>
        )}
      </main>
      <footer
        className={isLanding ? "hs-footer hs-footer-landing" : "hs-footer"}
      >
        <div>
          {isLanding ? (
            remembered() && (
              <button
                onClick={() => {
                  jump("#evaluacion");
                  restore(remembered());
                }}
              >
                Mi diagnóstico
              </button>
            )
          ) : (
            <BrandLogo />
          )}
          <button onClick={() => open("privacy")}>
            <ShieldCheck size={15} /> Privacidad del diagnóstico
          </button>
        </div>
      </footer>
      {dialog && (
        <Modal
          close={() => {
            if (!dialogBusy) open(null);
          }}
          title={
            dialog === "digital"
              ? "Comparte tu cuadrante"
              : dialog === "save"
                ? "Guarda tu diagnóstico"
                : dialog === "promo"
                  ? "Solicita el 50% para tu empresa"
                  : dialog === "private"
                    ? promoDone
                      ? "Solicitud registrada"
                      : "Tu diagnóstico está guardado"
                    : dialog === "share"
                      ? "Comparte tu resumen"
                      : dialog === "learn"
                        ? "Hualy en tu negocio"
                        : "Privacidad del diagnóstico"
          }
        >
          {(dialog === "save" || dialog === "promo") && view && (
            <LeadForm
              mode={dialog}
              view={view}
              terms={config.terms}
              country={config.country}
              busy={dialogBusy}
              error={dialogError}
              submit={(d) => void saveLead(d)}
            />
          )}
          {dialog === "private" && view && (
            <>
              {promoDone && (
                <p role="status">
                  Recibimos tu solicitud del 50%. El equipo de Hualy te
                  contactará al correo que indicaste.
                </p>
              )}
              <p>
                Este enlace permite recuperar la entrevista y el plan completo.
                Consérvalo en privado.
              </p>
              <LinkField
                url={location.origin + location.pathname + "#r=" + auth.current}
                privateLink
              />
              <button
                className="hs-primary"
                onClick={() => downloadReport(view)}
              >
                <Download size={16} /> Descargar informe
              </button>
            </>
          )}
          {dialog === "digital" && view?.digital && (
            <>
              <p>
                La tarjeta pública incluye el dominio, perfil, fecha, puntajes y
                comparación. Tus respuestas, contactos y recomendaciones
                permanecen privados.
              </p>
              {share ? (
                <SocialLinks
                  data={view.digital}
                  url={location.origin + "/q/" + share}
                  track={track}
                />
              ) : (
                <button
                  className="hs-primary"
                  disabled={dialogBusy}
                  onClick={() => void makeShare()}
                >
                  <Link2 size={16} />
                  {dialogBusy ? "Creando…" : "Crear enlace público"}
                </button>
              )}
              {dialogError && (
                <p role="alert" className="hs-error">
                  {dialogError}
                </p>
              )}
            </>
          )}
          {dialog === "share" && (
            <>
              <p>
                El resumen público contiene el dominio, los puntajes y la
                cobertura. Las respuestas, el plan y los datos de contacto
                permanecen en tu diagnóstico privado.
              </p>
              {share ? (
                <LinkField
                  url={location.origin + location.pathname + "#s=" + share}
                />
              ) : (
                <button
                  className="hs-primary"
                  disabled={dialogBusy}
                  onClick={() => void makeShare()}
                >
                  <Link2 size={16} /> Crear enlace al resumen
                </button>
              )}
              {dialogError && (
                <p role="alert" className="hs-error">
                  {dialogError}
                </p>
              )}
            </>
          )}
          {dialog === "learn" && view && (
            <>
              <p>
                Hualy ayuda a tu equipo a enfocar su tiempo en las oportunidades
                con más posibilidades de cerrar.
              </p>
              <ul className="hs-offer-list">
                <li>
                  <strong>
                    Habla con prospectos que tienen intención de comprar
                  </strong>
                  <span>
                    Hualy conversa con cada interesado, identifica qué necesita
                    y pasa a tu equipo los leads con potencial junto con el
                    contexto para avanzar.
                  </span>
                </li>
                <li>
                  <strong>
                    Recupera oportunidades que todavía pueden cerrar
                  </strong>
                  <span>
                    Hualy retoma el contacto cuando alguien necesita más tiempo
                    para decidir. Tu equipo puede intervenir cuando esa persona
                    vuelve a mostrar interés.
                  </span>
                </li>
                <li>
                  <strong>Mejora la calidad de los leads que llegan</strong>
                  <span>
                    Si conectas tus campañas, Hualy envía señales de leads
                    calificados y ventas cerradas para ayudar a Meta y Google a
                    encontrar más personas con intención de compra.
                  </span>
                </li>
              </ul>
              {view.report?.match.level === "Alta" && (
                <button
                  className="hs-primary"
                  onClick={() => open(promoDone ? "private" : "promo")}
                >
                  {promoDone
                    ? "Ver mi solicitud"
                    : "Solicitar el 50% de descuento"}
                </button>
              )}
              <a
                className="hs-secondary"
                href={config.infoUrl || "https://hualy.ai/"}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver sitio web <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </>
          )}
          {dialog === "privacy" && (
            <>
              <p>
                Hualy consulta tu dominio en Trustpilot y los perfiles públicos
                enlazados. Usa los resultados web por dominio en comparaciones
                agregadas y registra acciones de compartir, descargas y
                referidos. Hualy lee páginas públicas de tu negocio y combina
                las señales con las respuestas que elijas dar. Cuando una página
                depende de JavaScript, Jina Reader puede recibir la dirección
                pública sin parámetros para obtener el contenido y una captura.
                OpenAI procesa la interpretación comercial y Supabase guarda la
                evaluación. Si eliges la entrevista por voz, ElevenLabs recibe
                el audio para transcribirlo. Hualy guarda cada respuesta
                transcrita. Puedes corregirla desde el diagnóstico.
              </p>
              <p>
                El enlace privado da acceso al diagnóstico completo. Compartir
                crea otro enlace con el dominio y el resumen numérico. La
                autorización para comunicaciones comerciales es opcional.
              </p>
              <button className="hs-secondary" onClick={() => open(null)}>
                Entendido
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
