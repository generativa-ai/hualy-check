import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  ExternalLink,
  Globe2,
  LoaderCircle,
  MessageCircle,
  MessageSquareText,
  PencilLine,
  Sparkles,
} from "lucide-react";
import type {
  AnswerId,
  Question,
  View,
} from "../supabase/functions/_shared/types";
import { QuestionText } from "./QuestionText";
import { BrandIcon } from "./Brand";
import "./interview.css";

type Props = {
  view: View;
  index: number;
  busy: boolean;
  error: string;
  onIndex: (n: number) => void;
  onSubmit: (answer: string) => void;
};

const topics: Record<AnswerId, string> = {
  source: "Origen de clientes",
  volume: "Volumen de consultas",
  response: "Primera respuesta",
  follow: "Seguimiento",
  challenge: "Principal dificultad",
};
const skipAnswers = ["No lo sé", "No aplica"];
const normalize = (value: string) =>
  value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function sourceUrl(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function Choice({
  name,
  value,
  selected,
  onPick,
  subtle = false,
}: {
  name: string;
  value: string;
  selected: boolean;
  onPick: () => void;
  subtle?: boolean;
}) {
  return (
    <label className={"hiv-choice" + (subtle ? " hiv-choice-subtle" : "")}>
      <input
        name={name}
        type="radio"
        value={value}
        checked={selected}
        onChange={onPick}
      />
      <span className="hiv-choice-face">
        <i aria-hidden="true">
          {selected && <Check size={12} strokeWidth={3} />}
        </i>
        <span>{value}</span>
      </span>
    </label>
  );
}

function AnswerForm({
  question,
  saved,
  busy,
  error,
  isLast,
  onPrevious,
  onSubmit,
}: {
  question: Question;
  saved: string;
  busy: boolean;
  error: string;
  isLast: boolean;
  onPrevious?: () => void;
  onSubmit: Props["onSubmit"];
}) {
  const group = useId();
  const options = [
    ...new Set(question.options.map((value) => value.trim()).filter(Boolean)),
  ].filter(
    (option) =>
      !skipAnswers.some((skip) => normalize(skip) === normalize(option)),
  );
  const allOptions = [...options, ...skipAnswers];
  const savedChoice = allOptions.find(
    (value) => normalize(value) === normalize(saved),
  );
  const [choice, setChoice] = useState(savedChoice || "");
  const [custom, setCustom] = useState(savedChoice ? "" : saved);
  const answer = (choice || custom).trim();
  function selectOption(option: string) {
    setChoice(option);
    setCustom("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (answer && !busy) onSubmit(answer);
  }
  return (
    <form
      className="hiv-question-card"
      aria-labelledby={group + "-title"}
      aria-busy={busy}
      onSubmit={submit}
    >
      <span className="hiv-topic">
        <MessageCircle size={15} aria-hidden="true" />
        {topics[question.id]}
      </span>
      <h2 id={group + "-title"} aria-label={question.title} tabIndex={-1}>
        <QuestionText text={question.title} />
      </h2>
      <fieldset
        disabled={busy}
        aria-labelledby={group + "-title"}
        className="hiv-options"
      >
        <legend className="hiv-sr">
          Selecciona una respuesta o escribe otra
        </legend>
        <div className="hiv-option-grid">
          {options.map((option) => (
            <Choice
              key={option}
              name={group}
              value={option}
              selected={option === choice}
              onPick={() => selectOption(option)}
            />
          ))}
        </div>
        <div className="hiv-skip-options">
          {skipAnswers.map((option) => (
            <Choice
              key={option}
              name={group}
              value={option}
              selected={option === choice}
              onPick={() => selectOption(option)}
              subtle
            />
          ))}
        </div>
        <div className="hiv-custom">
          <div>
            <label htmlFor={group + "-custom"}>
              <PencilLine size={15} aria-hidden="true" />O escribe tu respuesta
            </label>
            {custom.length > 0 && (
              <span aria-hidden="true">{custom.length}/350</span>
            )}
          </div>
          <textarea
            id={group + "-custom"}
            value={custom}
            maxLength={350}
            rows={2}
            placeholder="Cuéntalo con tus palabras…"
            onChange={(event) => {
              setCustom(event.target.value);
              setChoice("");
            }}
          />
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="hiv-error">
          <CircleHelp size={17} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      <div className="hiv-submit">
        {onPrevious && (
          <button
            type="button"
            className="hiv-prev"
            disabled={busy}
            onClick={onPrevious}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Anterior
          </button>
        )}
        <button
          type="submit"
          className="hiv-primary"
          disabled={!answer || busy}
        >
          {busy ? (
            <LoaderCircle
              className="hiv-spinner"
              size={16}
              aria-hidden="true"
            />
          ) : isLast ? (
            <Sparkles size={16} aria-hidden="true" />
          ) : null}
          {isLast ? "Generar mi diagnóstico" : "Continuar"}
        </button>
      </div>
    </form>
  );
}

function BusinessContext({ view }: { view: View }) {
  const ctx = view.context;
  const domain = sourceUrl(view.url)?.hostname.replace(/^www\./, "");
  const name = ctx?.name || view.manual?.name || domain || "Tu negocio";
  const sources = view.sources.flatMap((source) => {
    const url = sourceUrl(source.url);
    return url ? [{ url, title: source.title }] : [];
  });
  return (
    <section className="hiv-business">
      <span className="hiv-sidebar-label">
        <Building2 size={15} aria-hidden="true" />
        Tu negocio
      </span>
      <h2>{name}</h2>
      {domain && (
        <p className="hiv-domain">
          <Globe2 size={14} aria-hidden="true" />
          {domain}
        </p>
      )}
      {ctx?.industry &&
        !/^sin identificar|no identificad/i.test(ctx.industry) && (
          <p className="hiv-industry">{ctx.industry}</p>
        )}
      {sources.length > 0 ? (
        <details className="hiv-sources">
          <summary>
            <span>
              {sources.length}{" "}
              {sources.length === 1
                ? "página consultada"
                : "páginas consultadas"}
            </span>
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <ul>
            {sources.map(({ url, title }, i) => (
              <li key={i}>
                <a
                  href={url.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                >
                  <span>{title || url.hostname + url.pathname}</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="hiv-source-state">
          {ctx?.manual || view.manual
            ? "Contexto declarado por la empresa"
            : "Sin páginas verificadas"}
        </p>
      )}
    </section>
  );
}

export default function Interview({
  view,
  index,
  busy,
  error,
  onIndex,
  onSubmit,
}: Props) {
  const stages = view.questions.slice(0, 5);
  const current = Math.max(0, Math.min(index, stages.length - 1));
  const question = stages[current];
  const region = useRef<HTMLDivElement>(null);
  const previousStep = useRef(current);
  const firstPending = stages.findIndex((q) => !view.answers[q.id]?.trim());
  useEffect(() => {
    if (previousStep.current === current) return;
    previousStep.current = current;
    const title = region.current?.querySelector<HTMLHeadingElement>(
      ".hiv-question-card h2",
    );
    if (!title) return;
    title.focus({ preventScroll: true });
    const bounds = title.getBoundingClientRect();
    if (bounds.top < 70 || bounds.top > window.innerHeight - 120) {
      title.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
  }, [current]);
  if (!question)
    return (
      <section className="hiv">
        <h1>Entrevista comercial</h1>
        <p role="status">
          {error || "Estamos preparando las preguntas para tu negocio."}
        </p>
      </section>
    );
  const observation = view.context?.observation;
  return (
    <section className="hiv" aria-label="Entrevista comercial">
      <header className="hiv-header">
        <div>
          <span className="hiv-eyebrow">
            <MessageSquareText size={16} aria-hidden="true" />
            Tu diagnóstico
          </span>
          <h1>Entrevista comercial</h1>
        </div>
        <div className="hiv-progress">
          <span>
            Pregunta <strong>{current + 1}</strong> de {stages.length}
          </span>
          <div
            role="progressbar"
            aria-label="Posición en la entrevista"
            aria-valuemin={0}
            aria-valuemax={stages.length}
            aria-valuenow={current + 1}
            aria-valuetext={
              "Pregunta " + (current + 1) + " de " + stages.length
            }
            className="hiv-track"
          >
            {stages.map((q, i) => (
              <i key={q.id} data-active={i <= current || undefined} />
            ))}
          </div>
        </div>
      </header>
      <div className="hiv-layout">
        <div className="hiv-main" ref={region}>
          {observation && (
            <div className="hiv-consultant">
              <BrandIcon size={40} />
              {current === 0 ? (
                <div>
                  <strong>Consultor de Hualy</strong>
                  <p>{observation}</p>
                </div>
              ) : (
                <details>
                  <summary>
                    <strong>Observación del consultor</strong>
                    <ChevronDown size={15} aria-hidden="true" />
                  </summary>
                  <p>{observation}</p>
                </details>
              )}
            </div>
          )}
          {view.context?.aiNotice && (
            <p className="hiv-ai-notice">
              <CircleHelp size={15} aria-hidden="true" />
              <span>{view.context.aiNotice}</span>
            </p>
          )}
          <AnswerForm
            key={[view.id, question.id, view.answers[question.id] || ""].join(
              "|",
            )}
            question={question}
            saved={view.answers[question.id] || ""}
            busy={busy}
            error={error}
            isLast={current === stages.length - 1}
            onPrevious={current > 0 ? () => onIndex(current - 1) : undefined}
            onSubmit={onSubmit}
          />
        </div>
        <aside className="hiv-sidebar">
          <BusinessContext view={view} />
          <nav
            className="hiv-history"
            aria-label="Revisar las respuestas de la entrevista"
          >
            <h2>Tu entrevista</h2>
            <ol>
              {stages.map((q, i) => {
                const saved = view.answers[q.id]?.trim();
                const locked = i !== current && !saved && i !== firstPending;
                return (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => onIndex(i)}
                      disabled={busy || locked}
                      aria-current={i === current ? "step" : undefined}
                      aria-label={
                        (saved ? "Revisar" : "Ir a") +
                        " pregunta " +
                        (i + 1) +
                        ", " +
                        topics[q.id]
                      }
                    >
                      <span
                        className="hiv-step-symbol"
                        data-done={!!saved || undefined}
                      >
                        {saved ? (
                          <Check
                            size={13}
                            strokeWidth={2.6}
                            aria-hidden="true"
                          />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span className="hiv-step-label">
                        <strong>{topics[q.id]}</strong>
                        {saved && <small>{saved}</small>}
                      </span>
                      {saved && i !== current && (
                        <PencilLine
                          className="hiv-edit-icon"
                          size={13}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>
      </div>
    </section>
  );
}
