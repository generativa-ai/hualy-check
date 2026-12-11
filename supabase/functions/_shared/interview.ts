import {
  plain,
  fold,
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
      title:
        "¿Por dónde descubren " +
        thing +
        " la mayoría de tus posibles clientes?",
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
        : "¿Cuántas consultas comerciales recibe " + thing + " al mes?",
      options: ["Menos de 20", "Entre 20 y 69", "Entre 70 y 199", "200 o más"],
    },
    {
      id: "response",
      title: store
        ? "Cuando alguien necesita ayuda antes de pagar, ¿cuánto tarda en recibir respuesta?"
        : "Cuando una persona pide información, ¿cuánto tarda la primera respuesta de tu equipo?",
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
        : "Si una persona consulta y todavía no compra, ¿cómo retoman la conversación?",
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
        : "¿Qué es lo más difícil al convertir una consulta en un cliente de " +
          thing +
          "?",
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
// A fact volunteered in a different turn informs the follow-up. It does not
// count as the participant having answered that follow-up.
const followUps: Record<Question["id"], string> = {
  source: "¿Cómo sabes cuál de esos canales te trae clientes que sí compran?",
  volume: "¿Ese volumen de consultas es estable o hay meses en que cambia mucho?",
  response: "¿Qué suele pasar con ese tiempo de respuesta cuando llegan varias consultas a la vez?",
  follow: "¿Cómo saben cuándo conviene volver a contactar a una persona interesada?",
  challenge: "¿Me cuentas un caso reciente en el que se presentó esa dificultad?",
};

export function interviewProgress(questions: Question[], stored: Answers) {
  const answers = { ...stored };
  const prompts = questions.map((q) => {
    if (!q.answeredFrom) return q;
    delete answers[q.id];
    return { ...q, title: followUps[q.id], options: [], partialQuote: stored[q.id] };
  });
  const pending = answerIds.find((id) => !answers[id]);
  return { questions: prompts, answers, pending };
}

export function responseBand(value = ""): number | null {
  const v = fold(value);
  if (!v || /no (?:lo se|aplica|se )/.test(v)) return null;
  if (/menos de 5|minuto[s]? o menos|instantan|inmediat|en segundos/.test(v))
    return 100;
  if (/5 a 30|media hora/.test(v)) return 80;
  if (/30 minutos a 4 horas/.test(v)) return 60;
  if (/mismo dia|en el dia|fin del dia/.test(v)) return 40;
  if (
    /mas de un dia|dia siguiente|varios dias|no respond|sin respuesta/.test(v)
  )
    return 20;
  const time = v.match(
    /(\d+(?:[.,]\d+)?)\s*(segundos?|min(?:utos?)?|horas?|h\b|dias?)/,
  );
  if (!time) return null;
  const mins =
    Number(time[1].replace(",", ".")) *
    (time[2][0] === "d"
      ? 1440
      : time[2][0] === "h"
        ? 60
        : time[2][0] === "s"
          ? 1 / 60
          : 1);
  return mins < 5
    ? 100
    : mins <= 30
      ? 80
      : mins <= 240
        ? 60
        : mins <= 1440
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
