import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  Globe2,
  Link2,
  MessageSquareQuote,
  Pause,
  Play,
  Scan,
  Check,
} from "lucide-react";
import type { View } from "../supabase/functions/_shared/types";
import "./presence.css";
import character from "./assets/hualy-personaje.png";

type Source = View["sources"][number];
type Scene = {
  kind: "web" | "social" | "review" | "cta";
  source?: Source;
  label: string;
  address: string;
  title: string;
  detail?: string;
};
const address = (url: string) => {
  try {
    const u = new URL(url);
    return (
      u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname)
    );
  } catch {
    return url;
  }
};
function scenesFor(view: View | null): Scene[] {
  if (!view) return [];
  const pages: Scene[] = view.sources.map((source) => ({
    kind: "web",
    label: "Página consultada",
    source,
    address: address(source.url),
    title: source.heading || source.title || address(source.url),
    detail: source.description,
  }));
  const socials: Scene[] = view.channels
    .filter(
      (c) =>
        c.type === "Red social" &&
        !/\/(?:share|sharer|intent|sharing)(?:[/?._]|$)/i.test(c.value),
    )
    .slice(0, 4)
    .map((c) => ({
      kind: "social",
      label: "Enlace publicado en el sitio",
      address: address(c.value),
      title: address(c.value).split("/")[0],
      detail: address(c.value).split("/").slice(1).filter(Boolean).join("/"),
    }));
  const reviews: Scene[] = view.sources
    .filter((s) => s.review)
    .map((s) => ({
      kind: "review",
      label: "Reseña publicada en el sitio",
      address: address(s.url),
      title: s.review!,
    }));
  const contact = view.sources.find((s) => s.cta);
  const button: Scene[] = contact
    ? [
        {
          kind: "cta",
          source: contact,
          label: "Llamada a la acción del sitio",
          address: address(contact.url),
          title: contact.cta!,
          detail: contact.heading || contact.title,
        },
      ]
    : [];
  return [
    ...pages.slice(0, 1),
    ...socials.slice(0, 1),
    ...reviews.slice(0, 1),
    ...button,
    ...pages.slice(1),
    ...socials.slice(1),
    ...reviews.slice(1),
  ];
}
function usePreview(source: string | undefined, token: string) {
  const [image, setImage] = useState("");
  useEffect(() => {
    setImage("");
    if (!source || !token) return;
    const controller = new AbortController();
    let objectUrl = "";
    void fetch("/api/preview-image", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
      },
      body: "{}",
      signal: controller.signal,
      referrerPolicy: "no-referrer",
    })
      .then(async (r) => {
        if (!r.ok || !r.headers.get("content-type")?.startsWith("image/"))
          return;
        const blob = await r.blob();
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setImage(objectUrl);
        }
      })
      .catch(() => {});
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source, token]);
  return image;
}

export function Presence({
  view,
  stage,
  token,
}: {
  view: View | null;
  stage: number;
  token: string;
}) {
  const scenes = scenesFor(view);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const image = usePreview(view?.sources[0]?.previewImage, token);
  const active = index % Math.max(1, scenes.length);
  const scene = scenes[active];
  useEffect(() => {
    if (paused || scenes.length < 2) return;
    const timer = window.setInterval(
      () => setIndex((i) => (i + 1) % scenes.length),
      3800,
    );
    return () => window.clearInterval(timer);
  }, [paused, scenes.length]);
  const restoring = stage < 0,
    manual = !!view?.manual,
    final = stage === 3;
  const heading = restoring
    ? "Recuperando tu diagnóstico"
    : final
      ? "Estamos conectando los hallazgos"
      : manual
        ? "Preparando tus preguntas"
        : "Así se ve tu presencia comercial";
  const status = restoring
    ? "Abriendo tu evaluación."
    : final
      ? "Cruzamos las señales con tus respuestas."
      : manual
        ? "Leemos los datos que compartiste."
        : [
            "Abriendo la página principal…",
            "Buscando páginas y puntos de contacto…",
            "Preparando las preguntas para tu negocio…",
          ][stage];
  const domain =
    view && !restoring ? address(view.url).split("/")[0] : "Hualy Score";
  return (
    <section className="hx-scene">
      <div className="hx-stage">
        <div className="hx-caption">
          <span className="hx-dot" />
          {domain}
        </div>
        <h1>{heading}</h1>
        <div className="hx-canvas" data-paused={paused || undefined}>
          <div className="hx-mist" aria-hidden="true" />
          <div
            className="hx-window"
            style={
              {
                "--site-color": scene?.source?.theme || "#d64b8c",
              } as CSSProperties
            }
          >
            <div className="hx-chrome">
              <i />
              <i />
              <i />
              <span>
                <Globe2 size={12} />
                {restoring ? "Hualy Score" : scene?.address || domain}
              </span>
            </div>
            <div className="hx-frame" key={scene?.kind + String(active)}>
              {!scene || restoring ? (
                <div className="hx-wait">
                  <Scan />
                  <strong>{manual ? view?.manual?.name : domain}</strong>
                  <span>
                    {manual
                      ? "Información compartida en la entrevista"
                      : restoring
                        ? "Recuperando evaluación"
                        : "Esperando la lectura del sitio"}
                  </span>
                </div>
              ) : scene.kind === "web" ? (
                <div className="hx-web">
                  {image && scene.source?.url === view?.sources[0]?.url && (
                    <img
                      src={image}
                      alt=""
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  )}
                  <div className="hx-webcopy">
                    <span>{scene.source?.brand || domain}</span>
                    <strong>{scene.title}</strong>
                    {scene.detail && <p>{scene.detail}</p>}
                    {scene.source?.cta && (
                      <b>
                        {scene.source.cta} <ArrowUpRight size={14} />
                      </b>
                    )}
                  </div>
                </div>
              ) : scene.kind === "cta" ? (
                <div className="hx-contact">
                  <small>Punto de conversión</small>
                  <p>{scene.detail}</p>
                  <strong>
                    {scene.title}
                    <ArrowUpRight size={20} />
                  </strong>
                </div>
              ) : scene.kind === "social" ? (
                <div className="hx-social">
                  <Link2 />
                  <small>Perfil enlazado</small>
                  <strong>{scene.detail || scene.title}</strong>
                  <span>{scene.title}</span>
                </div>
              ) : (
                <div className="hx-quote">
                  <MessageSquareQuote />
                  <blockquote>{scene.title}</blockquote>
                  <small>{scene.address}</small>
                </div>
              )}
            </div>
          </div>
          {scene && !restoring && (
            <div className="hx-note">
              <Check size={13} />
              {scene.label}
            </div>
          )}
        </div>
        {scenes.length > 1 && !restoring && (
          <div className="hx-controls" aria-label="Escenas de la exploración">
            {scenes.map((s, i) => (
              <button
                type="button"
                key={s.kind + s.address + i}
                aria-label={s.label + ", " + s.address}
                aria-pressed={i === active}
                onClick={() => {
                  setPaused(true);
                  setIndex(i);
                }}
              >
                <i />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Reproducir recorrido" : "Pausar recorrido"}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          </div>
        )}
        <p role="status" className="hx-status">
          {status}
        </p>
      </div>
    </section>
  );
}

export function InterviewIntro({
  view,
  start,
}: {
  view: View;
  start: (voice: boolean) => void;
}) {
  const canRecord = !!(
    view.voiceAvailable &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof AudioWorkletNode !== "undefined"
  );
  return (
    <section className="hx-scene hx-intro">
      <div className="hx-stage">
        <div className="hv-character" aria-hidden="true">
          <img src={character} alt="" />
        </div>
        <div className="hx-caption">
          {view.context?.name || address(view.url)} · Entrevista
        </div>
        <h1>
          {view.sources.length
            ? "Ya vi cómo se presenta tu negocio online."
            : "Ya conozco el contexto de tu negocio."}
        </h1>
        <p>
          Ahora cuéntame qué pasa cuando llega un cliente. Te haré{" "}
          {view.questions.length} preguntas breves para afinar tu diagnóstico.
        </p>
        <button className="hx-primary" onClick={() => start(canRecord)}>
          Empezar entrevista <ArrowUpRight size={18} />
        </button>
        {canRecord ? (
          <>
            <small>
              Al empezar, permite el micrófono. Hualy escuchará después de cada
              pregunta y guardará tu respuesta cuando hagas una pausa. Puedes
              pausar la entrevista cuando quieras.
            </small>
            <button className="hx-quiet" onClick={() => start(false)}>
              Prefiero responder por escrito
            </button>
          </>
        ) : (
          <small>
            {view.voiceAvailable
              ? "Este navegador admite la entrevista por escrito."
              : "La entrevista está disponible por escrito."}
          </small>
        )}
      </div>
    </section>
  );
}
