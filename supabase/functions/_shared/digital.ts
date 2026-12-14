import {
  fold,
  type Context,
  type Model,
  type Page,
  type Report,
} from "./types.ts";
import { buildReport } from "./scoring.ts";

export type SourceSignal = { label: string; detail: string; url: string };
export type Peer = {
  host: string;
  sector: string;
  model: Model;
  country: string;
  x: number;
  y: number;
  score: number;
};
export type Digital = {
  domain: string;
  date: string;
  sector: string;
  country: string;
  x: number | null;
  y: number | null;
  score: number | null;
  profile: string;
  detail: string;
  evaluated: number;
  comparison: {
    scope: string;
    count: number;
    below: number | null;
    average?: number;
    contactAverage?: number;
    trustAverage?: number;
    points: [number, number][];
  } | null;
};
export type Snapshot = Digital & {
  comparisonSources?: string[];
  signals: SourceSignal[];
  findings: string[];
  prompt: string;
  dimensions: { label: string; score: number | null }[];
};
const sectors: [string, RegExp][] = [
  [
    "Tecnología",
    /software|saas|inteligencia artificial|automatizacion comercial|tecnologia/,
  ],
  [
    "Seguros",
    /\b(seguros?|aseguradoras?|aseguradores?|polizas?|insurance|correduria de seguros)\b/,
  ],
  [
    "Bienes raíces",
    /inmobiliari|bienes raices|real estate|venta de (casas|apartamentos)|proyectos residenciales/,
  ],
  [
    "Automotriz",
    /automotriz|concesionari|automoviles|venta de (autos|vehiculos)|vehiculos nuevos/,
  ],
  ["Educación", /educacion|universidad|educativ|colegio|escuela|academia/],
  ["Salud", /salud|medic[ao]|clinica|hospital|odontolog|dental/],
  ["Servicios financieros", /financier|credito|banc[ao]|inversiones/],
  [
    "Servicios profesionales",
    /consultor|juridic|abogados|arquitect|contab|agencia de marketing|servicios profesionales/,
  ],
];
export const minimum = 30;
export const boundary = 65;
export const profiles = [
  [
    "Presencia digital sólida",
    "Tu propuesta transmite confianza y facilita el primer contacto. El siguiente reto es convertir ese interés en ventas.",
  ],
  [
    "Marca visible",
    "Tu propuesta inspira confianza. Acorta el camino entre descubrir tu oferta y pedir información.",
  ],
  [
    "Listo para crecer",
    "Es fácil dar el primer paso. Refuerza tu mensaje con beneficios concretos y referencias de clientes.",
  ],
  [
    "En desarrollo",
    "Empieza por explicar a quién ayudas, qué gana tu cliente y cómo puede hablar contigo.",
  ],
  [
    "Lectura parcial",
    "Faltan señales públicas para ubicarte con precisión. En la entrevista podemos profundizar en tu proceso comercial.",
  ],
];
export function coordinates(values: (number | null)[]) {
  const [clarity, conversion, access, trust] = values;
  const x =
    conversion == null || access == null
      ? null
      : Math.round((conversion + access) / 2);
  const y =
    clarity == null || trust == null ? null : Math.round((clarity + trust) / 2);
  const score =
    x === null || y === null
      ? null
      : Math.round((clarity! + conversion! + access! + trust!) / 4);
  return { x, y, score };
}
export function digitalReview(
  pages: Page[],
  c: Context,
  date: string,
  external: SourceSignal[] = [],
): Snapshot {
  const domain = new URL(pages[0].url).hostname.replace(/^www\./, "");
  const country =
    domain.match(
      /\.(sv|gt|hn|ni|cr|pa|do|mx|co|pe|cl|ar|uy|ec|bo|py|ve|br|es)$/,
    )?.[1] || "";
  const identify = (s: string) =>
    sectors.find(([, re]) => re.test(fold(s)))?.[0];
  const sector =
    identify(c.industry) ||
    identify(
      [pages[0].title, pages[0].heading, c.offer]
        .join(" ")
        .replace(/\b(pago|sitio|entorno|viaje|acceso) seguro\b/gi, ""),
    ) ||
    "Sin sector confirmado";
  const ds = buildReport(pages, c, {}, null).dimensions.slice(0, 4);
  const dimensions = ds.map((d) => ({ label: d.label, score: d.score }));
  const { x, y, score } = coordinates(ds.map((d) => d.score));
  const index =
    x === null || y === null
      ? 4
      : (x >= boundary ? 0 : 1) + (y >= boundary ? 0 : 2);
  const [profile, detail] = profiles[index];
  const signals: SourceSignal[] = [];
  const seen = (key: string) => pages.find((p) => p.signals[key]);
  for (const [key, label] of [
    ["directLink", "Contacto directo"],
    ["value", "Beneficio"],
    ["cta", "Llamado a la acción"],
    ["testimony", "Referencias"],
    ["rating", "Valoración publicada"],
    ["reply", "Atención pública"],
    ["reviewDate", "Reseña publicada"],
    ["maps", "Visibilidad local"],
  ]) {
    const page = seen(key);
    if (page) signals.push({ label, detail: page.signals[key], url: page.url });
  }
  const contacts = [
    ...new Set(
      pages
        .flatMap((p) => p.channels.map((t) => t.type))
        .filter((t) =>
          [
            "WhatsApp",
            "Correo",
            "Teléfono",
            "Agenda de citas",
            "Telegram",
            "Messenger",
          ].includes(t),
        ),
    ),
  ];
  for (const [key, name] of [
    ["whatsapp", "WhatsApp"],
    ["phone", "Teléfono"],
    ["email", "Correo"],
  ])
    if (seen(key) && !contacts.includes(name)) contacts.push(name);
  if (seen("form")) contacts.push("Formulario");
  const networks = [
    ...new Set(
      pages
        .flatMap((p) =>
          p.channels
            .filter(
              (t) =>
                t.type === "Red social" &&
                !/\/(share|intent|sharer|sharing)/i.test(t.value),
            )
            .map((t) => t.value.split("/")[2]?.replace(/^www\./, "")),
        )
        .filter(Boolean),
    ),
  ];
  for (const p of pages) {
    if (!signals.some((s) => s.url === p.url))
      signals.push({
        label: "Página consultada",
        detail: p.title || new URL(p.url).hostname,
        url: p.url,
      });
  }
  const findings = [
    contacts.length
      ? "Canales publicados · " + contacts.join(", ")
      : "No vimos un canal directo en las páginas leídas.",
    networks.length
      ? "Redes enlazadas · " + networks.join(", ")
      : seen("testimony")
        ? "Encontramos referencias de clientes en el sitio."
        : "No vimos perfiles sociales enlazados en la muestra.",
    [...ds]
      .sort((a, b) => (a.score ?? -1) - (b.score ?? -1))
      .find((d) => d.score !== 100)?.opportunities[0] ||
      "Las cuatro áreas reúnen todos los criterios web.",
  ];
  const prompt = seen("whatsapp")
    ? "Vi que ofreces WhatsApp. Revisemos cómo retomas la conversación con quienes todavía están comparando opciones."
    : seen("booking")
      ? "Vi que se pueden agendar citas. Revisemos cómo conviertes una primera reunión en una venta."
      : c.model === "store"
        ? "Vi tu tienda. Revisemos cómo recuperas las compras que quedan a medias."
        : seen("quote")
          ? "Vi que se puede pedir una cotización. Revisemos cómo retomas el contacto cuando la propuesta queda sin respuesta."
          : "Cuéntame qué pasa después de la primera consulta y te propondré acciones para cerrar más ventas.";
  return {
    domain,
    date: date.slice(0, 10),
    sector,
    country,
    x,
    y,
    score,
    profile,
    detail,
    evaluated: pages.length,
    comparison: null,
    signals: [...signals, ...external],
    findings,
    prompt,
    dimensions,
  };
}
export function compare(
  s: Digital,
  model: Model,
  peers: Peer[],
): Digital["comparison"] {
  if (
    s.score === null ||
    !sectors.some(([label]) => label === s.sector) ||
    model === "unknown"
  )
    return null;
  const group = [
    ...new Map(
      peers
        .filter(
          (p) =>
            p.host !== s.domain && p.sector === s.sector && p.model === model,
        )
        .map((p) => [p.host, p]),
    ).values(),
  ];
  const local = group.filter((p) => s.country && p.country === s.country);
  const useLocal = local.length >= minimum;
  const sample = useLocal ? local : group;
  if (sample.length < minimum) return null;
  return {
    scope: useLocal ? s.country.toUpperCase() : "muestra internacional",
    count: sample.length,
    below: Math.floor(
      (100 * sample.filter((p) => p.score < s.score!).length) / sample.length,
    ),
    points: sample.slice(0, 300).map((p) => [p.x, p.y]),
  };
}
// An explicit allowlist keeps sources, prompts, private URLs and answers out of shared cards.
export function card(s: Snapshot): Digital {
  const {
    domain,
    date,
    sector,
    country,
    x,
    y,
    score,
    profile,
    detail,
    evaluated,
    comparison,
  } = s;
  return {
    domain,
    date,
    sector,
    country,
    x,
    y,
    score,
    profile,
    detail,
    evaluated,
    comparison,
  };
}
export function commercialScore(r: Report) {
  const operational = r.dimensions.filter(
    (d) => d.id === "response" || d.id === "follow",
  );
  return operational.length === 2 && operational.every((d) => d.score !== null)
    ? Math.round(operational.reduce((n, d) => n + d.score!, 0) / 2)
    : null;
}
export function narration(s: Snapshot) {
  return (
    (s.score === null
      ? "Pude leer una parte de tu sitio."
      : "Tu presencia digital obtuvo " + s.score + " de cien. " + s.detail) +
    " " +
    s.prompt +
    " En dos minutos podemos revisar tu atención y seguimiento. También puedes descargar o compartir este resultado."
  );
}
