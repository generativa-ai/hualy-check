import { useId, useRef, useState, type KeyboardEvent } from "react";
import "./charts.css";

type Score = number | null;
type Point = { x: number; y: number };

function normalized(value: Score | undefined): Score {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(100, value)))
    : null;
}

function atAngle(center: Point, radius: number, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
  };
}

function pair({ x, y }: Point) {
  return [x.toFixed(2), y.toFixed(2)].join(",");
}

export function SignalMark({ size = 32 }: { size?: number | string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="currentColor" strokeWidth="3.4" strokeLinecap="round">
        <path d="M3.5 27.5c3.7-.6 4.8-5.1 6.8-10.1" />
        <path d="M10.8 30.5c4.4-1.2 5.3-9.1 8.4-17.1" />
        <path d="M18.8 29.7c4.9-2.1 5.8-12.3 9.1-21.6" />
        <path d="M27.4 26.3c3.9-2.4 5.4-12.4 8.7-21.1" />
      </g>
    </svg>
  );
}

const ringCenter = { x: 80, y: 80 };
const ringRadius = 68;
const ringStart = atAngle(ringCenter, ringRadius, 135);
const ringEnd = atAngle(ringCenter, ringRadius, 405);
const ringPath = `M ${pair(ringStart)} A ${ringRadius} ${ringRadius} 0 1 1 ${pair(ringEnd)}`;

export function ScoreRing({
  score,
  large = false,
  dark = false,
}: {
  score: Score;
  large?: boolean;
  dark?: boolean;
}) {
  const titleId = useId();
  const value = normalized(score);
  const end = atAngle(ringCenter, ringRadius, 135 + (value ?? 0) * 2.7);
  return (
    <svg
      className={`hualy-chart hualy-ring${large ? " hualy-ring--large" : ""}`}
      data-dark={dark || undefined}
      viewBox="0 0 160 145"
      role="img"
      aria-labelledby={titleId}
    >
      <title id={titleId}>
        {value === null
          ? "Hualy Score sin evaluar"
          : `Hualy Score de ${value} sobre 100`}
      </title>
      <g aria-hidden="true">
        {Array.from({ length: 31 }, (_, i) => {
          const angle = 135 + 9 * i;
          const inner = atAngle(ringCenter, i % 5 === 0 ? 56 : 58, angle);
          const outer = atAngle(ringCenter, 61, angle);
          return (
            <line
              key={i}
              className="hualy-ring-tick"
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
            />
          );
        })}
        <path className="hualy-ring-track" d={ringPath} />
        {value !== null && value > 0 && (
          <>
            <path
              className="hualy-ring-progress"
              d={ringPath}
              pathLength="100"
              strokeDasharray="100 100"
              strokeDashoffset={100 - value}
            />
            <circle cx={end.x} cy={end.y} r="2" className="hualy-ring-pin" />
          </>
        )}
        <text className="hualy-ring-value" x="79" y="89" textAnchor="middle">
          {value ?? "—"}
        </text>
        <text className="hualy-ring-unit" x="80" y="110" textAnchor="middle">
          {value === null ? "Sin evaluar" : "/100"}
        </text>
      </g>
    </svg>
  );
}

const labelsEs = [
  "Claridad",
  "Conversión",
  "Contacto",
  "Confianza",
  "Respuesta",
  "Seguimiento",
];
const radarCenter = { x: 172, y: 110 };
const radarRadius = 76;
const axisAngles = [-90, -30, 30, 90, 150, 210];
const axisTips = axisAngles.map((angle) =>
  atAngle(radarCenter, radarRadius, angle),
);
const gridRings = [0.25, 0.5, 0.75, 1].map((scale) =>
  axisAngles
    .map((angle) => pair(atAngle(radarCenter, radarRadius * scale, angle)))
    .join(" "),
);

// Long custom dimension names remain available in full on focus, tap or hover.
function shortLabel(label: string) {
  if (label.length <= 14) return label;
  const words = label.slice(0, 14).trimEnd().split(/\s+/);
  return words.length > 1
    ? words.slice(0, -1).join(" ") + "…"
    : label.slice(0, 12) + "…";
}

export function Radar({
  values,
  labels = labelsEs,
  dark = false,
}: {
  values: readonly Score[];
  labels?: readonly string[];
  dark?: boolean;
}) {
  const instance = useId();
  const [active, setActive] = useState<number | null>(null);
  const targets = useRef<Array<SVGGElement | null>>([]);
  const axes = axisAngles.map((angle, index) => {
    const value = normalized(values[index]);
    return {
      value,
      label: labels[index]?.trim() || labelsEs[index],
      point:
        value === null
          ? null
          : atAngle(radarCenter, (radarRadius * value) / 100, angle),
    };
  });
  const hasGaps = axes.some(({ point }) => point === null);
  const selected = active === null ? null : axes[active];

  function onKey(event: KeyboardEvent<SVGGElement>, index: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        targets.current[(index + 1) % axes.length]?.focus();
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        targets.current[(index + axes.length - 1) % axes.length]?.focus();
        break;
      case " ":
      case "Enter":
        event.preventDefault();
        setActive(index);
        break;
      case "Escape":
        setActive(null);
        break;
    }
  }

  return (
    <figure
      className="hualy-chart hualy-radar"
      data-dark={dark || undefined}
      onMouseLeave={(event) => {
        if (
          !event.currentTarget.contains(
            event.currentTarget.ownerDocument.activeElement,
          )
        )
          setActive(null);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}
    >
      <svg
        viewBox="0 0 344 220"
        role="group"
        aria-labelledby={`${instance}-title`}
        aria-describedby={`${instance}-desc`}
      >
        <title id={`${instance}-title`}>Radar comercial</title>
        <desc id={`${instance}-desc`}>
          Seis dimensiones comerciales de 0 a 100. Selecciona una dimensión o
          recórrelas con las flechas del teclado.
          {hasGaps && " Las dimensiones sin evidencia aparecen sin punto."}
        </desc>
        <g aria-hidden="true">
          {gridRings.map((points) => (
            <polygon
              key={points}
              className="hualy-radar-grid"
              points={points}
            />
          ))}
          {axisTips.map((tip, index) => (
            <line
              key={index}
              className="hualy-radar-axis"
              data-missing={axes[index].point === null || undefined}
              x1={radarCenter.x}
              y1={radarCenter.y}
              x2={tip.x}
              y2={tip.y}
            />
          ))}
          {!hasGaps && (
            <polygon
              className="hualy-radar-shape"
              points={axes
                .flatMap(({ point }) => (point ? [pair(point)] : []))
                .join(" ")}
            />
          )}
          {hasGaps &&
            axes.map(({ point }, index) => {
              const next = axes[(index + 1) % axes.length].point;
              if (!point || !next) return null;
              return (
                <line
                  key={index}
                  className="hualy-radar-segment"
                  x1={point.x}
                  y1={point.y}
                  x2={next.x}
                  y2={next.y}
                />
              );
            })}
        </g>
        {axes.map(({ value, label, point }, index) => {
          const tip = axisTips[index];
          const left = index === 4 || index === 5;
          const right = index === 1 || index === 2;
          const x = tip.x + (left ? -10 : right ? 10 : 0);
          const y = tip.y + (index === 0 ? -13 : index === 3 ? 20 : 4);
          const unit = value === null ? "Sin evaluar" : `${value} sobre 100`;
          const focus = active === index;
          const previousEdge = atAngle(
            radarCenter,
            radarRadius + 5,
            axisAngles[index] - 30,
          );
          const nextEdge = atAngle(
            radarCenter,
            radarRadius + 5,
            axisAngles[index] + 30,
          );
          return (
            <g
              key={index}
              ref={(node) => {
                targets.current[index] = node;
              }}
              className="hualy-radar-target"
              data-active={focus || undefined}
              tabIndex={0}
              role="button"
              aria-label={`${label}, ${unit}`}
              aria-describedby={focus ? `${instance}-tip` : undefined}
              onFocus={() => setActive(index)}
              onMouseEnter={() => setActive(index)}
              onClick={() => setActive(index)}
              onKeyDown={(event) => onKey(event, index)}
            >
              <polygon
                fill="transparent"
                points={[radarCenter, previousEdge, tip, nextEdge]
                  .map(pair)
                  .join(" ")}
              />
              <text
                className="hualy-radar-name"
                x={x}
                y={y}
                textAnchor={left ? "end" : right ? "start" : "middle"}
              >
                {shortLabel(label)}
                {value === null && (
                  <tspan
                    className="hualy-radar-missing"
                    x={x}
                    dy={index === 3 ? 11 : 12}
                  >
                    Sin evaluar
                  </tspan>
                )}
              </text>
              {point && (
                <>
                  {focus && (
                    <circle
                      className="hualy-radar-halo"
                      cx={point.x}
                      cy={point.y}
                      r="8"
                    />
                  )}
                  <circle
                    className="hualy-radar-dot"
                    cx={point.x}
                    cy={point.y}
                    r={focus ? 4.4 : 3.2}
                  />
                </>
              )}
            </g>
          );
        })}
      </svg>
      {selected && (
        <figcaption
          className="hualy-radar-tip"
          role="tooltip"
          id={`${instance}-tip`}
        >
          <span>{selected.label}</span>
          <strong>
            {selected.value === null
              ? "Sin evaluar"
              : `${selected.value} / 100`}
          </strong>
        </figcaption>
      )}
    </figure>
  );
}
