import { useState } from "react";
import {
  BadgeCheck,
  ChartNoAxesCombined,
  Check,
  Download,
  FileText,
  Globe2,
  LockKeyhole,
  Share2,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { Digital, Snapshot } from "../supabase/functions/_shared/digital";
import {
  boundary,
  minimum,
  profiles,
} from "../supabase/functions/_shared/digital";
import { Character } from "./Character";
import MicrophoneButton from "./MicrophoneSetup";
import ReportAudio from "./ReportAudio";
import type { ConversationAudio } from "./conversation";
import "./quadrant.css";

function Graph({ data: d }: { data: Digital }) {
  const counts = new Map<string, number>();
  for (const point of d.comparison?.points || [])
    counts.set(point.join(","), (counts.get(point.join(",")) || 0) + 1);
  return (
    <figure className="hq-graph" aria-label="Cuadrante de presencia digital">
      <figcaption>
        Confianza y claridad <b>{d.y ?? "—"} / 100</b>
      </figcaption>
      <div
        className="hq-chart"
        role="img"
        aria-label={
          d.profile +
          ". Confianza " +
          (d.y ?? "sin evaluar") +
          ". Contacto " +
          (d.x ?? "sin evaluar")
        }
      >
        {profiles.slice(0, 4).map(([name], i) => (
          <div
            key={name}
            className={"hq-cell cell" + i}
            data-current={
              d.profile === name || (i === 0 && d.profile === "Líder digital")
            }
          >
            <span>{name}</span>
          </div>
        ))}
        <div className="hq-plane">
          {[...counts].map(([key, n]) => {
            const [x, y] = key.split(",");
            return (
              <i
                key={key}
                className="hq-peer"
                title={n + " en esta posición"}
                style={{
                  left: x + "%",
                  bottom: y + "%",
                  width: 6 + Math.sqrt(n) * 3,
                }}
              />
            );
          })}
          {d.x !== null && d.y !== null && (
            <i
              className="hq-point"
              style={{ left: d.x + "%", bottom: d.y + "%" }}
            />
          )}
        </div>
        {d.score === null && <b className="hq-partial">Ubicación pendiente</b>}
      </div>
      <figcaption>
        Contacto y conversión <b>{d.x ?? "—"} / 100</b>
      </figcaption>
      <div className="hq-legend">
        {d.score !== null && (
          <span>
            <i />
            {d.domain}
          </span>
        )}
        {d.comparison && (
          <span>
            <i />
            {d.comparison.count} sitios comparables
          </span>
        )}
      </div>
    </figure>
  );
}
export function DigitalResult({
  data: d,
  owner,
  token,
  voice,
  example,
  onNext,
  onShare,
  onTrack,
  onTry,
  onReport,
  comparisonStatus,
  interviewBusy,
  interviewError,
}: {
  data: Digital;
  owner?: Snapshot;
  token?: string;
  voice?: boolean;
  example?: boolean;
  onNext?: (session?: ConversationAudio) => void;
  onShare?: () => void;
  onTrack?: (event: string) => void;
  onTry: () => void;
  onReport?: () => void;
  comparisonStatus?: string;
  interviewBusy?: boolean;
  interviewError?: string;
}) {
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [speaking, setSpeaking] = useState(false);
  const canRecord =
    voice &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof AudioWorkletNode !== "undefined";
  async function download(format: "pdf" | "png") {
    if (!owner || busy) return;
    setBusy(format);
    setError("");
    try {
      const res = await fetch("/api/digital-image", {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        body: "{}",
      });
      if (!res.ok || res.headers.get("content-type") !== "image/png")
        throw Error();
      let blob = await res.blob();
      if (format === "pdf")
        blob = await (await import("./presencePdf")).presencePdf(owner, blob);
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = "Hualy-Score-" + d.domain + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      onTrack?.(format);
    } catch {
      setError("No pudimos generar la descarga. Vuelve a intentarlo.");
    } finally {
      setBusy("");
    }
  }
  const c = d.comparison;
  return (
    <article className="hq">
      <div className="hq-wrap">
        <section className="hq-overview">
          <div className="hq-copy">
            <div className="hq-kicker">
              <BadgeCheck size={18} />
              {example
                ? "Ejemplo ilustrativo"
                : owner
                  ? "Paso 1 de 2 completado"
                  : "Resultado compartido"}{" "}
              · Presencia digital
            </div>
            <div className="hq-domain">
              <Globe2 size={17} />
              {d.domain} · Perfil por criterios
            </div>
            <h1>{d.profile}</h1>
            <div className="hq-score">
              {d.score !== null && (
                <strong>
                  {d.score}
                  <small>/100</small>
                </strong>
              )}
              <p>{d.detail}</p>
            </div>
            {c ? (
              <div className="hq-rank">
                <Trophy size={21} />
                <div>
                  {c.average !== undefined && (
                    <p>
                      <b>
                        Tu puntuación {d.score}/100 · Promedio {c.average}/100
                      </b>
                    </p>
                  )}
                  <p>
                    {c.count} sitios comparables · {c.scope}
                  </p>
                  {c.below !== null && (
                    <p>
                      El {c.below}% de la muestra obtuvo una puntuación
                      inferior.
                    </p>
                  )}
                  {c.contactAverage !== undefined &&
                    c.trustAverage !== undefined && (
                      <p>
                        {d.x! - c.contactAverage >= d.y! - c.trustAverage
                          ? "Contacto y conversión · Tú " +
                            d.x +
                            " / Promedio " +
                            c.contactAverage
                          : "Confianza y claridad · Tú " +
                            d.y +
                            " / Promedio " +
                            c.trustAverage}
                      </p>
                    )}
                </div>
              </div>
            ) : (
              d.score !== null && (
                <p className="hq-rank" role={owner ? "status" : undefined}>
                  <ChartNoAxesCombined size={20} />
                  <span>
                    {owner && comparisonStatus === "pending"
                      ? "Buscando sitios similares. Ya puedes descargar, compartir o iniciar la entrevista."
                      : owner && comparisonStatus === "unavailable"
                        ? "Aún faltan sitios verificados de un mercado comparable."
                        : "Evaluación por criterios · " + d.sector}
                  </span>
                </p>
              )
            )}
            {owner && (
              <div className="hq-actions">
                <button className="hq-share" onClick={onShare}>
                  <Share2 size={17} />
                  Compartir
                </button>
                <button
                  title="Descargar imagen PNG"
                  disabled={!!busy}
                  onClick={() => download("png")}
                >
                  <Download size={17} />
                  {busy === "png" ? "Preparando…" : "Imagen"}
                </button>
                <button disabled={!!busy} onClick={() => download("pdf")}>
                  <FileText size={17} />
                  {busy === "pdf" ? "Preparando…" : "Informe PDF"}
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <Graph data={d} />
        </section>
        <section className="hq-invite">
          <Character state={speaking ? "speaking" : "idle"} />
          <div>
            <div className="hq-kicker">
              <Sparkles size={16} />
              {owner && onReport
                ? "Paso 2 · Completado"
                : owner
                  ? "Paso 2 · Entrevista con Hualy"
                  : example
                    ? "Continúa el ejemplo"
                    : "Hualy Score · Gratis y sin registro"}
            </div>
            <h2>
              {owner && onReport
                ? "Tu diagnóstico comercial está listo"
                : owner
                  ? "¿Cómo conviertes el interés en ventas?"
                  : example
                    ? "Descubre el diagnóstico completo"
                    : d.score === null
                      ? "¿Cómo se ve tu negocio en línea?"
                      : "¿Puedes superar este resultado?"}
            </h2>
            <p>
              {owner && onReport
                ? "Vuelve para revisar tus prioridades, tu plan de acción y Hualy Match."
                : owner
                  ? owner.prompt
                  : example
                    ? "Mira cómo cambia el diagnóstico al incluir las respuestas del equipo."
                    : "Ingresa tu web y descubre qué ve un cliente antes de ponerse en contacto contigo."}
            </p>
            {owner && !onReport && voice && token && (
              <ReportAudio
                token={token}
                autoPlay={false}
                digital
                onSpeaking={setSpeaking}
              />
            )}
          </div>
          <div className="hq-next">
            {owner && onReport ? (
              <button className="hq-start" onClick={onReport}>
                Volver al diagnóstico
              </button>
            ) : owner ? (
              <>
                {canRecord ? (
                  <MicrophoneButton
                    label="Descubrir mi potencial"
                    className="hq-start"
                    onReady={onNext!}
                    disabled={interviewBusy}
                  />
                ) : null}
                <button
                  className={canRecord ? "hq-write" : "hq-start"}
                  onClick={() => onNext?.()}
                  disabled={interviewBusy}
                >
                  {canRecord ? "Prefiero escribir" : "Empezar por escrito"}
                </button>
                <small role="status">
                  {interviewBusy
                    ? "Preparando la conversación…"
                    : "5 preguntas · Unos 2 minutos"}
                </small>
                {interviewError && <small role="alert">{interviewError}</small>}
              </>
            ) : (
              <>
                <button className="hq-start" onClick={onTry}>
                  Analizar mi empresa gratis
                </button>
                {example && (
                  <button className="hq-write" onClick={onReport}>
                    Ver informe de ejemplo
                  </button>
                )}
              </>
            )}
          </div>
        </section>
        {owner && !onReport && (
          <div className="hq-promises">
            <LockKeyhole size={16} />
            Completa la entrevista para evaluar tu respuesta y seguimiento,
            recibir un plan de acción y descubrir tu Hualy Match.
          </div>
        )}
        {owner && (
          <section className="hq-findings">
            <h2>Lo que encontré</h2>
            <ul>
              {owner.findings.map((f) => (
                <li key={f}>
                  <Check size={18} />
                  {f}
                </li>
              ))}
            </ul>
            <details>
              <summary>Ver señales y fuentes públicas</summary>
              {owner.signals.map((s, i) => (
                <p key={i}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>{" "}
                  · {s.detail}
                </p>
              ))}
              <p>
                Buscamos reseñas y respuestas públicas en el sitio y en
                Trustpilot, y actividad en hasta tres perfiles enlazados. Solo
                mostramos lo que pudimos verificar. Un enlace por sí solo no
                confirma actividad.
              </p>
            </details>
          </section>
        )}
        <details className="hq-method">
          <summary>Cómo se calcula el resultado</summary>
          <p>
            Lectura del {d.date} · {d.evaluated}{" "}
            {d.evaluated === 1 ? "página consultada" : "páginas consultadas"}.
            El perfil describe el cumplimiento de criterios, no un puesto en el
            mercado. Cada eje promedia dos áreas de la web. A partir de{" "}
            {boundary} puntos se alcanza el tramo alto de cada eje. La
            puntuación digital promedia las cuatro áreas, con cuatro criterios
            por área. Si faltan datos, dejamos el resultado pendiente.
          </p>
          {owner && (
            <p>
              {owner.dimensions
                .map((v) => v.label + " " + (v.score ?? "pendiente"))
                .join(" · ")}
            </p>
          )}
          <p>
            La comparación bajo demanda usa sitios de la misma actividad,
            mercado y modelo comercial. Se muestra un promedio a partir de tres
            sitios verificados y un porcentaje de sitios superados a partir de{" "}
            {minimum}.
          </p>
          {owner?.comparisonSources?.length ? (
            <details>
              <summary>Sitios verificados para la comparación</summary>
              <ul>
                {owner.comparisonSources.slice(0, 30).map((host) => (
                  <li key={host}>
                    <a
                      href={"https://" + host + "/"}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {host}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {c && (
            <p>
              Los círculos grises agrupan sitios con la misma puntuación. Los
              más grandes representan más sitios.
            </p>
          )}
        </details>
      </div>
    </article>
  );
}
