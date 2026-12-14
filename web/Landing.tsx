import { useId, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Globe2,
  Timer,
  ListChecks,
  LoaderCircle,
  MessagesSquare,
  Pause,
  Play,
  ScanSearch,
} from "lucide-react";
import { commercialSpanish } from "../supabase/functions/_shared/locales/es";
import { Character } from "./Character";
import "./landing.css";

const copy = commercialSpanish.landing;
const steps = [
  { Icon: ScanSearch, title: "Exploramos tu sitio", detail: "Revisamos tu oferta y tus canales de contacto." },
  { Icon: MessagesSquare, title: "Conversamos contigo", detail: "Responde cinco preguntas por voz o por escrito." },
  { Icon: ListChecks, title: "Recibes tu plan de acción", detail: "Consulta tu puntaje y qué mejorar primero." },
];

export default function Landing({
  onStart,
  busy,
  error,
}: {
  onStart: (url: string) => void;
  busy: boolean;
  error: string;
}) {
  const [paused, setPaused] = useState(false);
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


  const motionLabel = paused ? "Reanudar la animación" : "Pausar la animación";

  return (
    <div className="hly-landing">
      <section className="hl-hero" aria-labelledby="hl-title">
        <div className="hl-flight" data-paused={paused} aria-hidden="true">
          <svg className="hl-sky" viewBox="0 0 600 500" fill="none">
            <defs>
              <linearGradient id="hl-orbit">
                <stop stopColor="#fb68bf" stopOpacity=".08" />
                <stop offset=".4" stopColor="#ff8ed0" stopOpacity=".85" />
                <stop offset=".74" stopColor="#ff4fb0" stopOpacity=".1" />
                <stop offset="1" stopColor="#ffc1eb" stopOpacity=".65" />
              </linearGradient>
              <path id="hl-star" d="M0 -15 Q1 -1 12 0 Q1 1 0 15 Q-1 1 -12 0 Q-1 -1 0 -15Z" />
            </defs>
            <g transform="rotate(-23 300 250)" stroke="url(#hl-orbit)">
              <ellipse cx="300" cy="250" rx="290" ry="139" />
              <ellipse cx="300" cy="250" rx="335" ry="170" opacity=".48" strokeDasharray="2 6" />
              <ellipse cx="300" cy="250" rx="248" ry="107" opacity=".32" />
              <circle cx="590" cy="250" r="5" fill="#ff79cb" />
              <circle cx="114" cy="357" r="3" fill="#ffd6f7" />
            </g>
            <g className="hl-stars" fill="#ffd4f1">
              <use href="#hl-star" transform="translate(84 196) scale(.76)" />
              <use href="#hl-star" transform="translate(466 73)" />
              <use href="#hl-star" transform="translate(493 88) scale(.42)" />
              <use href="#hl-star" transform="translate(346 414) scale(.6)" />
              <use href="#hl-star" transform="translate(519 320) scale(.85)" />
            </g>
          </svg>
          <div className="hl-pilot">
            <Character paused={paused} state={busy ? "thinking" : "idle"} />
          </div>
          <div className="hl-shadow" />
        </div>
        <div className="hl-intro">
          <h1 id="hl-title">
            {copy.question} <span>{copy.emphasis}</span>
          </h1>
          <p className="hl-lead">{copy.description}</p>
          <form
            className="hl-form"
            aria-label="Iniciar evaluación"
            onSubmit={submit}
            noValidate
            aria-busy={busy}
          >
            <label htmlFor={fieldId} className="hl-sr">
              {copy.urlLabel}
            </label>
            <div className="hl-controls">
              <div className="hl-field">
                <Globe2 size={20} aria-hidden="true" />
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
                {busy && <LoaderCircle size={17} aria-hidden="true" />}
                {busy ? copy.starting : copy.start}
                {!busy && <ArrowRight size={19} aria-hidden="true" />}
              </button>
            </div>
            {message && (
              <p id={`${fieldId}-error`} className="hl-error" role="alert">
                {message}
              </p>
            )}
            <p className="hl-note"><Timer size={16} aria-hidden="true" /> {copy.note}</p>
          </form>
        </div>
        <button
          className="hl-motion"
          type="button"
          aria-label={motionLabel}
          title={motionLabel}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? (
            <Play size={14} aria-hidden="true" />
          ) : (
            <Pause size={14} aria-hidden="true" />
          )}
        </button>
      </section>
      <section
        id="metodo"
        className="hl-method"
        aria-labelledby="hl-method-title"
      >
        <h2 id="hl-method-title">Cómo funciona</h2>
        <ol className="hl-steps" role="list">
          {steps.map(({ Icon, title, detail }) => (
            <li key={title}>
              <span className="hl-step-icon">
                <Icon size={21} aria-hidden="true" />
              </span>
              <div><strong>{title}</strong><p>{detail}</p></div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
