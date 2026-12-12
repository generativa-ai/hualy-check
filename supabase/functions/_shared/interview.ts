import {
  plain,
  fold,
  known,
  answerIds,
  type Answers,
  type Context,
  type Manual,
  type Page,
  type Question,
  type Model,
} from "./types.ts";

export function detectedModel(pages: Page[], manual: Manual | null): Model {
  if (manual && manual.model !== "unknown") return manual.model;
  const any = (s: string) => pages.some((p) => !!p.signals[s]);
  if (any("cart") && any("quote")) return "mixed";
  if (any("cart")) return "store";
  if (any("quote") || any("form") || any("whatsapp")) return "leads";
  return "unknown";
}
export function baseContext(
  pages: Page[],
  manual: Manual | null,
  url: string,
): Context {
  const home = pages[0],
    domain = new URL(url).hostname.replace(/^www\./, "");
  const name =
    manual?.name ||
    home?.brand ||
    home?.signals.identity?.match(/^[\wÁ-ú &.-]{2,46}$/)?.[0] ||
    home?.title
      .split(/\s[|–—-]\s|\|/)
      .find((x) => !/^(inicio|home|portada)$/i.test(x.trim())) ||
    domain;
  const offer = plain(
    manual?.description ||
      home?.signals.product ||
      home?.heading ||
      home?.description ||
      "",
    175,
  );
  const channels = [
    ...new Set(
      pages
        .flatMap((p) => p.channels.map((c) => c.type))
        .filter((c) => ["WhatsApp", "Teléfono", "Correo"].includes(c)),
    ),
  ];
  const model = detectedModel(pages, manual);
  const observation = manual
    ? "Me indicaste que " +
      plain(name, 80) +
      " ofrece " +
      plain(offer, 115) +
      ". Veamos qué ocurre después del primer interés."
    : "Al revisar " +
      plain(name, 80) +
      (model === "store"
        ? " encontré un recorrido de compra en línea."
        : channels.length
          ? " encontré " +
            channels.slice(0, 2).join(" y ") +
            " como canales publicados."
          : " identifiqué la propuesta «" + plain(offer || name, 95) + "».") +
      " Quiero entender cómo avanza una oportunidad en tu negocio.";
  return {
    name: plain(name, 90),
    industry: "Sin identificar",
    offer,
    audience: home?.signals.audience || "",
    value: home?.signals.value || "",
    model,
    observation,
    ai: false,
    aiNotice: "",
    manual: !pages.length,
  };
}
export function questions(c: Context): Question[] {
  const store = c.model === "store";
  const thing = store ? "tu tienda" : c.name;
  return [
    {
      id: "source",
      title: "Piensa en tus últimos clientes. ¿Cómo conocieron " + thing + "?",
      options: [
        "Búsqueda en Google",
        "Redes sociales orgánicas",
        "Publicidad digital",
        "Referidos",
        "Tráfico directo",
      ],
    },
    {
      id: "volume",
      title: store
        ? "¿Cuántas consultas de ayuda para comprar recibe tu tienda al mes?"
        : "En un mes normal, ¿cuántas personas te escriben o llaman para pedir información?",
      options: ["Menos de 20", "Entre 20 y 69", "Entre 70 y 199", "200 o más"],
    },
    {
      id: "response",
      title: store
        ? "Cuando alguien necesita ayuda antes de pagar, ¿cuánto tarda en recibir respuesta?"
        : "Cuando alguien te escribe, ¿cuánto tarda en recibir la primera respuesta?",
      options: [
        "Menos de 5 minutos",
        "De 5 a 30 minutos",
        "De 30 minutos a 4 horas",
        "El mismo día",
        "Más de un día",
      ],
    },
    {
      id: "follow",
      title: store
        ? "¿Cómo retoman una compra cuando alguien deja su carrito pendiente?"
        : "Si alguien pregunta y luego deja de responder, ¿qué haces para retomar la conversación?",
      options: store
        ? [
            "Recuperación automática del carrito",
            "Recordatorio con un proceso definido",
            "Contacto manual ocasional",
            "Sin recuperación de carritos",
          ]
        : [
            "CRM con seguimiento automático",
            "Proceso definido con recordatorios",
            "Seguimiento manual ocasional",
            "Sin seguimiento",
          ],
    },
    {
      id: "challenge",
      title: store
        ? "¿Qué dificultad observas con más frecuencia antes de que una persona complete su compra?"
        : "Piensa en una venta que se te complicó. ¿Qué fue lo más difícil?",
      options: store
        ? [
            "Dudas antes del pago",
            "Costos de envío poco claros",
            "Carritos abandonados",
            "Fricción en el pago",
            "Sin dificultad identificada",
          ]
        : [
            "Responder a tiempo",
            "Calificar prospectos",
            "Dar seguimiento",
            "Agendar reuniones",
            "Explicar el valor",
            "Sin dificultad identificada",
          ],
    },
  ];
}
export function exampleFor(question: Question) {
  if (question.answeredFrom)
    return {
      source:
        "Piensa en cómo distingues una venta por recomendación de una que llegó por un anuncio.",
      volume:
        "Compara un mes tranquilo con uno de mucha actividad. ¿Recibes más o menos las mismas consultas?",
      response:
        "Imagina que entran tres mensajes a la vez. ¿Logras contestar igual de rápido?",
      follow:
        "Si alguien pide una cotización hoy, ¿cómo decides cuándo escribirle otra vez?",
      challenge:
        "Cuéntame qué ocurrió la última vez que intentaste cerrar una venta y se complicó.",
    }[question.id];
  return {
    source:
      "Piensa en cómo te encontró tu último cliente. ¿Fue por una recomendación, una búsqueda o una red social?",
    volume:
      "Cuenta las personas que piden información en un mes típico. Una cifra aproximada está bien.",
    response:
      "Piensa en la última consulta. ¿Cuánto pasó desde que llegó hasta que alguien le respondió?",
    follow:
      "Si alguien pidió un precio ayer y hoy sigue sin comprar, ¿qué hace tu equipo?",
    challenge:
      "Piensa en una venta reciente que se complicó. ¿En qué momento se detuvo?",
  }[question.id];
}

// Preparable transitions contain no assumption about the actual number or duration.
export function anticipatedPrompt(q: Question, store: boolean) {
  if (q.partialQuote || q.answeredFrom) return q.title;
  if (q.id === "response")
    return store
      ? "Cuando te hacen una de esas consultas antes de pagar, ¿cuánto tardas en responder?"
      : "Cuando llega una de esas consultas, ¿cuánto tardas en responder?";
  if (q.id === "follow" && !store)
    return "Y si el cliente deja de responder, ¿cómo retomas el contacto?";
  return q.title;
}

export function conversationalPrompt(
  q: Question,
  previous: string,
  store: boolean,
) {
  if (!known(previous)) return "Podemos dejar ese dato pendiente. " + q.title;
  const text = fold(previous);
  if (q.id === "volume") {
    if (monthlyQuote(previous)) return followUps.volume;
    const channel = previous.match(
      /\b(?:Instagram|WhatsApp|Google|Facebook|TikTok|LinkedIn)\b/i,
    )?.[0];
    if (channel && !/\b(?:no|antes|pero|menos)\b/.test(text))
      return (
        "Entre " + channel + " y los demás canales, ¿cuántas consultas " +
        (store ? "de compra " : "") + "recibes al mes?"
      );
    if (/referidos|recomendacion/.test(text))
      return "Pensemos también en quienes llegan por otras vías. " + q.title;
  }
  if (q.id === "response" || q.id === "follow")
    return anticipatedPrompt(q, store);
  if (
    q.id === "challenge" &&
    /^(?:sin seguimiento|no (?:hacemos|damos) seguimiento)[.!]?$/.test(text)
  )
    return "Me cuentas que no suelen retomar el contacto. ¿Qué se les hace más difícil al cerrar una venta?";
  return q.title;
}

// A fact volunteered in a different turn informs the follow-up. It does not
// count as the participant having answered that follow-up.
const followUps: Record<Question["id"], string> = {
  source: "¿Cómo sabes cuál de esos canales te trae clientes que sí compran?",
  volume:
    "Ya me diste una idea del volumen. ¿Suele ser así o hay meses con muchas más consultas?",
  response:
    "¿Logran mantener ese tiempo de respuesta cuando llegan varias consultas a la vez?",
  follow:
    "¿Cómo saben cuándo conviene volver a contactar a una persona interesada?",
  challenge:
    "¿Me cuentas un caso reciente en el que se presentó esa dificultad?",
};

export function interviewProgress(questions: Question[], stored: Answers) {
  const answers = { ...stored };
  const prompts = questions.map((q) => {
    if (!q.answeredFrom) return q;
    delete answers[q.id];
    return {
      ...q,
      title: followUps[q.id],
      options: [],
      partialQuote: stored[q.id],
    };
  });
  const pending = answerIds.find((id) => !answers[id]);
  return { questions: prompts, answers, pending };
}

// Normalize Spanish dictation only for matching. Preserve the original quote.
const numerals = new Map(
  "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve"
    .split(" ").map((word, i) => [word, i]),
);
for (const [i, word] of "treinta cuarenta cincuenta sesenta setenta ochenta noventa".split(" ").entries())
  numerals.set(word, 30 + i * 10);
for (const word of ["un", "una"]) numerals.set(word, 1);
for (const word of ["veintiun", "veintiuna"]) numerals.set(word, 21);

// Match the units as well as the number. Keep the exact transcript in evidence.
const count = String.raw`(?:\d+|(?:${[...numerals.keys()].join("|")}|cien|doscientas|trescientas)(?: y (?:una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?)`;
const monthly = new RegExp(
  String.raw`\b(?:unas? |aproximadamente |entre )?${count}(?: (?:y|a) ${count})? consultas (?:comerciales )?(?:al mes|por mes|mensuales)\b`,
);
export function monthlyQuote(answer: string) {
  const text = fold(answer);
  if (/\b(?:antes|ya no|en vez de|pero|aunque|no|menos de|mas de)\b/.test(text))
    return;
  const match = monthly.exec(text);
  if (!match || /(?:\d[.,]|ciento |mil |cientas )$/.test(text.slice(0, match.index)))
    return;
  return answer.slice(match.index, match.index + match[0].length);
}

function spokenTimes(text: string) {
  return text
    .replace(/\bveinte y ([a-z]+)\b/g, (all, unit) =>
      numerals.has("veinti" + unit) ? "veinti" + unit : all)
    .replace(/\b[a-z]+\b/g, word => String(numerals.get(word) ?? word))
    .replace(/\b([3-9])0 y ([1-9])\b/g, "$1$2")
    .replace(/\b(\d+) horas? y media\b/g, "$1.5 horas")
    .replace(/\bmedia hora\b/g, "30 minutos")
    .replace(/\b1 cuarto de hora\b/g, "15 minutos");
}

export function responseBand(value = ""): number | null {
  const v = spokenTimes(fold(value))
    .replace(/\b(?:las )?24 horas (?:al|del) dia\b|\blas 24 horas\b(?! siguientes)/g, "");
  if (!v || /no (?:lo se|aplica|se )/.test(v)) return null;
  if (/instantan|inmediat|en segundos/.test(v)) return 100;
  if (/mas de 1 dia|dia siguiente|varios dias|no respond|sin respuesta/.test(v))
    return 20;
  const time = v.match(
    /\b(\d+(?:[.,]\d+)?)\s*(segundos?|min(?:utos?)?|horas?|hrs?|h|dias?)\b/,
  );
  if (!time) return /mismo dia|en el dia|fin del dia/.test(v) ? 40 : null;
  if (/\b30 minutos a 4 horas/.test(v)) return 60;
  const mins =
    Number(time[1].replace(",", ".")) *
    (time[2][0] === "d"
      ? 1440
      : time[2][0] === "h"
        ? 60
        : time[2][0] === "s"
          ? 1 / 60
          : 1);
  const before = v.slice(0, time.index);
  if (mins === 5 && /menos de\s*$/.test(before)) return 100;
  const exclusive = /mas de\s*$/.test(before);
  const within = (limit: number) => exclusive ? mins < limit : mins <= limit;
  return mins < 5
    ? 100
    : within(30)
      ? 80
      : within(240)
        ? 60
        : within(1440)
          ? 40
          : 20;
}
export function followBand(value = ""): number | null {
  const v = fold(value);
  if (
    /sin (?:un )?(?:seguimiento|recuperacion)|nunca|ningun|no (?:hacemos|realizamos|damos|retomamos|hay|tenemos) (?:ningun )?(?:seguimiento|recuperacion|recordatorio)|no volvemos/.test(
      v,
    )
  )
    return 15;
  if (/no (?:lo se|aplica|usamos|tenemos|utilizamos)|desconozco/.test(v))
    return null;
  if (/automatic|automatiz/.test(v)) return 95;
  if (/proceso definido|recordatorio|protocolo|cadencia|crm|calendario/.test(v))
    return 75;
  if (/manual|ocasional|a veces|cuando (?:puedo|podemos)|sin proceso/.test(v))
    return 40;
  return null;
}
export function volumeBand(value = ""): number | null {
  const v = fold(value);
  if (/menos de 20/.test(v)) return 0;
  if (/20 y 69/.test(v)) return 1;
  if (/70 y 199/.test(v)) return 2;
  const n = v.match(/\d[\d.,]*/);
  if (!n) return null;
  const num = Number(
    n[0].replace(/[.,](?=\d{3}(?:\D|$))/g, "").replace(",", "."),
  );
  return num >= 200 ? 3 : num >= 70 ? 2 : num >= 20 ? 1 : 0;
}
