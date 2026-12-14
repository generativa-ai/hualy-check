import { commercialScore } from "../supabase/functions/_shared/digital";
import { useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Gift,
  Sparkles,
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
  ListChecks,
  MessageCircle,
  MessagesSquare,
  MousePointer2,
  Pencil,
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
import { matchBenefits, reportHighlights } from "../supabase/functions/_shared/scoring";
import { ScoreRing } from "./charts";
import { Character } from "./Character";
import ReportAudio from "./ReportAudio";
import { BrandLogo } from "./Brand";
import "./dashboard.css";

type DashboardProps = {
  view: View;
  onSave: () => void;
  onQuadrant?:()=>void;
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
          <span className="hdb-dim-title">{item.label}</span>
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
        <span className="hdb-weight">Peso en el puntaje · {item.weight}%</span>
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
  const [chosen, setChosen] = useState<Action["tier"]>(actions[0]?.tier ?? "Rápida");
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
  match, priority, example, requested, onPromo, onLearn, onEdit,
}: Pick<DashboardProps, "example" | "onPromo" | "onLearn" | "onEdit"> & {
  match: Match;
  priority?: Dimension["id"];
  requested: boolean;
}) {
  const high = match.level === "Alta";
  const benefits = high ? [] : matchBenefits(match, priority);
  return (
    <section className={"hdb-match" + (high ? " hdb-match-high" : "")}
      aria-label="Compatibilidad con Hualy">
      <div className="hdb-match-top">
        <div>
          <BrandLogo product="Match" variant={high ? "inverse" : "color"} />
          {high && <span className="hdb-match-badge"><Sparkles size={14} aria-hidden="true" /> Compatibilidad alta</span>}
          <h2>
            {high ? "Dale a tu equipo más tiempo para cerrar ventas" : match.level === "Información insuficiente"
              ? "Faltan datos"
              : "Compatibilidad " + match.level.toLowerCase()}
          </h2>
        </div>
        <Character />
      </div>
      {high ? (
        <div className="hdb-match-value">
          <p>Tu equipo recibe leads con intención real de compra. Hualy filtra las consultas sin potencial y retoma las oportunidades que aún necesitan seguimiento.</p>
          <p>Si conectas tus campañas, los leads calificados y las ventas cerradas ayudan a Meta y Google a encontrar prospectos con mayor intención de compra.</p>
        </div>
      ) : benefits.length ? (
        <ul className="hdb-match-reasons">
          {benefits.map((benefit) => (
            <li key={benefit}>
              <Check size={17} aria-hidden="true" />
              {benefit}
            </li>
          ))}
        </ul>
      ) : <p>{match.explanation}</p>}
      <div className="hdb-offer">
        {high && (
          <p className="hdb-discount"><Gift size={18} aria-hidden="true" />
            {requested ? "Solicitud registrada" : <span><strong>50% de descuento</strong> en tu primer mes</span>}
          </p>
        )}
        {example ? (
          <button type="button" className="hdb-btn hdb-btn-primary" onClick={onEdit}>
            Evaluar mi negocio <ArrowRight size={17} />
          </button>
        ) : (
          <>
            {high && (
              <button type="button" className="hdb-btn hdb-btn-primary" onClick={onPromo}>
                {requested ? "Ver mi solicitud" : "Solicitar el 50% de descuento"}
                <ArrowRight size={17} />
              </button>
            )}
            <button type="button" className="hr-link" onClick={onLearn}>
              Cómo funciona Hualy
            </button>
          </>
        )}
      </div>
    </section>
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
              {view.digital?"Consulta las señales externas verificadas en tu cuadrante. Las reseñas y la actividad pública no miden tu velocidad de respuesta comercial.":"Los enlaces sociales aparecen como canales. No se ha confirmado actividad externa."}
            </p>
          </div>
        </div>
      </div>
    </details>
  );
}

export default function Dashboard({
  view,
  onSave, onQuadrant,
  onShare,
  onPromo,
  onLearn,
  onEdit,
  example = false,
  audioToken,
  autoPlay = false,
}: DashboardProps) {
  const plan = useRef<HTMLDetailsElement>(null);
  function showPlan() {
    if (!plan.current) return;
    plan.current.open = true;
    plan.current.querySelector("summary")?.focus({ preventScroll: true });
    plan.current.scrollIntoView({ block: "start" });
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
  const ops=commercialScore(report),web=view.digital?.score;
  const { priority, step, assessed, strength } = reportHighlights(report);
  const first = report.actions.find((action) => action.area === priority?.label);
  const actions = first ? [first, ...report.actions.filter((a) => a !== first)] : report.actions;
  const evidenceSources = new Set(
    example ? [] : view.sources.map((source) => source.url),
  );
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
          {audioToken && <ReportAudio token={audioToken} autoPlay={autoPlay} />}
          {!example && (
            <>
              <button
                type="button"
                className="hdb-btn hdb-btn-outline"
                aria-label="Compartir resumen"
                onClick={onShare}
              >
                <Share2 size={16} />
                <span>Compartir</span>
              </button>
              <button
                type="button"
                className="hdb-btn hdb-btn-outline"
                onClick={onSave}
              >
                {view.saved ? <CheckCheck size={17} /> : <Bookmark size={16} />}
                {view.saved ? "Descargar informe" : "Guardar y descargar"}
              </button>
            </>
          )}
        </div>
      </header>

      <div className="hr-cover">
        <section className="hr-result" aria-label="Resumen de la evaluación">
          <div className="hr-score">
            <ScoreRing score={report.score} dark large />
            <div>
              <h2>{report.classification}</h2>
              <p>{assessed}/{dimensions.length} dimensiones · Cobertura {report.coverage}%</p>
              {strength && (
                <span className="hr-strength">
                  <TrendingUp size={16} aria-hidden="true" />
                  {dimensions.find(d => d.id === strength.id)?.short} · {strength.score}/100
                </span>
              )}
            </div>
          </div>
          <div className="hr-next">
            <h3>
              {priority ? <>Prioridad · {dimensions.find(d => d.id === priority.id)?.short} <span>{priority.score}/100</span></>
                : report.coverage < 100 ? "Completa tu diagnóstico" : "Tu siguiente paso"}
            </h3>
            <p>{step ?? (report.coverage < 100
              ? "Revisa las dimensiones sin evaluar y completa los datos que faltan en la entrevista."
              : "Revisa con tu equipo qué funciona en cada etapa para mantener estos resultados.")}</p>
            <button type="button" className="hr-link" onClick={showPlan}>
              Ver plan de acción <ArrowRight size={16} />
            </button>
          </div>
        </section>
        <MatchCard
          match={report.match}
          priority={priority?.id}
          example={example}
          requested={Boolean(view.saved && view.promo_interest)}
          onPromo={onPromo}
          onLearn={onLearn}
          onEdit={onEdit}
        />
      </div>

      {view.digital&&<section className="hq-gap">
        <div><h2>Del interés a la venta</h2>
          <button className="hr-link" onClick={onQuadrant}>Ver y compartir mi cuadrante</button></div>
        <div>{[["Presencia digital",web],["Respuesta y seguimiento",ops]].map(([label,score])=>
          <div key={label}><span>{label}</span><strong>{score??"Pendiente"}</strong><div className="hq-track"><i style={{width:(score??0)+"%"}}/></div></div>
        )}</div>
        <p>{web!=null&&ops!==null?<><b>{Math.abs(web-ops)} puntos de diferencia</b><br/>{web>ops?"Prioriza la atención después del primer contacto.":web<ops?"Haz que sea más fácil encontrarte y contactarte.":"Ambas áreas están al mismo nivel."}</>:"Se necesitan ambas respuestas para calcular la diferencia."}</p>
      </section>}
      <section className="hr-profile" aria-label="Desglose de eficiencia">
        <h2>Resultados por dimensión</h2>
        <div className="hdb-dim-grid">
          {report.dimensions.map((item) => (
            <DimensionTile key={item.id} item={item} sources={evidenceSources} />
          ))}
        </div>
      </section>
      <details className="hdb-sources hr-fold" ref={plan}>
        <summary>
          <span><ClipboardList size={19} aria-hidden="true" /> Plan de acción</span>
          <ChevronDown size={19} className="hdb-chevron" aria-hidden="true" />
        </summary>
        <div className="hr-detail">
          {report.ai && (
            <p className="hdb-plan-basis">
              Recomendaciones inferidas por la IA a partir de las páginas y las respuestas declaradas.
            </p>
          )}
          <h3>Tus tres primeras acciones</h3>
          <ActionPlan actions={actions.slice(0,3)} />
          {actions.length>3&&<details><summary>Ver más recomendaciones</summary><ActionPlan actions={actions.slice(3)}/></details>}
        </div>
      </details>
      <details className="hdb-sources hr-fold">
        <summary>
          <span><Workflow size={19} aria-hidden="true" /> Interpretación y recorrido del cliente</span>
          <ChevronDown size={19} className="hdb-chevron" aria-hidden="true" />
        </summary>
        <div className="hr-detail">
          <p>{report.summary}</p>
          {report.aiNotice && <p>{report.aiNotice}</p>}
          <Journey stages={report.journey} />
          {(report.strengths.length > 0 || report.opportunities.length > 0) && (
            <div className="hdb-findings-grid">
              <Priorities items={report.strengths} />
              <Priorities items={report.opportunities} opportunity />
            </div>
          )}
        </div>
      </details>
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
