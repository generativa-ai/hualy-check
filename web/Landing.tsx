import { useId, useRef, useState, type FormEvent } from "react";
import {
  Globe2,
  ListChecks,
  LoaderCircle,
  MessagesSquare,
  Pause,
  Play,
  ScanSearch,
} from "lucide-react";
import { commercialSpanish } from "../supabase/functions/_shared/locales/es";
import "./landing.css";

const copy = commercialSpanish.landing;
const steps = [
  { Icon: ScanSearch, title: "Exploramos tu sitio" },
  { Icon: MessagesSquare, title: "Conversamos contigo" },
  { Icon: ListChecks, title: "Recibes tu plan de acción" },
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
        <div className="hl-atmosphere" data-paused={paused} aria-hidden="true">
          <span />
          <span />
          <span />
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
              </button>
            </div>
            {message && (
              <p id={`${fieldId}-error`} className="hl-error" role="alert">
                {message}
              </p>
            )}
            <p className="hl-note">{copy.note}</p>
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
          {steps.map(({ Icon, title }) => (
            <li key={title}>
              <span className="hl-step-icon">
                <Icon size={21} aria-hidden="true" />
              </span>
              <span>{title}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
