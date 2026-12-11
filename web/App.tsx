import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  Check,
  CheckCircle2,
  CircleMinus,
  Copy,
  Download,
  FileSearch,
  Globe2,
  KeyRound,
  Link2,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  ScanLine,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { example } from "virtual:hualy-example";
import type { Manual, View } from "../supabase/functions/_shared/types";
import Landing from "./Landing";
import Dashboard from "./Dashboard";
import Interview from "./Interview";
import { Radar, ScoreRing, SignalMark } from "./charts";
import "./app.css";

type Screen =
  | "landing"
  | "work"
  | "manual"
  | "interview"
  | "report"
  | "example"
  | "public"
  | "error";
type DialogKind =
  "save" | "promo" | "learn" | "share" | "private" | "privacy" | null;
type Summary = {
  business: string;
  score: number | null;
  classification: string;
  coverage: number;
  dimensions: { label: string; score: number | null }[];
};
type Config = { terms: string; offerUrl: string; infoUrl: string };
const stages = [
  {
    title: "Explorando tu negocio",
    detail: "Leyendo la página principal de tu sitio.",
    Icon: Globe2,
  },
  {
    title: "Identificando tus puntos de contacto",
    detail: "Revisando los enlaces comerciales disponibles.",
    Icon: FileSearch,
  },
  {
    title: "Analizando tu propuesta comercial",
    detail: "Relacionando las señales con las preguntas de tu entrevista.",
    Icon: ScanLine,
  },
  {
    title: "Evaluando la experiencia de tus potenciales clientes",
    detail:
      "Combinando las páginas y tus respuestas para construir el diagnóstico.",
    Icon: Activity,
  },
];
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
  if (location.hash !== hash)
    history.pushState(null, "", location.pathname + location.search + hash);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function downloadPlan(view: View) {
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
  a.download = "Hualy-Score-plan-de-accion.txt";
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
        <SignalMark size={33} />
        <h2 id="dialog-title">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
function LinkField({
  url,
  privateLink = false,
}: {
  url: string;
  privateLink?: boolean;
}) {
  const [copied, setCopied] = useState(false),
    input = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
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
  opensWhatsApp,
  busy,
  error,
  submit,
}: {
  view: View;
  mode: "promo" | "save";
  terms: string;
  opensWhatsApp: boolean;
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
    submit({
      name: f.get("name"),
      company: f.get("company") || company,
      email: f.get("email"),
      whatsapp: f.get("whatsapp") || "",
      consent: f.get("consent") === "on",
    });
  }
  return (
    <form className="hs-form" onSubmit={send}>
      <p>
        {mode === "promo"
          ? terms
          : "Recibe el enlace privado para volver a este diagnóstico y descarga tu plan de acción."}
      </p>
      {mode === "promo" && opensWhatsApp && (
        <p>
          Guardaremos tu solicitud antes de abrir la conversación con Hualy.
        </p>
      )}
      <label>
        Nombre
        <input name="name" autoComplete="given-name" maxLength={90} required />
      </label>
      <label>
        Correo electrónico
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={190}
          required
        />
      </label>
      {needsCompany && (
        <label>
          Empresa
          <input
            name="company"
            autoComplete="organization"
            maxLength={110}
            required
          />
        </label>
      )}
      <label>
        WhatsApp <small>(opcional)</small>
        <input name="whatsapp" type="tel" autoComplete="tel" maxLength={32} />
      </label>
      <label className="hs-check">
        <input type="checkbox" name="consent" />
        <span>
          Quiero recibir comunicaciones comerciales de Hualy. Puedo guardar mi
          diagnóstico sin marcar esta opción.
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
          ? opensWhatsApp
            ? "Guardar y abrir WhatsApp"
            : "Solicitar mi descuento"
          : "Guardar y recibir mi plan"}
      </button>
    </form>
  );
}
function ManualForm({
  view,
  busy,
  error,
  submit,
}: {
  view: View;
  busy: boolean;
  error: string;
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
function App() {
  const [screen, setScreen] = useState<Screen>("landing"),
    [view, setView] = useState<View | null>(null),
    [index, setIndex] = useState(0),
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
      offerUrl: "",
      infoUrl: "",
    });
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
    setScreen("example");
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
    while (["new", "home", "context"].includes(v.phase)) {
      if (serial.current !== n) return;
      setScreen("work");
      setView(v);
      const op =
        v.phase === "new" ? "home" : v.phase === "home" ? "more" : "context";
      setStage(op === "home" ? 0 : op === "more" ? 1 : 2);
      v = (await api(op, {}, key)).view;
    }
    if (serial.current !== n) return;
    setView(v);
    if (v.phase === "manual") setScreen("manual");
    else if (v.phase === "done") setScreen("report");
    else {
      setIndex(
        Math.max(
          0,
          v.questions.findIndex((q) => !v.answers[q.id]),
        ),
      );
      setScreen("interview");
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function start(url: string) {
    void run(async (n) => {
      const result = await api("start", { url });
      if (serial.current !== n) return;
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
    if (hash === "#ejemplo") showExample();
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
  function answer(value: string) {
    if (!view) return;
    void run(async (n) => {
      const next = { ...view.answers, [view.questions[index].id]: value };
      const result = await api("answers", { answers: next }, auth.current);
      if (serial.current !== n) return;
      setView(result.view);
      if (index < view.questions.length - 1) {
        setIndex(index + 1);
        return;
      }
      setStage(3);
      setScreen("work");
      try {
        const final = await api("report", { answers: next }, auth.current);
        if (serial.current === n) {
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
      if (requestingPromo && saved.whatsappUrl)
        location.assign(saved.whatsappUrl);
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
      const r = await api("share", {}, auth.current);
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
    current = stages[stage],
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
      <header className="hs-header">
        <div className="hs-nav">
          <button
            className="hs-brand"
            onClick={() => home()}
            aria-label="Hualy Score, inicio"
          >
            <span className="hs-mark">
              <SignalMark size={32} />
            </span>
            <span>
              Hualy<span className="hs-brand-score">Score</span>
            </span>
          </button>
          <span className="hs-descriptor">AI Commercial Intelligence</span>
          <nav aria-label="Navegación principal">
            {isLanding ? (
              <>
                <button onClick={() => home(true)} aria-label="Cómo funciona">
                  <span className="hs-method-long">Cómo funciona</span>
                  <span className="hs-method-short">Método</span>
                </button>
                <button className="hs-nav-example" onClick={showExample}>
                  Ver ejemplo
                </button>
              </>
            ) : (
              <button onClick={startAgain}>Nueva evaluación</button>
            )}
            {isLanding && remembered() && (
              <button
                className="hs-return"
                onClick={() => {
                  jump("#evaluacion");
                  restore(remembered());
                }}
              >
                Mi diagnóstico
              </button>
            )}
          </nav>
        </div>
      </header>
      <main id="contenido" tabIndex={-1}>
        {isLanding && (
          <Landing
            onStart={start}
            onExample={showExample}
            busy={busy}
            error={error}
          />
        )}
        {screen === "work" && (
          <section className="hs-focus">
            <div className="hs-panel hs-work" role="status" aria-live="polite">
              <div className="hs-scan">
                <SignalMark size={51} />
              </div>
              <p className="hs-overline">
                {view ? new URL(view.url).hostname : "Hualy Score"}
              </p>
              <h1>{current?.title || "Recuperando el diagnóstico"}</h1>
              <p>{current?.detail || "Consultando la evaluación guardada."}</p>
              {current && (
                <ol>
                  {stages.map((step, i) => (
                    <li
                      className={i === stage ? "now" : i < stage ? "past" : ""}
                      key={step.title}
                    >
                      {view?.manual && i < 2 ? (
                        <CircleMinus size={19} />
                      ) : i < stage ? (
                        <CheckCircle2 size={19} />
                      ) : i === stage ? (
                        <LoaderCircle size={19} className="hs-spin" />
                      ) : (
                        <step.Icon size={19} />
                      )}
                      <span>
                        {step.title}
                        {view?.manual && i < 2
                          ? i === 0
                            ? " · Sitio inaccesible"
                            : " · Sin evaluar"
                          : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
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
                    location.hash.startsWith("#s=")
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
          <ManualForm view={view} busy={busy} error={error} submit={manual} />
        )}
        {screen === "interview" && view && (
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
            onSubmit={answer}
          />
        )}
        {((screen === "report" && view) || screen === "example") && (
          <Dashboard
            key={screen === "example" ? "example" : view!.id}
            view={screen === "example" ? example : view!}
            example={screen === "example"}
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
      <footer className="hs-footer">
        <div>
          <span>
            <SignalMark size={23} /> Hualy Score
          </span>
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
            dialog === "save"
              ? "Guarda tu diagnóstico"
              : dialog === "promo"
                ? "Activa tu 50% de descuento"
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
              opensWhatsApp={Boolean(config.offerUrl)}
              busy={dialogBusy}
              error={dialogError}
              submit={(d) => void saveLead(d)}
            />
          )}
          {dialog === "private" && view && (
            <>
              <p>
                {promoDone
                  ? "Guardamos tu interés en la promoción junto con tus datos. "
                  : " "}
                Este enlace permite recuperar la entrevista y el plan completo.
                Consérvalo en privado.
              </p>
              <LinkField
                url={location.origin + location.pathname + "#r=" + auth.current}
                privateLink
              />
              <button className="hs-primary" onClick={() => downloadPlan(view)}>
                <Download size={16} /> Descargar plan de acción
              </button>
              {promoDone && config.offerUrl && (
                <a
                  className="hs-secondary"
                  href={config.offerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={16} /> Abrir WhatsApp de Hualy
                </a>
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
              <p>{view.report?.match.explanation}</p>
              <ul className="hs-offer-list">
                {view.report?.match.reasons.map((r) => (
                  <li key={r.need}>
                    <strong>{r.need}</strong>
                    <span>{r.feature}</span>
                  </li>
                ))}
              </ul>
              {config.infoUrl ? (
                <a
                  className="hs-primary"
                  href={config.infoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Conocer Hualy
                </a>
              ) : (
                <button className="hs-secondary" onClick={() => open(null)}>
                  Volver a mi diagnóstico
                </button>
              )}
            </>
          )}
          {dialog === "privacy" && (
            <>
              <p>
                Hualy lee páginas públicas de tu negocio y combina las señales
                con las respuestas que elijas dar. OpenAI procesa la
                interpretación comercial y Supabase guarda la evaluación.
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
