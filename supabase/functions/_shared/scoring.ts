import { commercialSpanish } from "./locales/es.ts";
import {
  dimensions,
  fold,
  known,
  plain,
  type Action,
  type Answers,
  type Context,
  type Dimension,
  type DimensionId,
  type Evidence,
  type Manual,
  type Match,
  type Page,
  type Report,
  type Row,
} from "./types.ts";
import { responseBand, followBand, volumeBand } from "./interview.ts";
type Check = { label: string; keys: string[] };
const catalog: Record<string, Check[]> = {
  clarity: [
    { label: "Oferta identificable", keys: ["product", "heading"] },
    { label: "Descripción de la oferta", keys: ["description"] },
    { label: "Público objetivo", keys: ["audience"] },
    { label: "Beneficio o diferencia", keys: ["value"] },
  ],
  trust: [
    { label: "Identidad del negocio", keys: ["identity", "location"] },
    { label: "Testimonios o casos", keys: ["testimony"] },
    { label: "Respaldo comercial", keys: ["policy", "maps"] },
    {
      label: "Datos verificables",
      keys: ["location", "hours", "phone", "email"],
    },
  ],
};
function evidenceOf(pages: Page[], keys: string[]): Evidence | undefined {
  for (const p of pages)
    for (const k of keys)
      if (p.signals[k])
        return { origin: "Observada", text: p.signals[k], url: p.url };
}
function checksFor(id: DimensionId, store: boolean): Check[] {
  if (catalog[id]) return catalog[id];
  if (id === "conversion")
    return [
      { label: "Siguiente paso visible", keys: ["cta"] },
      {
        label: store ? "Acceso a la compra" : "Acceso a una consulta",
        keys: store ? ["cart"] : ["quote", "form", "whatsapp", "contact"],
      },
      { label: "Información para decidir", keys: ["price", "faq", "product"] },
      { label: "Navegación comercial", keys: ["internal"] },
    ];
  return [
    {
      label: store ? "Ayuda para comprar" : "Canal directo",
      keys: ["email", "phone", "whatsapp", "form", "contact"],
    },
    { label: "Ruta localizable", keys: ["contact", "whatsapp", "form", "faq"] },
    {
      label: store ? "Ayuda de autoservicio" : "Información de atención",
      keys: store ? ["faq", "policy"] : ["hours", "location", "maps"],
    },
    {
      label: "Canal con destino publicado",
      keys: ["email", "phone", "whatsapp", "form", "directLink"],
    },
  ];
}
const improvement: Record<DimensionId, string> = {
  clarity:
    "Explicitar la oferta, el destinatario y su beneficio en el primer bloque.",
  conversion: "Reducir los pasos entre la oferta y la acción principal.",
  access: "Situar una vía de ayuda junto a la decisión de compra.",
  trust: "Acercar una referencia verificable a la oferta.",
  response: "Acordar un plazo de atención y una persona responsable por turno.",
  follow:
    "Definir cuándo retomar una oportunidad y registrar el siguiente paso.",
};
function makeDimensions(
  pages: Page[],
  c: Context,
  a: Answers,
  manual: Manual | null,
): Dimension[] {
  return dimensions.map((meta) => {
    const d: Dimension = {
      ...meta,
      score: null,
      why: "Falta evidencia para evaluar esta dimensión.",
      evidence: [],
      strengths: [],
      issues: [],
      opportunities: [improvement[meta.id]],
    };
    if (meta.id === "response" || meta.id === "follow") {
      const isResponse = meta.id === "response",
        answer = a[isResponse ? "response" : "follow"];
      const band = known(answer)
        ? isResponse
          ? responseBand(answer)
          : followBand(answer)
        : null;
      if (answer && known(answer))
        d.evidence.push({ origin: "Declarada", text: answer });
      if (isResponse && known(a.volume))
        d.evidence.push({
          origin: "Declarada",
          text: "Consultas mensuales declaradas · " + a.volume,
        });
      if (isResponse) {
        const channel = evidenceOf(pages, [
          "whatsapp",
          "email",
          "form",
          "contact",
        ]);
        if (channel) d.evidence.push(channel);
        else if (manual && known(manual.channels))
          d.evidence.push({ origin: "Declarada", text: manual.channels });
      }
      const challenge = fold(a.challenge || "");
      if (
        (isResponse
          ? /responder|atencion|respuesta/
          : /seguimiento|calificar|carritos abandonados/
        ).test(challenge) &&
        known(a.challenge)
      ) {
        d.evidence.push({
          origin: "Declarada",
          text: "Dificultad principal · " + a.challenge,
        });
      }
      if (band === null) {
        if (isResponse)
          d.why = "Necesitamos un plazo concreto para puntuar la primera respuesta. Puedes editar la entrevista e indicar, por ejemplo, «dos horas».";
        return d;
      }
      d.score = band;
      d.why =
        "La empresa declaró «" +
        plain(answer, 160) +
        "». La rúbrica lo sitúa en el tramo de " +
        band +
        "/100 (" + band + " %).";
      if (band >= 70)
        d.strengths.push(
          isResponse
            ? "El plazo de atención declarado facilita resolver dudas a tiempo."
            : "La empresa declara un mecanismo estable para retomar oportunidades.",
        );
      else
        d.issues.push(
          isResponse
            ? "El plazo de respuesta declarado puede enfriar el interés."
            : "La continuidad depende de intervenciones ocasionales o está sin definir.",
        );
      return d;
    }
    if (!pages.length) {
      if (
        meta.id === "access" &&
        manual &&
        known(manual.channels) &&
        manual.channels.length >= 3
      ) {
        d.evidence = [{ origin: "Declarada", text: manual.channels }];
        d.why =
          "Se conocen los canales declarados. Su visibilidad y destino requieren examinar el sitio.";
      } else if (meta.id === "clarity" && manual)
        d.evidence = [{ origin: "Declarada", text: manual.description }];
      return d;
    }
    const checks = checksFor(meta.id, c.model === "store");
    const seen = checks.map((ch) => {
      const ev =
        ch.keys.includes("internal") && pages.length > 1
          ? {
              origin: "Observada" as const,
              text: "Enlace interno leído correctamente",
              url: pages[1].url,
            }
          : evidenceOf(pages, ch.keys);
      if (ev) {
        d.evidence.push(ev);
        d.strengths.push(ch.label + " visible en la muestra.");
      } else
        d.issues.push(
          "No se identificó " +
            ch.label.toLowerCase() +
            " en las páginas leídas.",
        );
      return !!ev;
    });
    const count = seen.filter(Boolean).length;
    if (!count) {
      d.issues = [];
      return d;
    }
    d.score = Math.round((100 * count) / checks.length);
    d.why =
      "Se identificaron " +
      count +
      " de " +
      checks.length +
      " criterios en " +
      pages.length +
      (pages.length === 1 ? " página leída." : " páginas leídas.");
    d.evidence = d.evidence.filter(
      (e, i, all) =>
        all.findIndex((x) => x.text === e.text && x.url === e.url) === i,
    );
    return d;
  });
}
export function aggregate(ds: { score: number | null; weight: number }[]) {
  const valid = ds.filter((d) => d.score !== null),
    coverage = valid.reduce((s, d) => s + d.weight, 0);
  const score =
    coverage >= 50 && valid.length >= 3
      ? Math.round(
          valid.reduce((s, d) => s + d.score! * d.weight, 0) / coverage,
        )
      : null;
  return {
    score,
    coverage,
    classification:
      score === null
        ? "Evidencia insuficiente"
        : score < 40
          ? "Grandes oportunidades de mejora"
          : score < 60
            ? "Proceso comercial en desarrollo"
            : score < 80
              ? "Buen potencial comercial"
              : "Proceso comercial avanzado",
  };
}
// Use the same feature text to identify reasons in new and previously saved reports.
const matchFeatures = {
  whatsapp: {
    feature: "Hualy puede atender y calificar las conversaciones que entran por ese canal.",
    benefit: "Atiende y califica consultas por WhatsApp.",
  },
  response: {
    feature: "La atención inmediata puede resolver dudas iniciales y derivar casos al equipo.",
    benefit: "Responde al instante y deriva los casos al equipo.",
  },
  follow: {
    feature: "Hualy permite programar la continuidad y asignar el próximo contacto.",
    benefit: "Programa el próximo contacto con cada cliente.",
  },
  meetings: {
    feature: "El agente puede identificar intención y coordinar reuniones con vendedores.",
    benefit: "Identifica posibles clientes y agenda reuniones.",
  },
  volume: {
    feature: "La calificación inicial permite priorizar las conversaciones del equipo.",
    benefit: "Prioriza las consultas con intención de compra.",
  },
  ads: {
    feature: "Hualy puede enviar señales de leads calificados y ventas a Meta y Google si conectas tus campañas.",
    benefit: "Envía señales de leads calificados y ventas a Meta y Google.",
  },
};

export function matchBenefits(match: Match, priority?: DimensionId) {
  if (match.level !== "Alta" && match.level !== "Moderada") return [];
  const preferred = priority === "response" || priority === "follow"
    ? matchFeatures[priority].feature : undefined;
  return [...match.reasons]
    .sort((a, b) => Number(b.feature === preferred) - Number(a.feature === preferred))
    .slice(0, 2)
    .map(({ feature }) => Object.values(matchFeatures).find((item) =>
      item.feature === feature)?.benefit ?? feature);
}

export function matchFor(
  c: Context,
  pages: Page[],
  a: Answers,
  manual: Manual | null,
): Match {
  const offer = fold([c.industry, c.offer, manual?.description].filter(Boolean).join(" "));
  const sector = /\b(?:seguros?|aseguradoras?|polizas)\b/.test(offer)
    ? "seguros"
    : /\b(?:inmobiliari[ao]s?|bienes raices|venta de inmuebles|propiedades en venta)\b/.test(offer)
      ? "bienes raíces"
      : /\b(?:automotriz|automoviles|concesionari[ao]s?|venta de (?:autos|vehiculos)|vehiculos nuevos)\b/.test(offer)
        || /^(?:autos?|vehiculos?|venta de autos)$/.test(fold(c.industry).trim())
        ? "autos"
        : null;
  const sales = c.model === "leads" || c.model === "mixed";
  const store = c.model === "store";
  const wa = pages.some((p) => p.signals.whatsapp) ||
    /whatsapp/i.test(manual?.channels || "");
  const vol = volumeBand(a.volume);
  const delay = responseBand(a.response);
  const follow = followBand(a.follow);
  const difficulty = fold(a.challenge || "");
  const ads = /publicidad|anuncios|ads\b|pauta/.test(fold(a.source || ""));
  const qualified = Boolean(sector || sales);
  const reasons: Match["reasons"] = [];
  const add = (key: keyof typeof matchFeatures, need: string) => {
    reasons.push({ need, feature: matchFeatures[key].feature });
  };
  if (qualified) {
    const business = sector ? "Tu negocio opera en " + sector + "." : "Tu negocio vende a partir de consultas, cotizaciones o leads.";
    add("follow", follow !== null && follow < 70
      ? "Hay oportunidades para ordenar el seguimiento."
      : business);
    add("ads", ads
      ? "La publicidad digital es una fuente de oportunidades para tu negocio."
      : "Si haces campañas, puedes aprovechar el resultado de tus conversaciones y ventas.");
    add("meetings", /calific|agend|reunion/.test(difficulty)
      ? "Identificaste la calificación o la agenda como prioridad."
      : "Tu equipo puede usar la intención de compra para priorizar las consultas.");
  }
  if (wa && (qualified || (vol ?? 0) >= 1))
    add("whatsapp", "La atención comercial incluye WhatsApp.");
  if (delay !== null && delay < 70)
    add("response", "Hay oportunidad de mejorar el tiempo de la primera respuesta.");
  if (!qualified && follow !== null && follow < 70)
    add("follow", "Hay oportunidades para ordenar el seguimiento.");
  if (!qualified && /calific|agend|reunion/.test(difficulty))
    add("meetings", "Identificaste la calificación o la agenda como prioridad.");
  const level = qualified ? "Alta"
    : store && !wa ? "Baja"
    : reasons.length && (wa || reasons.length >= 2) ? "Moderada"
    : store ? "Baja" : "Información insuficiente";
  return {
    level,
    reasons: reasons.slice(0, qualified ? 5 : 4),
    explanation:
      level === "Alta"
        ? (sector ? "En " + sector : "En un proceso de venta por leads") +
          ", Hualy puede calificar las consultas, dar continuidad a cada oportunidad y usar los resultados de venta para optimizar campañas."
        : level === "Moderada"
          ? "Hualy puede complementar parte del proceso de " +
            c.name +
            ". Conviene delimitar primero qué conversaciones lo necesitan."
          : level === "Baja"
            ? "El recorrido identificado de " +
              c.name +
              " da prioridad a " +
              (store
                ? "la compra directa y al autoservicio."
                : "mejoras que pueden resolverse con el equipo actual.")
            : "Faltan señales para establecer si un agente comercial encaja en este proceso.",
  };
}
function actionsFor(
  c: Context,
  ds: Dimension[],
  pages: Page[],
  a: Answers,
): Action[] {
  const store = c.model === "store",
    name = c.name,
    offer = plain(c.offer || name, 74);
  const path = pages[0]
    ? new URL(pages[0].url).pathname
    : "la página principal";
  const cta = evidenceOf(pages, ["cta"])?.text;
  const copy = store
    ? "Ver opciones de " + offer
    : "Solicitar información sobre " + offer;
  const specs: [Action["tier"], string, string, string, string, string][] = [
    [
      "Rápida",
      "Revisar el mensaje de apertura de " + name,
      "En " +
        path +
        ", vincula «" +
        offer +
        "» con el público que lo necesita y una ventaja comprobable.",
      "Permite reconocer la oferta desde la primera lectura.",
      "Bajo",
      "1–2 horas",
    ],
    [
      "Rápida",
      "Precisar la siguiente acción en " + name,
      (cta ? "Revisa el botón «" + cta + "»" : "Añade un botón visible") +
        " junto a la oferta y enlázalo a " +
        (store ? "la ficha o el carrito." : "la solicitud de información."),
      "Facilita pasar del interés a una acción concreta.",
      "Bajo",
      "2–4 horas",
    ],
    [
      "Rápida",
      "Situar la ayuda en el punto de decisión",
      "Añade en " +
        (store
          ? "la ficha de «" + offer + "»"
          : "la solicitud de «" + offer + "»") +
        " el canal que " +
        name +
        " atiende y su horario.",
      "Permite resolver una duda sin abandonar el recorrido.",
      "Bajo",
      "Medio día",
    ],
    [
      "Estratégica",
      "Respaldar la promesa de " + name,
      "Publica junto a «" +
        offer +
        "» " +
        (store
          ? "una política de cambios comprobable y una reseña autorizada."
          : "un caso verificable, con el problema, el servicio y el resultado autorizado."),
      "Reduce la incertidumbre antes de decidir.",
      "Medio",
      "3–5 días",
    ],
    [
      "Estratégica",
      "Definir la primera respuesta para " + name,
      "Asigna un responsable y mide durante una semana el intervalo entre " +
        (store ? "la duda previa al pago" : "la consulta inicial") +
        " y la primera respuesta útil.",
      "Permite ajustar la atención al tiempo de espera observado.",
      "Medio",
      "1 semana",
    ],
    [
      "Transformación",
      store
        ? "Diseñar la recuperación de carritos de " + name
        : "Dar continuidad a las oportunidades de " + name,
      "Prueba con un grupo pequeño " +
        (store
          ? "un recordatorio consentido de carrito pendiente."
          : "un registro de oportunidad, responsable, fecha y siguiente contacto.") +
        " Revisa el resultado con el equipo.",
      "Ayuda a sostener el seguimiento y aprender de los casos que se detienen.",
      "Alto",
      "2–3 semanas",
    ],
  ];
  return ds.map((d, i) => {
    const s = specs[i];
    const basis =
      d.issues[0] ||
      d.evidence[0]?.text ||
      "Falta una referencia verificable para " + d.label.toLowerCase() + ".";
    const problem =
      d.score !== null && d.issues.length === 0
        ? "Mantener y verificar en " + name + " el criterio «" + basis + "»."
        : basis;
    return {
      tier: s[0],
      area: d.label,
      problem,
      action: s[1] + ". " + s[2],
      why: d.why,
      impact: s[3],
      effort: s[4],
      time: s[5],
      ...(i === 1 ? { example: copy } : {}),
      ...(i === 4 && known(a.response)
        ? {
            why:
              "El tiempo declarado por " +
              name +
              " es «" +
              plain(a.response, 110) +
              "».",
          }
        : {}),
      ...(i === 5 && known(a.follow)
        ? { why: "Tu punto de partida es «" + plain(a.follow, 110) + "»." }
        : {}),
    };
  });
}
export function buildReport(
  pages: Page[],
  c: Context,
  a: Answers,
  manual: Manual | null,
): Report {
  const ds = makeDimensions(pages, c, a, manual),
    agg = aggregate(ds);
  const sorted = ds
    .filter((d) => d.score !== null)
    .sort((x, y) => x.score! - y.score!);
  const opportunities = sorted
    .flatMap((d) => (d.issues.length ? [d.issues[0]] : []))
    .slice(0, 3);
  const strengths = [...sorted]
    .reverse()
    .flatMap((d) => (d.strengths.length ? [d.strengths[0]] : []))
    .slice(0, 3);
  const journey = [
    ["Descubrimiento", "clarity"],
    ["Interés", "trust"],
    ["Contacto", "access"],
    ["Atención", "response"],
    ["Seguimiento", "follow"],
    ["Conversión", "conversion"],
  ].map(([label, id]) => {
    const d = ds.find((x) => x.id === id)!;
    return {
      label,
      status:
        d.score === null
          ? "Sin evaluar"
          : d.score < 60
            ? "Fricción"
            : "Con respaldo",
      detail:
        d.score === null
          ? d.why
          : (d.score < 60 ? d.issues[0] : d.strengths[0]) || d.why,
    };
  });
  const summary =
    agg.score === null
      ? "La evidencia disponible sobre " +
        c.name +
        " permite orientar próximos pasos. Hace falta más información para calcular un resultado global."
      : c.name +
        " muestra " +
        (strengths.length
          ? "fortalezas en " + sorted[sorted.length - 1].label.toLowerCase()
          : "aspectos por desarrollar") +
        ". " +
        (opportunities.length
          ? "La primera área para trabajar es " +
            sorted[0].label.toLowerCase() +
            "."
          : "Conviene mantener y verificar las prácticas observadas.");
  return {
    ...agg,
    locale: commercialSpanish.tag,
    rubricVersion: "1.0",
    dimensions: ds,
    summary,
    actions: actionsFor(c, ds, pages, a),
    match: matchFor(c, pages, a, manual),
    strengths,
    opportunities,
    journey,
    ai: false,
    aiNotice: "",
  };
}

// Repair previously missed durations on read, including shared summaries.
// Keep the original answers and personalized actions for unrelated areas.
export function currentReport(row: Pick<Row, "report" | "context" | "pages" | "answers" | "manual">) {
  const {report, context, answers, pages, manual} = row;
  if (!report || !context) return report;
  if (report.dimensions.find(d => d.id === "response")?.score !== null ||
      !known(answers.response) || responseBand(answers.response) === null) {
    const match = matchFor(context, pages, answers, manual);
    const previous = report.match;
    if (previous && previous.level === match.level && previous.explanation === match.explanation &&
      previous.reasons.length === match.reasons.length &&
      previous.reasons.every((reason, i) =>
        reason.feature === match.reasons[i].feature && reason.need === match.reasons[i].need))
      return report;
    return { ...report, match };
  }
  const revised = buildReport(pages, context, answers, manual);
  if (report.ai) {
    revised.actions = revised.actions.map((action, i) =>
      revised.dimensions[i].id === "response" ? action :
        report.actions.find(old => old.area === action.area) ?? action);
    revised.ai = true;
  }
  return revised;
}

const firstSteps: Record<DimensionId, string> = {
  clarity: "Explica en la primera pantalla a quién ayudas y qué problema resuelves.",
  conversion: "Haz que sea fácil dar el siguiente paso desde tu oferta.",
  access: "Pon un canal de contacto junto a la oferta.",
  trust: "Añade una referencia verificable junto a la oferta.",
  response: "Acuerda con tu equipo un plazo para contestar y quién atenderá cada turno.",
  follow: "Al terminar cada conversación, deja registrado cuándo volverás a contactar al cliente.",
};

export function reportHighlights(report: Report) {
  const ranked = report.dimensions.filter(d => d.score !== null)
    .sort((a,b) => a.score! - b.score!);
  const low = ranked[0], high = ranked[ranked.length - 1];
  const priority = low && low.score! < 70 ? low : undefined;
  return {
    assessed: ranked.length,
    strength: high && high.score! >= 70 ? high : undefined,
    priority,
    step: priority ? firstSteps[priority.id] : undefined,
  };
}

// Only rubric labels and scores go into the voice service, never raw answers.
export function reportSpeech(report: Report) {
  const { strength: high, priority: low, step } = reportHighlights(report);
  const lines = [report.score === null
    ? "Aún faltan datos para calcular tu puntaje global."
    : "Tu Hualy Score es de " + report.score + " sobre cien."];
  if (high)
    lines.push("Destacas en " + high.label.toLowerCase() + ".");
  if (low && step) {
    lines.push("En " + low.label.toLowerCase() +
      " tienes " + low.score + " puntos. Te propongo empezar por ahí.", step);
  } else if (report.coverage < 100) {
    lines.push("Puedes completar la evidencia pendiente desde la entrevista.");
  } else {
    lines.push("Para mantener estos resultados, revisa con tu equipo qué funciona en cada etapa.");
  }
  lines.push("Puedes revisar cada dimensión en detalle o guardar tu diagnóstico para descargar el informe.");
  return lines.join(" ");
}
