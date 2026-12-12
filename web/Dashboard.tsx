import { useRef, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  ClipboardList,
  Compass,
  ExternalLink,
  Eye,
  FileSearch,
  Globe2,
  Layers3,
  Lightbulb,
  Link2,
  ListChecks,
  MessageCircle,
  MessagesSquare,
  MousePointer2,
  Pencil,
  Radar as RadarIcon,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Timer,
  TrendingUp,
  Workflow,
  Zap,
} from "lucide-react";
import {
  dimensions,
  type Action,
  type Dimension,
  type Match,
  type Report,
  type View,
} from "../supabase/functions/_shared/types";
import ReportAudio from "./ReportAudio";
import { BrandLogo } from "./Brand";
import "./dashboard.css";

type DashboardProps = {
  view: View;
  onSave: () => void;
  onShare: () => void;
  onPromo: () => void;
  onLearn: () => void;
  onEdit: () => void;
  example?: boolean;
  audioToken?: string;
  autoPlay?: boolean;
};

const dimensionIcons = {
  clarity: Compass,
  conversion: MousePointer2,
  access: MessageCircle,
  trust: ShieldCheck,
  response: Timer,
  follow: Workflow,
};
const actionTiers = [
  { key: "Rápida", title: "Mejoras rápidas", Icon: Zap },
  {
    key: "Estratégica",
    title: "Mejoras estratégicas",
    Icon: SlidersHorizontal,
  },
  { key: "Transformación", title: "Transformación comercial", Icon: Layers3 },
] as const;
const stageIcons = [Search, Eye, MessageCircle, Timer, ListChecks, ShoppingBag];

function readableUrl(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function SourceLink({ value, name }: { value?: string; name?: string }) {
  const url = readableUrl(value);
  if (!url) return null;
  const location =
    url.hostname.replace(/^www\./, "") +
    (url.pathname === "/" ? "" : url.pathname);
  return (
    <a
      className="hdb-source-link"
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
      aria-label={(name || location) + ", abrir fuente en otra pestaña"}
    >
      <span>{name || location}</span>
      <ExternalLink size={13} aria-hidden="true" />
    </a>
  );
}

function ObservationList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="hdb-observations">
      <h4>{title}</h4>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function DimensionTile({
  item,
  sources,
}: {
  item: Dimension;
  sources: Set<string>;
}) {
  const Icon = dimensionIcons[item.id];
  const hasScore = item.score !== null;
  return (
    <details className="hdb-dimension">
      <summary>
        <span className="hdb-dim-top">
          <span className="hdb-icon">
            <Icon size={17} aria-hidden="true" />
          </span>
          <span className="hdb-weight">Peso {item.weight}%</span>
        </span>
        <span className="hdb-dim-title">{item.label}</span>
        <span className="hdb-dim-values">
          {hasScore ? (
            <span className="hdb-dim-score">
              {item.score}
              <small>/100</small>
            </span>
          ) : (
            <span className="hdb-unscored">Sin evaluar</span>
          )}
          <ChevronDown size={18} className="hdb-chevron" aria-hidden="true" />
        </span>
        <span
          className={hasScore ? "hdb-meter" : "hdb-meter hdb-meter-empty"}
          aria-hidden="true"
        >
          {hasScore && (
            <i
              style={{ width: Math.max(0, Math.min(100, item.score!)) + "%" }}
            />
          )}
        </span>
      </summary>
      <div className="hdb-dim-detail">
        <p>{item.why}</p>
        {item.evidence.length > 0 && (
          <div className="hdb-observations">
            <h4>Evidencia</h4>
            <ul className="hdb-evidence">
              {item.evidence.map((e, i) => (
                <li key={i}>
                  <span className="hdb-origin">{e.origin}</span>
                  <p>{e.text}</p>
                  {e.url && sources.has(e.url) && <SourceLink value={e.url} />}
                </li>
              ))}
            </ul>
          </div>
        )}
        <ObservationList title="Fortalezas" items={item.strengths} />
        <ObservationList title="Fricciones identificadas" items={item.issues} />
        <ObservationList title="Oportunidades" items={item.opportunities} />
      </div>
    </details>
  );
}

function statusTone(value: string) {
  if (/fricci|mejor|alert|priorit|riesgo|dificul|revisar/i.test(value))
    return "attention";
  if (
    /con respaldo|fortale|favorabl|sólid|solid|fluid|positivo|resuelt|facilita/i.test(
      value,
    )
  )
    return "good";
  return "neutral";
}

function Journey({ stages }: { stages: Report["journey"] }) {
  const [active, setActive] = useState(0);
  if (!stages.length) return null;
  const current = stages[active] || stages[0];
  return (
    <section
      className="hdb-block hdb-journey"
      aria-label="Recorrido del cliente"
    >
      <div className="hdb-section-head">
        <div>
          <span className="hdb-kicker">
            <Workflow size={15} />
            Experiencia de compra
          </span>
          <h2>Recorrido del cliente</h2>
        </div>
      </div>
      <div className="hdb-stage-grid">
        {stages.map((stage, i) => {
          const Icon = stageIcons[i] || Activity;
          return (
            <button
              key={stage.label}
              type="button"
              className="hdb-stage"
              aria-pressed={i === active}
              onClick={() => setActive(i)}
            >
              <span className="hdb-stage-icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <strong>{stage.label}</strong>
              <span
                className="hdb-stage-status"
                data-tone={statusTone(stage.status)}
              >
                {stage.status}
              </span>
            </button>
          );
        })}
      </div>
      <div className="hdb-stage-detail" aria-live="polite">
        <span>{current.label}</span>
        <p>{current.detail}</p>
      </div>
    </section>
  );
}

function Priorities({
  items,
  opportunity = false,
}: {
  items: string[];
  opportunity?: boolean;
}) {
  if (!items.length) return null;
  const Icon = opportunity ? Lightbulb : BadgeCheck;
  return (
    <section
      className={
        "hdb-findings" + (opportunity ? " hdb-findings-opportunity" : "")
      }
    >
      <span className="hdb-find-icon">
        <Icon size={21} aria-hidden="true" />
      </span>
      <h2>
        {opportunity ? "Oportunidades prioritarias" : "Principales fortalezas"}
      </h2>
      <ul>
        {items.slice(0, 3).map((item, i) => (
          <li key={i}>
            {opportunity ? (
              <span className="hdb-dash" />
            ) : (
              <Check size={16} aria-hidden="true" />
            )}
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActionDetail({ action, first }: { action: Action; first: boolean }) {
  const opening = action.action.match(/^(.{10,140}?[.!?])\s+(.+)$/u);
  return (
    <details className="hdb-action" open={first}>
      <summary>
        <span>
          <small>{action.area}</small>
          <strong>{opening?.[1] || action.action}</strong>
        </span>
        <ChevronDown className="hdb-chevron" size={19} aria-hidden="true" />
      </summary>
      <div className="hdb-action-body">
        {opening && <p className="hdb-action-steps">{opening[2]}</p>}
        <dl className="hdb-action-description">
          <div>
            <dt>Problema identificado</dt>
            <dd>{action.problem}</dd>
          </div>
          <div>
            <dt>Por qué puede ayudar</dt>
            <dd>{action.why}</dd>
          </div>
        </dl>
        {action.example && (
          <div className="hdb-copy">
            <span>Ejemplo de texto</span>
            <blockquote>{action.example}</blockquote>
          </div>
        )}
        <dl className="hdb-action-meta">
          <div>
            <dt>
              <TrendingUp size={14} aria-hidden="true" />
              Impacto potencial
            </dt>
            <dd>{action.impact}</dd>
          </div>
          <div>
            <dt>
              <SlidersHorizontal size={14} aria-hidden="true" />
              Esfuerzo
            </dt>
            <dd>{action.effort}</dd>
          </div>
          <div>
            <dt>
              <Timer size={14} aria-hidden="true" />
              Tiempo orientativo
            </dt>
            <dd>{action.time}</dd>
          </div>
        </dl>
      </div>
    </details>
  );
}

function ActionPlan({ actions }: { actions: Action[] }) {
  const available = actionTiers.filter((tier) =>
    actions.some((action) => action.tier === tier.key),
  );
  const [chosen, setChosen] = useState<Action["tier"]>("Rápida");
  const current = available.find((tier) => tier.key === chosen) || available[0];
  if (!current)
    return (
      <p className="hdb-empty">
        Aún falta evidencia para proponer acciones específicas.
      </p>
    );
  return (
    <>
      <div
        className="hdb-tier-switch"
        role="group"
        aria-label="Complejidad de implementación"
      >
        {available.map(({ key, title, Icon }) => (
          <button
            type="button"
            key={key}
            aria-pressed={current.key === key}
            onClick={() => setChosen(key)}
          >
            <Icon size={16} aria-hidden="true" />
            {title}
            <small>
              {actions.filter((action) => action.tier === key).length}
            </small>
          </button>
        ))}
      </div>
      <div className="hdb-actions" key={current.key}>
        {actions
          .filter((action) => action.tier === current.key)
          .map((action, i) => (
            <ActionDetail action={action} key={i} first={i === 0} />
          ))}
      </div>
    </>
  );
}

function MatchCard({
  match,
  example,
  requested,
  onPromo,
  onLearn,
}: {
  match: Match;
  example: boolean;
  requested: boolean;
  onPromo: () => void;
  onLearn: () => void;
}) {
  const high = match.level === "Alta";
  const level =
    match.level === "Información insuficiente"
      ? match.level
      : "Compatibilidad " + match.level.toLowerCase();
  return (
    <div className={"hdb-match" + (high ? " hdb-match-high" : "")}>
      <div className="hdb-match-top">
        <BrandLogo product="Match" />
        <span className="hdb-match-level">{level}</span>
      </div>
      <h2>
        {high
          ? "Una oportunidad para potenciar tu proceso comercial con Hualy"
          : "¿Cómo encaja Hualy en tu negocio?"}
      </h2>
      <p className="hdb-match-explanation">{match.explanation}</p>
      {(high || match.level === "Moderada") && match.reasons.length > 0 && (
        <ul className="hdb-match-reasons">
          {match.reasons.slice(0, 4).map((reason, i) => (
            <li key={i}>
              <span>
                <Link2 size={16} aria-hidden="true" />
              </span>
              <div>
                <strong>{reason.need}</strong>
                <p>{reason.feature}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {high && (
        <div className="hdb-offer">
          <p>
            Por completar tu diagnóstico comercial, obtén un{" "}
            <strong>50% de descuento en tu primer mes</strong> con Hualy.
          </p>
          {!example && (
            <div className="hdb-buttons">
              <button
                className="hdb-btn hdb-btn-primary"
                type="button"
                onClick={onPromo}
              >
                {requested
                  ? "Ver mi solicitud"
                  : "Solicitar el 50% de descuento"}
              </button>
              <button
                className="hdb-btn hdb-btn-outline"
                type="button"
                onClick={onLearn}
              >
                Conocer cómo funcionaría Hualy en mi negocio
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Sources({ view, example }: { view: View; example: boolean }) {
  return (
    <details className="hdb-sources">
      <summary>
        <span>
          <FileSearch size={19} aria-hidden="true" />
          Fuentes y alcance
        </span>
        <ChevronDown size={19} className="hdb-chevron" aria-hidden="true" />
      </summary>
      <div className="hdb-source-body">
        <div>
          <h3>{example ? "Páginas ilustrativas" : "Páginas consultadas"}</h3>
          {view.sources.length ? (
            <ul>
              {view.sources.map((source, i) => (
                <li key={i}>
                  <Globe2 size={15} aria-hidden="true" />
                  {example ? (
                    <span>{source.title || source.url}</span>
                  ) : (
                    <SourceLink value={source.url} name={source.title} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              El diagnóstico se basa en la información declarada durante la
              evaluación.
            </p>
          )}
          {view.missed.length > 0 && (
            <div className="hdb-source-note">
              <h4>Lecturas pendientes</h4>
              {view.missed.map((note, i) => (
                <p key={i}>{note}</p>
              ))}
            </div>
          )}
        </div>
        {view.context && (
          <div>
            <h3>Contexto comercial</h3>
            <p className="hdb-context-type">
              {view.manual
                ? "Información declarada por la empresa"
                : view.context.ai
                  ? "Interpretación de las señales del sitio"
                  : "Señales extraídas del sitio"}
            </p>
            <dl className="hdb-context-list">
              {[
                ["Oferta", view.context.offer],
                ["Público", view.context.audience],
                ["Propuesta de valor", view.context.value],
                [
                  "Modelo",
                  {
                    store: "Compra directa",
                    leads: "Consultas y cotizaciones",
                    mixed: "Compra directa y venta asistida",
                    unknown: "Sin identificar",
                  }[view.context.model],
                ],
              ]
                .filter(([, v]) => v)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </div>
        )}
        <div>
          <h3>Canales identificados</h3>
          {view.channels.length ? (
            <ul>
              {view.channels.map((channel, i) => (
                <li key={i}>
                  <MessagesSquare size={15} aria-hidden="true" />
                  <span>
                    <strong>{channel.type}</strong> · {channel.value}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Sin canales observados en las páginas consultadas.</p>
          )}
          <div className="hdb-source-note">
            <h4>Fuentes externas</h4>
            <p>
              Google Business Profile, reseñas y actividad de redes sociales
              quedan sin evaluar. Los enlaces publicados en el sitio se
              registran como canales.
            </p>
          </div>
        </div>
      </div>
    </details>
  );
}

export default function Dashboard({
  view,
  onSave,
  onShare,
  onPromo,
  onLearn,
  onEdit,
  example = false,
  audioToken,
  autoPlay = false,
}: DashboardProps) {
  const [section, setSection] = useState("Resumen");
  const sectionMenu = useRef<HTMLElement>(null);
  function openDetail(target: string) {
    setSection(target);
    requestAnimationFrame(() => {
      sectionMenu.current
        ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus({ preventScroll: true });
      sectionMenu.current?.scrollIntoView({ block: "start" });
    });
  }
  const report = view.report;
  if (!report)
    return (
      <section className="hdb">
        <h1>El diagnóstico aún está en preparación.</h1>
      </section>
    );
  const name =
    view.context?.name ||
    view.manual?.name ||
    readableUrl(view.url)?.hostname ||
    "Tu negocio";
  const domain = readableUrl(view.url)?.hostname.replace(/^www\./, "");
  const assessed = report.dimensions.filter(
    (item) => item.score !== null,
  ).length;
  const evidenceSources = new Set(
    example ? [] : view.sources.map((source) => source.url),
  );
  const sectionNav = [
    "Resumen",
    "Dimensiones",
    "Plan de acción",
    "Hualy Match",
  ];
  const priority =
    report.actions.find((a) => a.tier === "Rápida") || report.actions[0];
  const measured = report.dimensions.filter((d) => d.score !== null);
  const weakest = [...measured].sort((a, b) => a.score! - b.score!)[0];
  const reference =
    (weakest?.evidence || []).find((e) => e.origin === "Observada") ||
    report.dimensions
      .flatMap((d) => d.evidence)
      .find((e) => e.origin === "Observada");
  const declared =
    view.answers.follow || view.answers.response || view.answers.challenge;
  const declaredLabel = view.answers.follow
    ? "Seguimiento de oportunidades"
    : view.answers.response
      ? "Tiempo de respuesta"
      : "Principal dificultad";
  return (
    <article className="hdb">
      <header className="hdb-header">
        <div className="hdb-intro">
          <div className="hdb-eyeline">
            <span className="hdb-kicker">
              <Activity size={15} aria-hidden="true" />
              Diagnóstico comercial
            </span>
            {example && (
              <span className="hdb-example">Ejemplo ilustrativo</span>
            )}
          </div>
          <h1>{name}</h1>
          <div className="hdb-identifiers">
            {domain && (
              <span>
                <Globe2 size={14} aria-hidden="true" />
                {domain}
              </span>
            )}
            {view.context?.industry && <span>{view.context.industry}</span>}
          </div>
        </div>
        <div className="hdb-buttons">
          {example ? (
            <button
              type="button"
              className="hdb-btn hdb-btn-primary"
              onClick={onEdit}
            >
              Evaluar mi negocio
            </button>
          ) : (
            <>
              <button
                type="button"
                className="hdb-btn hdb-btn-outline"
                onClick={onShare}
              >
                <Share2 size={16} />
                Compartir resumen
              </button>
              <button
                type="button"
                className="hdb-btn hdb-btn-primary"
                onClick={onSave}
              >
                {view.saved ? <CheckCheck size={17} /> : <Bookmark size={16} />}
                {view.saved ? "Descargar informe" : "Guardar y descargar"}
              </button>
            </>
          )}
        </div>
      </header>

      {audioToken && <ReportAudio token={audioToken} autoPlay={autoPlay} />}
      <nav
        ref={sectionMenu}
        className="hdb-local-nav"
        aria-label="Secciones del diagnóstico"
      >
        {sectionNav.map((title) => (
          <button
            key={title}
            type="button"
            aria-pressed={section === title}
            onClick={() => setSection(title)}
          >
            {title}
          </button>
        ))}
      </nav>
      {section === "Resumen" && (
        <>
          <section className="hr-cover" aria-label="Resumen de la evaluación">
            <div className="hr-score">
              <span>Puntaje comercial</span>
              <div>
                <strong>{report.score ?? "—"}</strong>
                <small>/100</small>
              </div>
              <h2>{report.classification}</h2>
              <p>
                {assessed} de {dimensions.length} dimensiones evaluadas ·{" "}
                {report.coverage}% de cobertura ponderada
              </p>
            </div>
            <div className="hr-bars" aria-label="Perfil por dimensión">
              {dimensions.map((meta) => {
                const score = report.dimensions.find(
                  (d) => d.id === meta.id,
                )?.score;
                return (
                  <div key={meta.id}>
                    <span>{meta.short}</span>
                    <i
                      aria-hidden="true"
                      data-empty={score == null || undefined}
                    >
                      <b style={{ width: (score ?? 0) + "%" }} />
                    </i>
                    <strong>{score ?? "S/D"}</strong>
                  </div>
                );
              })}
              {assessed < dimensions.length && (
                <small>S/D · Evidencia insuficiente</small>
              )}
            </div>
          </section>
          {priority && (
            <section className="hr-first">
              <div>
                <span className="hdb-kicker">
                  Tu siguiente paso · {priority.area}
                </span>
                <h2>{priority.action}</h2>
                <p>{priority.problem}</p>
              </div>
              <div>
                <small>Tiempo estimado</small>
                <strong>{priority.time}</strong>
                <button
                  type="button"
                  className="hdb-btn hdb-btn-outline"
                  onClick={() => openDetail("Plan de acción")}
                >
                  Ver plan de acción
                </button>
              </div>
            </section>
          )}
          <section className="hr-clues">
            <h2>Lo que sostiene el diagnóstico</h2>
            <div>
              {reference && (
                <article>
                  <small>En tu sitio</small>
                  <p>{reference.text}</p>
                  {!example &&
                    reference.url &&
                    evidenceSources.has(reference.url) && (
                      <SourceLink value={reference.url} />
                    )}
                </article>
              )}
              {declared && (
                <article>
                  <small>En tu entrevista · {declaredLabel}</small>
                  <p>{declared}</p>
                </article>
              )}
              {weakest && (
                <article>
                  <small>Dimensión con menor puntaje</small>
                  <p>
                    {weakest.label} <strong>{weakest.score}/100</strong>
                  </p>
                  <button
                    type="button"
                    className="hdb-edit"
                    onClick={() => openDetail("Dimensiones")}
                  >
                    Revisar evidencia
                  </button>
                </article>
              )}
              {!reference && !declared && !weakest && (
                <p>Falta evidencia para identificar un hallazgo comercial.</p>
              )}
            </div>
          </section>
          <details className="hr-reading">
            <summary>Interpretación y recorrido del cliente</summary>
            <p>{report.summary}</p>
            {report.aiNotice && <p>{report.aiNotice}</p>}
            <Journey stages={report.journey} />
            {(report.strengths.length > 0 ||
              report.opportunities.length > 0) && (
              <div className="hdb-findings-grid">
                <Priorities items={report.strengths} />
                <Priorities items={report.opportunities} opportunity />
              </div>
            )}
          </details>
        </>
      )}
      {section === "Dimensiones" && (
        <section
          className="hdb-block hdb-target"
          tabIndex={-1}
          aria-label="Desglose de eficiencia"
        >
          <div className="hdb-section-head">
            <div>
              <span className="hdb-kicker">
                <RadarIcon size={15} aria-hidden="true" />
                Seis dimensiones
              </span>
              <h2>Desglose de eficiencia</h2>
            </div>
            <p>Abre cada dimensión para consultar sus hallazgos y evidencia.</p>
          </div>
          <div className="hdb-dim-grid">
            {report.dimensions.map((item) => (
              <DimensionTile
                key={item.id}
                item={item}
                sources={evidenceSources}
              />
            ))}
          </div>
        </section>
      )}
      {section === "Plan de acción" && (
        <section
          className="hdb-block hdb-target"
          tabIndex={-1}
          aria-label="Plan de acción personalizado"
        >
          <div className="hdb-section-head">
            <div>
              <span className="hdb-kicker">
                <ClipboardList size={15} aria-hidden="true" />
                Recomendaciones para {name}
              </span>
              <h2>Plan de acción personalizado</h2>
            </div>
          </div>
          {report.ai && (
            <p className="hdb-plan-basis">
              Recomendaciones inferidas por la IA a partir de las páginas y las
              respuestas declaradas.
            </p>
          )}
          <ActionPlan actions={report.actions} />
        </section>
      )}
      {section === "Hualy Match" && (
        <section
          className="hdb-block hdb-target"
          tabIndex={-1}
          aria-label="Compatibilidad con Hualy"
        >
          <MatchCard
            match={report.match}
            example={example}
            requested={Boolean(view.saved && view.promo_interest)}
            onPromo={onPromo}
            onLearn={onLearn}
          />
        </section>
      )}
      <Sources view={view} example={example} />
      {!example && (
        <button className="hdb-edit" type="button" onClick={onEdit}>
          <Pencil size={15} />
          Corregir mis respuestas
        </button>
      )}
    </article>
  );
}
