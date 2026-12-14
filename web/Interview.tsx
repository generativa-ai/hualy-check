import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleHelp,
  ExternalLink,
  Globe2,
  LoaderCircle,
  ArrowUp,
  MessageSquareText,
  PencilLine,
  Sparkles,
} from "lucide-react";
import type { AnswerId, View } from "../supabase/functions/_shared/types";
import { QuestionText } from "./QuestionText";
import { Character } from "./Character";
import { exampleFor } from "../supabase/functions/_shared/interview";
import { conversationIntent } from "./conversationIntent";
import { requestsRepeat } from "./repeatQuestion";
import "./interview.css";

type Props = {
  view: View;
  index: number;
  busy: boolean;
  error: string;
  onIndex: (n: number) => void;
  onSubmit: (answer: string) => void;
  onInquiry: (question: AnswerId, inquiry: string) => Promise<string>;
};

const topics: Record<AnswerId, string> = {
  source: "Origen de clientes",
  volume: "Volumen de consultas",
  response: "Primera respuesta",
  follow: "Seguimiento",
  challenge: "Principal dificultad",
};
const skipAnswers = ["No lo sé", "No aplica"];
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

type Aside = { question: AnswerId; text: string; reply: string };
function Conversation({
  view,
  index,
  busy,
  error,
  onSubmit,
  onInquiry,
  onIndex,
}: Props) {
  const question = view.questions[index];
  const saved = view.answers[question.id] || "";
  const [draft, setDraft] = useState(saved);
  const [asides, setAsides] = useState<Aside[]>([]);
  const [asking, setAsking] = useState(false);
  const previous = useRef(index);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const suggestions = useRef<HTMLDetailsElement>(null);
  const disabled = busy || asking;
  useEffect(() => {
    setDraft(saved);
    if (suggestions.current) suggestions.current.open = false;
  }, [question.id, saved]);
  useEffect(() => {
    const el = log.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      if (previous.current !== index) {
        previous.current = index;
        const bounds = el.getBoundingClientRect();
        if (bounds.top < 0 || bounds.bottom > window.innerHeight)
          el.scrollIntoView({ block: "center" });
      }
    }
    if (!disabled && window.matchMedia("(pointer:fine)").matches)
      input.current?.focus({ preventScroll: true });
  }, [question.id, index, asides, disabled]);

  async function ask(text: string, replaceDraft = true) {
    if (disabled) return;
    const repeat = requestsRepeat(text);
    const intent = conversationIntent(text);
    if (!text || (!repeat && !intent)) {
      if (text) onSubmit(text);
      return;
    }
    if (replaceDraft) setDraft("");
    const entry = { question: question.id, text, reply: "" };
    setAsides((prev) => [...prev, entry]);
    setAsking(true);
    const reply = repeat
      ? question.title
      : intent === "presence"
        ? "¡Hola! Aquí estoy. Puedes responder con tus palabras o pedirme un ejemplo."
        : await onInquiry(question.id, text).catch(() => "");
    setAsides((prev) =>
      prev.map((item) =>
        item === entry
          ? { ...entry, reply: reply || exampleFor(question) }
          : item,
      ),
    );
    setAsking(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft.trim());
  }
  const last = index === view.questions.length - 1;
  const inquiry = !!(conversationIntent(draft) || requestsRepeat(draft));
  return (
    <form className="hiv-question-card" onSubmit={submit}>
      <div className="hiv-chat-head">
        <Character state={disabled ? "thinking" : "idle"} />
        <div>
          <strong>Hualy</strong>
          <span>{disabled ? "Pensando…" : topics[question.id]}</span>
        </div>
      </div>
      <div
        className="hiv-log"
        ref={log}
        role="log"
        aria-label="Conversación con Hualy"
        aria-relevant="additions text"
      >
        {view.context?.observation && (
          <p className="hiv-bubble">{view.context.observation}</p>
        )}
        {view.questions.slice(0, index + 1).map((q, i) => (
          <Fragment key={q.id}>
            {i === index ? (
              <h2 className="hiv-bubble" aria-label={q.title}>
                <QuestionText text={q.title} />
              </h2>
            ) : (
              <p className="hiv-bubble">{q.title}</p>
            )}
            {asides
              .filter((a) => a.question === q.id)
              .map((a, n) => (
                <Fragment key={n}>
                  <p className="hiv-bubble hiv-own">{a.text}</p>
                  <p className="hiv-bubble">{a.reply || "Un momento…"}</p>
                </Fragment>
              ))}
            {i < index && view.answers[q.id] && (
              <p className="hiv-bubble hiv-own">{view.answers[q.id]}</p>
            )}
          </Fragment>
        ))}
        {busy && (
          <>
            <p className="hiv-bubble hiv-own">{draft}</p>
            <p className="hiv-bubble" role="status">
              Hualy está escribiendo…
            </p>
          </>
        )}
      </div>
      <div className="hiv-compose">
        <div className="hiv-hints">
          <button
            type="button"
            disabled={disabled}
            onClick={() => void ask("¿Me das un ejemplo?", false)}
          >
            <CircleHelp size={15} />
            Dame un ejemplo
          </button>
          <details ref={suggestions}>
            <summary>
              Respuestas rápidas <ChevronDown size={14} />
            </summary>
            <div className="hiv-suggestions">
              {[...new Set([...question.options, ...skipAnswers])].map(
                (option) => (
                  <button
                    type="button"
                    key={option}
                    disabled={disabled}
                    onClick={() => {
                      setDraft(option);
                      suggestions.current!.open = false;
                      input.current?.focus();
                    }}
                  >
                    {option}
                  </button>
                ),
              )}
            </div>
          </details>
        </div>
        <div className="hiv-entry">
          <textarea
            ref={input}
            aria-label="Tu mensaje"
            value={draft}
            rows={2}
            maxLength={350}
            readOnly={disabled}
            placeholder="Escribe tu respuesta o hazme una pregunta…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button
            type="submit"
            className="hiv-primary"
            aria-label={
              last && !inquiry ? "Generar mi diagnóstico" : "Enviar mensaje"
            }
            disabled={!draft.trim() || disabled}
          >
            {disabled ? (
              <LoaderCircle size={19} className="hiv-spinner" />
            ) : last && !inquiry ? (
              <Sparkles size={19} />
            ) : (
              <ArrowUp size={21} />
            )}
          </button>
        </div>
        <div className="hiv-foot">
          {index > 0 && (
            <button
              type="button"
              className="hiv-prev"
              disabled={disabled}
              onClick={() => onIndex(index - 1)}
            >
              <ChevronLeft size={15} />
              Anterior
            </button>
          )}
          {last && !inquiry && <span>Al enviar, preparo tu diagnóstico.</span>}
          <span>{draft.length}/350</span>
        </div>
        {error && (
          <p role="alert" className="hiv-error">
            {error}
          </p>
        )}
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
  onInquiry,
}: Props) {
  const stages = view.questions.slice(0, 5);
  const current = Math.max(0, Math.min(index, stages.length - 1));
  const question = stages[current];
  const firstPending = stages.findIndex((q) => !view.answers[q.id]?.trim());
  if (!question)
    return (
      <section className="hiv">
        <h1>Conversemos sobre tu negocio</h1>
        <p role="status">
          {error || "Estamos preparando las preguntas para tu negocio."}
        </p>
      </section>
    );

  return (
    <section className="hiv" aria-label="Entrevista comercial">
      <header className="hiv-header">
        <div>
          <span className="hiv-eyebrow">
            <MessageSquareText size={16} aria-hidden="true" />
            Entrevista con Hualy
          </span>
          <h1>Conversemos sobre tu negocio</h1>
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
        <div className="hiv-main">
          <Conversation
            view={view}
            index={current}
            busy={busy}
            error={error}
            onSubmit={onSubmit}
            onInquiry={onInquiry}
            onIndex={onIndex}
          />
          {view.context?.aiNotice && (
            <p className="hiv-ai-notice">{view.context.aiNotice}</p>
          )}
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
