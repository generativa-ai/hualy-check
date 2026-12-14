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
  if (any("quote") || any("form") || any("whatsapp") || any("directLink")) return "leads";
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

// Warm the usual transitions while the person thinks. Spoken and written
// acknowledgments are part of the next question, never separate audio clips.
export function anticipatedPrompt(q: Question, store: boolean) {
  if (q.partialQuote || q.answeredFrom) return q.title;
  if (q.id === "response")
    return store
      ? "Perfecto, lo tengo. Si alguien necesita ayuda antes de pagar, ¿cuánto tardas en responder?"
      : "Perfecto, lo tengo. Cuando llega una de esas consultas, ¿cuánto tardas en responder?";
  if (q.id === "follow")
    return store
      ? "Entiendo. ¿Y qué haces si alguien deja su carrito pendiente?"
      : "Entiendo. Y si el cliente deja de responder, ¿cómo retomas el contacto?";
  if (q.id === "challenge")
    return store
      ? "Ah, ok. ¿Qué suele frenar a tus clientes justo antes de pagar?"
      : "Ah, ok. Piensa en una venta que se complicó. ¿Dónde se trabó?";
  return q.title;
}

export function conversationalPrompt(
  q: Question,
  previous: string,
  store: boolean,
) {
  if (q.partialQuote || q.answeredFrom) return q.title;
  const text = fold(previous).trim();
  const base = q.baseTitle || q.title;
  if (!known(previous) || /^(?:no (?:lo )?se|ni idea|no tengo (?:ese|el) dato|no sabria decirte)\b/.test(text))
    return "Está bien, lo dejamos pendiente. " + base;
  if (q.id === "volume") {
    if (monthlyQuote(previous)) return followUps.volume;
    const channels = ["Instagram", "WhatsApp", "Google", "Facebook", "TikTok", "LinkedIn"]
      .filter(name => new RegExp("\\b" + name + "\\b", "i").test(previous))
      .slice(0, 2);
    const simple = !/\b(?:no|antes|pero|menos|excepto|sin)\b/.test(text);
    if (channels.length && simple)
      return "Ah, ok. Contando " + channels.join(", ") + " y los demás canales, ¿cuántas consultas " +
        (store ? "de compra " : "") + "recibes al mes?";
    if (simple && /referidos|recomendacion|boca a boca/.test(text))
      return "Entiendo, por recomendaciones. ¿Cuántas consultas recibes al mes en total?";
    if (simple && /publicidad|anuncios|campanas/.test(text))
      return "Ah, ok. Sumando los anuncios y los demás canales, ¿cuántas consultas recibes al mes?";
    return "Ya veo. " + base;
  }
  if (q.id === "response") {
    if (/^(?:cero|0|ninguna|no recibimos)(?: consultas)?(?: al mes)?[.!]?$/.test(text))
      return "Entiendo. Si hoy te escribiera un cliente, ¿cuánto tardaría en recibir respuesta?";
    if (/\b(?:perdemos|cuesta|complica|dificil|problema|desborda)\b/.test(text))
      return "Entiendo. Cuando llegan esas consultas, ¿cuánto suelen esperar por una respuesta?";
    if (volumeBand(previous) === 3 && !/\b(?:no|antes|pero|menos)\b/.test(text))
      return "Con ese volumen, ¿cuánto suele esperar alguien por la primera respuesta?";
    if (/\b(?:depende|varia|temporada|no siempre)\b/.test(text))
      return "Ya veo. En los meses de más actividad, ¿cuánto tardas en responder?";
  }
  if (q.id === "follow" && !store) {
    if (/\b(?:no respondemos|no contestamos|sin respuesta)\b/.test(text))
      return "Gracias por contármelo. ¿Cómo manejan las consultas que quedan pendientes?";
    if (/\b(?:al dia siguiente|un dia|24 horas|veinticuatro horas)\b/.test(text) &&
      !/\b(?:no|menos|antes|pero|las 24 horas)\b/.test(text))
      return "Entiendo. Después de esa primera respuesta, ¿qué haces si el cliente ya no contesta?";
  }
  if (q.id === "challenge") {
    if (/^(?:sin seguimiento|no (?:hacemos|damos) seguimiento|no volvemos a (?:llamar|escribir))[.!]?$/.test(text))
      return "Entiendo. ¿Qué les dificulta retomar el contacto?";
    if (!/\b(?:no|sin|antes|pero|nunca)\b/.test(text)) {
      if (followBand(previous) === 95)
        return store
          ? "Ya veo. Aun con ese seguimiento automático, ¿qué suele frenar la compra?"
          : "Ya veo. Después del seguimiento automático, ¿en qué punto suele frenarse la venta?";
      if (/\bmanual(?:mente)?\b/.test(text))
        return "Ah, ok. Con ese seguimiento manual, ¿qué parte de la venta se te complica más?";
      if (/\bcrm\b/.test(text))
        return "Entiendo. ¿En qué etapa del proceso que registras en el CRM se complican más las ventas?";
    }
  }
  return anticipatedPrompt(q, store);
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
