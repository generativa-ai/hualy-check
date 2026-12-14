import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, Globe2, MessagesSquare, Pause, Play, Scan } from "lucide-react";
import type { View } from "../supabase/functions/_shared/types";
import "./presence.css";
import { readInBrowser } from "./reader";
import { Character } from "./Character";
import MicrophoneButton from "./MicrophoneSetup";
import type { ConversationAudio } from "./conversation";

export function EvaluationSteps({ interview, manual, complete, dark }: {
  interview: boolean;
  manual: boolean;
  complete: boolean;
  dark: boolean;
}) {
  return (
    <div className="hx-steps" data-dark={dark} role="status" aria-atomic="true">
      <div className="hx-step" aria-current={!interview ? "step" : undefined}
        data-done={interview || undefined}>
        <i aria-hidden="true">{interview ? <Check /> : <Scan />}</i>
        <div>
          <small>{interview ? "Completado" : "Paso 1 de 2"}</small>
          <strong>{manual ? "Tu negocio" : "Presencia online"}</strong>
        </div>
      </div>
      <span className="hx-step-line" aria-hidden="true" />
      <div className="hx-step" aria-current={interview && !complete ? "step" : undefined}
        data-done={complete || undefined}>
        <i aria-hidden="true">{complete ? <Check /> : <MessagesSquare />}</i>
        <div>
          <small>{complete ? "Completado" : interview ? "Paso 2 de 2" : "A continuación"}</small>
          <strong>Entrevista</strong>
        </div>
      </div>
    </div>
  );
}

type Scene = {
  kind: "web" | "social" | "review" | "cta";
  page: number;
  label: string;
  title: string;
  href: string;
};
function address(url: string) {
  const u = new URL(url);
  return (
    u.hostname.replace(/^www\./, "") + (u.pathname === "/" ? "" : u.pathname)
  );
}
function scenesFor(view: View | null): Scene[] {
  if (!view?.sources.length) return [];
  const pages: Scene[] = view.sources.map((s, page) => ({
    kind: "web",
    page,
    label:
      s.reading === "metadata"
        ? "Lectura parcial · descripción del sitio"
        : "Página consultada",
    title: s.heading || s.title || address(s.url),
    href: s.url,
  }));
  const socials: Scene[] = view.channels
    .filter(
      (c) =>
        c.type === "Red social" &&
        /^https?:\/\//.test(c.value) &&
        !/\/(?:share|sharer|intent|sharing)(?:[/?._]|$)/i.test(c.value),
    )
    .slice(0, 4)
    .map((c) => ({
      kind: "social",
      page: Math.max(
        0,
        view.sources.findIndex((s) => s.socials?.includes(c.value)),
      ),
      label: "Enlace en el sitio",
      title: address(c.value),
      href: c.value,
    }));
  const details: Scene[] = [];
  for (const [page, s] of view.sources.entries()) {
    if (s.cta && !details.some((d) => d.kind === "cta"))
      details.push({
        kind: "cta",
        page,
        label: "Llamada a la acción",
        title: s.cta,
        href: s.url,
      });
    if (s.review && !details.some((d) => d.kind === "review"))
      details.push({
        kind: "review",
        page,
        label: "Reseña publicada",
        title: s.review,
        href: s.url,
      });
  }
  return [
    ...pages.slice(0, 1),
    ...details.slice(0, 1),
    ...socials.slice(0, 1),
    ...pages.slice(1),
    ...details.slice(1),
    ...socials.slice(1),
  ];
}

type Preview = { document?: string; image?: string };
function usePreviews(
  view: View | null,
  token: string,
  active?: number,
  next?: number,
) {
  const [previews, setPreviews] = useState<Record<number, Preview>>({});
  const loaded = useRef(new Set<number>());
  const resources = useRef(new Set<string>());
  const run = useRef(new AbortController());
  useEffect(() => {
    const controller = (run.current = new AbortController());
    const urls = resources.current;
    const indices = loaded.current;
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
      indices.clear();
    };
  }, []);
  useEffect(() => {
    const signal = run.current.signal;
    for (const index of [active, next]) {
      if (
        index === undefined ||
        !view?.sources[index] ||
        !token ||
        loaded.current.has(index)
      )
        continue;
      loaded.current.add(index);
      const post = (op: string) =>
        fetch("/api/" + op, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + token,
          },
          body: JSON.stringify({ index }),
          signal,
          referrerPolicy: "no-referrer",
        });
      const load = async (): Promise<Preview> => {
        const toImage = async (response: Response) => {
          const blob = await response.blob();
          signal.throwIfAborted();
          const url = URL.createObjectURL(blob);
          resources.current.add(url);
          return { image: url };
        };
        const res = await post("preview");
        if (res.ok) {
          if (res.headers.get("content-type")?.startsWith("image/"))
            return toImage(res);
          const { document } = await res.json();
          if (document) return { document };
        }
        if (index === 0 && view.sources[index].reading) {
          const image = await readInBrowser(view, true);
          if (image) return { image };
        }
        if (view.sources[index].previewImage) {
          const image = await post("preview-image");
          if (
            image.ok &&
            image.headers.get("content-type")?.startsWith("image/")
          ) {
            return toImage(image);
          }
        }
        return {};
      };
      void load()
        .catch(() => ({}))
        .then((data) => {
          if (!signal.aborted)
            setPreviews((prev) => ({ ...prev, [index]: data }));
        });
    }
  }, [active, next, token, view]);
  return previews;
}

function focusTarget(doc: Document, scene: Scene) {
  const selector = {
    social: "[data-hx-link]",
    cta: "a,button,input",
    review: "blockquote,p,li,div",
    web: "h1",
  }[scene.kind];
  const matches = Array.from(
    doc.querySelectorAll<HTMLElement>(selector),
  ).filter((el) => {
    if (scene.kind === "social") return el.dataset.hxLink === scene.href;
    if (scene.kind === "web") return true;
    const label = (
      el.textContent?.trim() ||
      el.getAttribute("aria-label") ||
      el.title ||
      el.querySelector("img")?.alt ||
      ""
    ).replace(/\s+/g, " ");
    return scene.kind === "review"
      ? label.startsWith(scene.title)
      : label === scene.title;
  });
  return matches.find((el) => {
    const box = el.getBoundingClientRect();
    const style = doc.defaultView!.getComputedStyle(el);
    return (
      box.width &&
      box.height &&
      box.left >= 0 &&
      box.left < doc.documentElement.clientWidth &&
      style.visibility !== "hidden" &&
      style.display !== "none"
    );
  });
}

function SourceFrame({ html, scene }: { html: string; scene: Scene }) {
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  function fit() {
    const viewport = container.current,
      iframe = frame.current;
    if (!viewport || !iframe) return;
    const width = viewport.clientWidth < 480 ? 430 : 1280;
    const scale = viewport.clientWidth / width;
    if (!scale) return;
    iframe.width = String(width);
    iframe.height = String(Math.round(viewport.clientHeight / scale));
    iframe.style.transform = "scale(" + scale + ")";
    const doc = iframe.contentDocument;
    if (!doc?.body) return;
    const target = focusTarget(doc, scene);
    if (!target) {
      viewport.removeAttribute("data-focused");
      return;
    }
    viewport.setAttribute("data-focused", "true");
    if (scene.kind !== "web") {
      const rect = target.getBoundingClientRect();
      doc.defaultView!.scrollBy(
        0,
        rect.top + rect.height / 2 - iframe.clientHeight / 2,
      );
      target.style.setProperty("outline", "4px solid #ff5ba7", "important");
      target.style.setProperty("outline-offset", "6px", "important");
    }
    const box = target.getBoundingClientRect();
    const x = Math.min(
      96,
      Math.max(4, ((box.left + box.width / 2) * 100) / width),
    );
    const y = Math.min(
      96,
      Math.max(4, ((box.top + box.height / 2) * 100) / iframe.clientHeight),
    );
    const center = (pos: number) => Math.max(0, Math.min(100, 2 * pos - 50));
    viewport.style.setProperty("--anchor", center(x) + "% " + center(y) + "%");
  }
  useEffect(() => {
    const observer = new ResizeObserver(fit);
    observer.observe(container.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="hx-viewport" ref={container}>
      <div className="hx-camera" data-kind={scene.kind}>
        <iframe
          ref={frame}
          sandbox="allow-same-origin"
          tabIndex={-1}
          aria-hidden="true"
          title="Vista estática de la página consultada"
          srcDoc={html}
          onLoad={fit}
          referrerPolicy="no-referrer"
        />
      </div>
      {scene.kind !== "web" && <div className="hx-excerpt">{scene.title}</div>}
    </div>
  );
}

export function Presence({
  view,
  stage,
  token,
  children,
}: {
  view: View | null;
  stage: number;
  token: string;
  children?: ReactNode;
}) {
  const scenes = scenesFor(view);
  const ready = Boolean(children);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (preference.matches) setPaused(true);
    };
    preference.addEventListener("change", stop);
    return () => preference.removeEventListener("change", stop);
  }, []);
  const active = index % Math.max(1, scenes.length);
  const scene = scenes[active],
    source = view?.sources[scene?.page];
  const previews = usePreviews(
    view,
    token,
    scene?.page,
    paused || ready ? undefined : scenes[(active + 1) % scenes.length]?.page,
  );
  const preview = previews[scene?.page];
  useEffect(() => {
    if (ready || paused || scenes.length < 2 || !preview) return;
    const timer = setTimeout(
      () => setIndex((active + 1) % scenes.length),
      6200,
    );
    return () => clearTimeout(timer);
  }, [active, paused, ready, scenes.length, preview]);
  const domain = view
    ? new URL(view.url).hostname.replace(/^www\./, "")
    : "Hualy Score";
  const restoring = stage < 0;
  const status = restoring
    ? "Abriendo tu evaluación…"
    : view?.manual
      ? "Leo lo que me contaste sobre tu negocio."
      : [
          "Abriendo la página principal…",
          "Buscando páginas y puntos de contacto…",
          view?.channels.some(c=>c.type==="WhatsApp")
            ? "Encontré WhatsApp. Ahora reviso qué tan fácil es dar el siguiente paso."
            : view?.sources.some(s=>s.socials?.length)
              ? "Encontré perfiles sociales. Estoy reuniendo las señales de confianza y contacto."
              : "Estoy ubicando tu empresa en el cuadrante digital…",
        ][stage];
  if (children && !scenes.length) return children;
  return (
    <section className={"hx-scene hx-tour" + (children ? " hx-ready" : "")}>
      <div className="hx-stage">
        {!children && (
          <>
            <div className="hx-caption">
              <span className="hx-dot" />
              {!restoring && "En proceso · "}{domain}
            </div>
            <h1>
              {restoring
                ? "Recuperando tu diagnóstico"
                : view?.manual
                  ? "Preparando tu entrevista"
                  : "Analizando tu presencia online"}
            </h1>
            <p role="status" className="hx-status">{status}</p>
          </>
        )}
        <div className="hx-canvas" data-paused={paused || undefined}>
          <div className="hx-mist" aria-hidden="true" />
          <div className="hx-window">
            <div className="hx-chrome">
              <i />
              <i />
              <i />
              <span>
                <Globe2 size={13} />
                {source ? address(source.url) : domain}
              </span>
            </div>
            <div className="hx-frame" key={scene?.kind + String(active)}>
              {!preview ? (
                <div className="hx-wait">
                  <Scan />
                  <strong>{view?.manual?.name || domain}</strong>
                  {source && <span>Cargando la vista de la página…</span>}
                </div>
              ) : preview.document ? (
                <SourceFrame html={preview.document} scene={scene} />
              ) : preview.image && scene.kind === "web" ? (
                <img
                  src={preview.image}
                  className="hx-camera"
                  data-kind="web"
                  referrerPolicy="no-referrer"
                  alt={"Vista de " + domain}
                />
              ) : (
                <div className="hx-wait">
                  <small>{scene.label}</small>
                  <strong>{scene.title}</strong>
                  {scene.kind === "web" && <span>{source?.description}</span>}
                </div>
              )}
              {!ready && !restoring && !view?.manual && (
                <div className="hx-scan" aria-hidden="true" />
              )}
            </div>
          </div>
          {scene && (
            <div className="hx-note">
              <span>
                {!preview
                  ? "Cargando página"
                  : source?.reading === "metadata"
                    ? scene.label
                    : preview.image &&
                        (source?.reading === "rendered" ||
                          source?.reading === "browser") &&
                        scene.kind === "web"
                      ? "Captura de la página"
                      : preview.document || scene.kind !== "web"
                        ? scene.label
                        : preview.image
                          ? "Imagen publicada"
                          : "Texto de la página"}
              </span>
              <a href={scene.href} target="_blank" rel="noopener noreferrer">
                {scene.title}
                <ArrowUpRight size={15} />
              </a>
            </div>
          )}
          {scene && (!ready || scenes.length > 1) && (
            <div className="hx-controls" aria-label="Escenas de la exploración">
              {scenes.map((s, i) => (
                <button
                  type="button"
                  key={s.kind + i}
                  aria-label={s.label + ", " + s.title}
                  aria-pressed={i === active}
                  onClick={() => setIndex(i)}
                >
                  <i />
                </button>
              ))}
              {!ready && <button
                type="button"
                onClick={() => setPaused(!paused)}
                aria-label={
                  paused ? "Reproducir recorrido" : "Pausar recorrido"
                }
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>}
            </div>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

export function InterviewIntro({
  view,
  startVoice,
  startWritten,
}: {
  view: View;
  startVoice: (session: ConversationAudio) => void;
  startWritten: () => void;
}) {
  const canRecord = !!(
    view.voiceAvailable &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof AudioWorkletNode !== "undefined"
  );
  return (
    <section className="hx-scene hx-intro">
      <div className="hx-stage">
        <Character />
        <div className="hx-caption">
          {view.context?.name || address(view.url)}
        </div>
        <h1>Cuéntame cómo vendes</h1>
        <p>
          {view.manual ? "Gracias por contarme sobre tu negocio." : "Ya terminé de revisar tu sitio."} Ahora te haré {view.questions.length} preguntas. Puedes responder con tus palabras o pedirme un ejemplo.
        </p>
        {canRecord ? (
          <>
            <MicrophoneButton
              className="hx-primary"
              label="Empezar por voz"
              onReady={startVoice}
            />
            <small>
              Permite el micrófono cuando el navegador te lo pida. Hualy
              empezará en cuanto esté listo.
            </small>
            <button className="hx-quiet" onClick={startWritten}>
              Prefiero escribir
            </button>
          </>
        ) : (
          <button className="hx-primary" onClick={startWritten}>
            Empezar por escrito <ArrowUpRight size={18} />
          </button>
        )}
      </div>
    </section>
  );
}
