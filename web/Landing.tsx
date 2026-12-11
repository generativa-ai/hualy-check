import { commercialSpanish } from "../supabase/functions/_shared/locales/es";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  Clock3,
  Globe2,
  ListChecks,
  LoaderCircle,
  Maximize2,
  MessagesSquare,
  ScanSearch,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { ScoreRing } from "./charts";
import "./landing.css";

const weights = [
  { label: "Claridad", value: 15, color: "#c4f76d" },
  { label: "Conversión", value: 20, color: "#a3d77b" },
  { label: "Contacto", value: 15, color: "#80c59b" },
  { label: "Confianza", value: 10, color: "#70ad9d" },
  { label: "Respuesta", value: 20, color: "#8fae77" },
  { label: "Seguimiento", value: 20, color: "#dbdea0" },
];

const method = [
  {
    Icon: ScanSearch,
    title: "Exploramos tu sitio",
    text: "Revisamos tu página principal y hasta cuatro páginas clave para ver cómo una persona puede contactarte, cotizar o comprar.",
  },
  {
    Icon: MessagesSquare,
    title: "Conversamos contigo",
    text: "Hasta cinco preguntas sobre tus canales, tiempos de respuesta y seguimiento completan lo que observamos en tu sitio.",
  },
  {
    Icon: ListChecks,
    title: "Recibes tu plan de acción",
    text: "Consulta tu Hualy Score, revisa la evidencia de cada dimensión y encuentra mejoras que puedas poner en práctica.",
  },
];

function Preview({ onExample }: { onExample: () => void }) {
  const title = useId();
  return (
    <article className="hl-preview" aria-labelledby={title}>
      <div className="hl-preview-screen">
        <svg
          className="hl-field-lines"
          viewBox="0 0 470 242"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          {Array.from({ length: 15 }, (_, i) => {
            const offset = i * 8;
            return (
              <path
                key={i}
                d={`M ${110 - offset} 245 C ${225 - offset} 158, ${257 + offset} 186, ${301 + offset} 91 S ${408 + offset} 22, ${490 + offset} -20`}
              />
            );
          })}
        </svg>
        <header className="hl-preview-top">
          <span>
            <Activity size={17} strokeWidth={1.7} aria-hidden="true" />{" "}
            Diagnóstico comercial
          </span>
          <span className="hl-example-label">Ejemplo</span>
        </header>
        <div className="hl-reading">
          <div className="hl-reading-business">
            <span className="hl-business-glyph">
              <Sprout size={21} strokeWidth={1.55} aria-hidden="true" />
            </span>
            <span className="hl-fiction">Empresa ficticia</span>
            <h2 id={title}>Estudio Nopal</h2>
            <span className="hl-classification">Buen potencial comercial</span>
          </div>
          <div className="hl-reading-score">
            <ScoreRing score={72} dark large />
            <span>Hualy Score</span>
          </div>
        </div>
      </div>
      <div className="hl-preview-details">
        <h3>Peso por dimensión</h3>
        <div className="hl-weight-bar" aria-hidden="true">
          {weights.map(({ label, value, color }) => (
            <i
              key={label}
              style={{ flexGrow: value, backgroundColor: color }}
            />
          ))}
        </div>
        <dl className="hl-weight-key">
          {weights.map(({ label, value, color }) => (
            <div key={label}>
              <dt>
                <i style={{ backgroundColor: color }} />
                {label}
              </dt>
              <dd>{value}%</dd>
            </div>
          ))}
        </dl>
      </div>
      <button type="button" className="hl-preview-open" onClick={onExample}>
        Ver diagnóstico de ejemplo{" "}
        <Maximize2 size={15} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </article>
  );
}

export default function Landing({
  onStart,
  onExample,
  busy,
  error,
}: {
  onStart: (url: string) => void;
  onExample: () => void;
  busy: boolean;
  error: string;
}) {
  const [value, setValue] = useState("");
  const [inputError, setInputError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const fieldId = useId();
  const message = inputError || error;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const raw = value.trim();
    let url: URL;
    try {
      url = new URL(
        /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : "https://" + raw,
      );
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        !url.hostname.includes(".") ||
        /\s/.test(raw)
      ) {
        throw new Error();
      }
    } catch {
      setInputError("Escribe una dirección web válida, como tuempresa.com.");
      field.current?.focus();
      return;
    }
    setInputError("");
    onStart(url.href);
  }

  return (
    <div className="hly-landing">
      <section className="hl-hero hl-wrap" aria-labelledby="hl-title">
        <div className="hl-intro">
          <h1 id="hl-title">
            {commercialSpanish.landing.statement}{" "}
            <span>{commercialSpanish.landing.question}</span>
          </h1>
          <p className="hl-lead">{commercialSpanish.landing.description}</p>
          <form
            className="hl-form"
            onSubmit={submit}
            noValidate
            aria-busy={busy}
          >
            <label htmlFor={fieldId}>
              {commercialSpanish.landing.urlLabel}
            </label>
            <div className="hl-controls">
              <div className="hl-field">
                <Globe2 size={19} strokeWidth={1.65} aria-hidden="true" />
                <input
                  id={fieldId}
                  ref={field}
                  name="url"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  maxLength={2048}
                  placeholder="tuempresa.com"
                  value={value}
                  disabled={busy}
                  onChange={(event) => {
                    setValue(event.currentTarget.value);
                    setInputError("");
                  }}
                  aria-invalid={message ? true : undefined}
                  aria-describedby={message ? `${fieldId}-error` : undefined}
                />
              </div>
              <button className="hl-start" type="submit" disabled={busy}>
                {busy && (
                  <LoaderCircle size={17} strokeWidth={2} aria-hidden="true" />
                )}
                {busy
                  ? commercialSpanish.landing.starting
                  : commercialSpanish.landing.start}
              </button>
            </div>
            {message && (
              <p id={`${fieldId}-error`} className="hl-error" role="alert">
                {message}
              </p>
            )}
            <div className="hl-facts">
              <span>
                <Clock3 size={15} strokeWidth={1.7} aria-hidden="true" /> Pocos
                minutos
              </span>
              <span>
                <ShieldCheck size={16} strokeWidth={1.7} aria-hidden="true" />{" "}
                Sin registro
              </span>
            </div>
          </form>
        </div>
        <Preview onExample={onExample} />
      </section>
      <section
        id="metodo"
        className="hl-method"
        aria-labelledby="hl-method-title"
      >
        <div className="hl-wrap">
          <h2 id="hl-method-title">Del sitio web al plan de acción</h2>
          <div className="hl-steps">
            {method.map(({ Icon, title, text }) => (
              <div className="hl-step" key={title}>
                <span className="hl-step-icon">
                  <Icon size={22} strokeWidth={1.65} aria-hidden="true" />
                </span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
